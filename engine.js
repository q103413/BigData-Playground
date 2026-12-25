import { DatabaseSync } from 'node:sqlite'
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads'
import { mkdirSync, existsSync } from 'node:fs'
export const port = 4313
if (!isMainThread) {
  const db = new DatabaseSync(workerData.file, { readOnly: true })
  db.exec('PRAGMA query_only=ON')
  try {
    const sql = workerData.sql.trim().replace(/;$/, '')
    if (
      !/^(select|with)\s/i.test(sql) ||
      sql.includes(';') ||
      /\b(randomblob|zeroblob|printf|format|hex|group_concat|replace|load_extension|attach|pragma|recursive)\b/i.test(
        sql,
      )
    )
      throw Error('仅支持单条只读分析查询')
    const rows = db.prepare('SELECT * FROM (' + sql + ') LIMIT 201').all()
    parentPort.postMessage({ rows: rows.slice(0, 200), more: rows.length > 200 })
  } catch (e) {
    parentPort.postMessage({ error: e.message })
  }
  db.close()
}
export function create(file) {
  const db = new DatabaseSync(file)
  db.exec(`PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY,ts INTEGER,player INTEGER,region TEXT,action TEXT,amount INTEGER,issue TEXT);
 CREATE TABLE IF NOT EXISTS batches(id INTEGER PRIMARY KEY,ts INTEGER,total INTEGER,invalid INTEGER,ms REAL,scenario TEXT);
 CREATE VIEW IF NOT EXISTS clean AS SELECT * FROM events WHERE issue IS NULL;`)
  const run = db.prepare('INSERT INTO events(ts,player,region,action,amount,issue) VALUES(?,?,?,?,?,?)')
  function generate({ size = 1000, scenario = 'normal', bad = 2 }) {
    if (
      !Number.isInteger(size) ||
      size < 1 ||
      size > 50000 ||
      !['normal', 'hot', 'promo'].includes(scenario) ||
      !Number.isInteger(bad) ||
      bad < 0 ||
      bad > 100
    )
      throw Error('批量或比例不正确')
    if (all('select max(id) n from events')[0].n + size > 1000000)
      throw Error('已达到 100 万行实验上限，请先导出并清空')
    const now = Date.now(),
      start = performance.now()
    let invalid = 0
    db.exec('BEGIN')
    try {
      for (let i = 0; i < size; i++) {
        const player = 1 + Math.floor(Math.random() * 10000)
        const region =
          scenario === 'hot' && Math.random() < 0.75 ? '华东' : ['华北', '华东', '西南', '华南'][player % 4]
        const action =
          Math.random() < (scenario === 'promo' ? 0.55 : 0.1)
            ? '充值'
            : ['登录', '战斗', '交易', '探索'][i % 4]
        const issue = Math.random() * 100 < bad ? (i % 2 ? '缺失玩家' : '金额异常') : null
        if (issue) invalid++
        run.run(
          now,
          issue === '缺失玩家' ? null : player,
          region,
          action,
          issue === '金额异常' ? -1 : action === '充值' ? 1 + Math.floor(Math.random() * 200) : 0,
          issue,
        )
      }
      db.prepare('INSERT INTO batches(ts,total,invalid,ms,scenario) VALUES(?,?,?,?,?)').run(
        now,
        size,
        invalid,
        +(performance.now() - start).toFixed(2),
        scenario,
      )
      db.exec('COMMIT')
    } catch (e) {
      db.exec('ROLLBACK')
      throw e
    }
  }
  let timer, config
  const all = (q) => db.prepare(q).all()
  return async (route, b = {}) => {
    if (route === 'query')
      return new Promise((resolve, reject) => {
        const worker = new Worker(new URL(import.meta.url), {
          workerData: { file, sql: String(b.sql).slice(0, 5000) },
        })
        const timeout = setTimeout(() => {
          worker.terminate()
          reject(Error('查询超时'))
        }, 4000)
        worker.once('message', (r) => {
          clearTimeout(timeout)
          r.error ? reject(Error(r.error)) : resolve(r)
        })
        worker.once('error', (e) => {
          clearTimeout(timeout)
          reject(e)
        })
      })
    if (route === 'generate' || route === 'start') {
      generate(b)
      if (route === 'start') {
        clearInterval(timer)
        config = b
        timer = setInterval(() => {
          try {
            if (all('select max(id) n from events')[0].n + b.size > 1000000) throw Error()
            generate(b)
          } catch {
            clearInterval(timer)
            config = null
          }
        }, 2000)
      }
    }
    if (route === 'stop' || route === 'clear') {
      clearInterval(timer)
      config = null
    }
    if (route === 'clear') db.exec('BEGIN; DELETE FROM events; DELETE FROM batches; COMMIT;')
    if (route === 'close') {
      clearInterval(timer)
      db.close()
      return
    }
    return {
      config,
      stats: all(
        'select count(*) total,count(issue) invalid,count(distinct player) filter(where issue is null) players,coalesce(sum(amount) filter(where issue is null),0) revenue from events',
      )[0],
      batches: all('select * from batches order by id desc limit 60'),
      regions: all('select region,count(*) n from clean group by region order by n desc'),
      bad: all('select * from events where issue is not null order by id desc limit 100'),
      recent: all('select * from events order by id desc limit 50'),
    }
  }
}
let local
export async function api(route, b) {
  if (!local) {
    const first = !existsSync('.data/events.db')
    mkdirSync('.data', { recursive: true })
    local = create('.data/events.db')
    if (first)
      for (let i = 0; i < 14; i++)
        await local('generate', {
          size: 500 + (i % 4) * 140,
          bad: i % 5,
          scenario: ['hot', 'normal', 'promo'][i % 3],
        })
  }
  return local(route, b)
}
