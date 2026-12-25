import {
  $,
  esc,
  ico,
  btn,
  pill,
  tile,
  num,
  clock,
  stamp,
  row,
  tools,
  between,
  panel,
  grid,
  table,
  select,
  tabs,
  bar,
  hint,
  stack,
  metrics,
  plot,
  draw,
  feature,
  api,
  download,
  toast,
  icons,
  close,
  modal,
  page,
  go,
  screen,
  guard,
  init,
} from './ui.js'
const blue = '#305bd8',
  green = '#00a787',
  orange = '#ed8b2d',
  purple = '#8255eb'
const nav = [
  ['home', '实验总览', 'layout-dashboard', '数据工作台'],
  ['generate', '事件模拟器', 'gamepad-2'],
  ['stream', '实时事件', 'radio'],
  ['sql', 'SQL 工作台', 'square-terminal', '分析与治理'],
  ['quality', '质量检查', 'shield-check'],
  ['batches', '批次记录', 'layers'],
  ['labs', '实验中心', 'blocks', '工具集'],
]
document.body.classList.add('play')
const help = [
  '首次启动自动生成 14 批游戏事件，所有记录保存在本机 SQLite。',
  '事件经校验标记后写入 events；clean 视图仅保留合格数据。概览按批次汇总。',
  '连续写入每 2 秒执行一批，接近 100 万条时自动停止。关闭页面不会停止后台生成。SQL 工作台用于可信的本地只读分析。',
]
let data,
  timer,
  tab = 'count',
  sql =
    'SELECT region, count(distinct player) AS players, sum(amount) AS revenue\nFROM clean GROUP BY region ORDER BY revenue DESC',
  result = [],
  ready = false
const scenarios = { normal: '常规游戏', hot: '热点大区', promo: '充值活动' }
const templates = [
  ['各区营收', sql],
  [
    '玩家排行榜',
    'SELECT player, sum(amount) AS recharge FROM clean GROUP BY player ORDER BY recharge DESC LIMIT 20',
  ],
  ['检查异常', 'SELECT issue, count(*) AS n FROM events WHERE issue IS NOT NULL GROUP BY issue'],
  [
    '消费分布',
    'SELECT region, action, count(*) AS n, round(avg(amount),2) AS avg_amount FROM clean GROUP BY region,action ORDER BY n DESC',
  ],
  [
    '批次性能',
    'SELECT scenario, count(*) AS batches, sum(total) AS total, round(avg(ms),2) AS avg_ms FROM batches GROUP BY scenario',
  ],
]
sql = templates[0][1]
const labs = [
  ['DataDoctor', '智能运维', 'heart-pulse', '分析异常堆栈与监控告警。', 4310, blue],
  ['LakeHouseLab', '湖仓实验', 'layers', '对比全量重写和增量叠加。', 4311, green],
  ['ChaosLab', '故障实验', 'zap', '测试故障恢复和消息重投。', 4312, purple],
]
const eventTable = (rows) =>
  table(
    ['事件 ID', '发生时间', '玩家', '地区', '行为', '金额', '质量'],
    rows.map((v) => [
      v.id,
      stamp(v.ts),
      v.player ?? '—',
      v.region,
      v.action,
      v.amount,
      pill(v.issue || '合格', v.issue ? orange : green),
    ]),
  )
const batches = (rows) =>
  table(
    ['批次', '模拟场景', '输入行数', '异常行数', '合格率', '生成及插入', '生成时间'],
    rows.map((b) => [
      '#' + b.id,
      row(tile('gamepad-2', blue), scenarios[b.scenario]),
      num(b.total),
      b.invalid,
      pill(((1 - b.invalid / b.total) * 100).toFixed(2) + '%', green),
      b.ms + ' ms',
      stamp(b.ts),
    ]),
  )
async function render() {
  clearTimeout(timer)
  data = await api(ready ? 'state' : 'init')
  ready = true
  const s = data.stats,
    bs = data.batches.slice().reverse(),
    pct = s.total ? ((1 - s.invalid / s.total) * 100).toFixed(2) : '—'
  const stats = metrics([
    ['database', '事件总量', num(s.total), '', '含异常事件', blue, bs.map((b) => b.total)],
    ['users', '活跃玩家', num(s.players), '', '合格事件去重', purple],
    ['wallet', '累计充值', num(s.revenue), '', '游戏金币', green],
    [
      'shield-check',
      '数据合格率',
      pct,
      '%',
      '异常 ' + num(s.invalid) + ' 条',
      orange,
      bs.map((b) => 100 - (b.invalid / b.total) * 100),
    ],
  ])
  const gen = data.config
    ? btn('stop', '停止生成', 'square', 'primary')
    : btn('go:generate', '生成事件', 'plus', 'primary')
  const start = btn('go:sql', '查询数据', 'square-terminal')
  const sub = data.config
    ? '持续写入中 · 每 2 秒 ' + num(data.config.size) + ' 条'
    : '本地 SQLite · 游戏事件数据集'
  const count = s.total - s.invalid
  const segments = ['#ff9561', '#9f83ff', '#42c9d7', '#5890ed']
  let offset = 0
  const slices = data.regions.map((r, i) => {
    const portion = (r.n / count) * 100
    const slice = `<circle pathLength="100" cx="82" cy="82" r="66" fill="none" stroke="${segments[i]}" stroke-width="16" stroke-dasharray="${Math.max(0.1, portion - 1)} 100" stroke-dashoffset="${-offset}" transform="rotate(-90 82 82)"><title>${r.region} · ${num(r.n)} 条</title></circle>`
    offset += portion
    return slice
  })
  const regions = panel(
    '大区分布',
    count
      ? `<div class="region-chart"><svg viewBox="0 0 164 164">${slices.join('')}</svg><div><b>${num(count)}</b><small>合格事件</small></div></div>` +
          data.regions
            .map(
              (r, i) =>
                `<div class="line"><span class="dot" style="color:${segments[i]}"></span>${r.region}<span class="push">${num(r.n)} 条</span><small>${((r.n / count) * 100).toFixed(1)}%</small></div>`,
            )
            .join('')
      : hint('暂无合格事件'),
  )
  switch (page()) {
    case 0:
      screen(
        sub,
        start + gen,
        stats +
          grid(
            'split',
            panel(
              '批次处理趋势',
              bs.length ? plot : hint('先生成一批事件'),
              tabs(
                'tab',
                [
                  ['count', '事件量'],
                  ['time', '耗时'],
                ],
                tab,
              ),
            ),
            feature(
              'gamepad-2',
              '场景实验',
              '制造数据倾斜',
              '<p>游戏事件 · 热点大区</p>' +
                hint('把大部分新事件分配到华东大区，观察区域分布变化，再用 SQL 验证。'),
              btn('hot', '运行热点实验', 'play', 'primary') + btn('go:labs', '更多实验', '', 'link'),
            ),
          ) +
          grid(
            'split',
            panel(
              '最近批次',
              batches(data.batches.slice(0, 6)),
              btn('go:batches', '查看全部', 'arrow-right', 'link'),
            ),
            regions,
          ),
      )
      if (bs.length)
        draw(
          bs.map((v) => '#' + v.id),
          tab === 'time'
            ? [['生成及插入', bs.map((b) => b.ms), blue]]
            : [
                ['输入', bs.map((b) => b.total), blue],
                ['合格', bs.map((b) => b.total - b.invalid), green],
              ],
          tab === 'time' ? ' ms' : '',
          undefined,
          tab === 'time' ? 'line' : 'bar',
        )
      break
    case 1:
      screen(
        '生成本地模拟数据，支持批量和连续写入',
        data.config ? gen : '',
        grid(
          '',
          panel(
            '数据源配置',
            stack(
              '<label>业务场景' + select('scenario', Object.entries(scenarios), 'normal') + '</label>',
              '<label>单批行数 · 1 至 50000<input type="number" id="size" value="1000"></label>',
              '<label>异常概率 %<input type="number" id="bad" value="2"></label>',
              tools(btn('generate', '生成一批', 'plus'), btn('start', '连续生成', 'play', 'primary')),
            ),
          ),
          panel(
            '处理流程',
            stack(
              hint('01　模拟玩家登录、战斗、探索、交易和充值'),
              hint('02　标记缺失玩家 ID 或金额为负的事件'),
              hint('03　写入 events，生成 clean 视图'),
              hint('04　聚合大区、玩家和充值数据'),
            ),
          ),
        ),
      )
      break
    case 2:
      screen(
        sub,
        gen,
        panel('最新 50 条事件', eventTable(data.recent), btn('recent', '导出', 'download', 'link')),
      )
      break
    case 3:
      screen(
        'SQLite · 只读查询 · 最多返回 200 行',
        btn('save', '保存 SQL', 'save'),
        grid(
          'split',
          panel(
            '查询编辑器',
            stack(
              '<textarea spellcheck="false" id="sql">' + esc(sql) + '</textarea>',
              tools(btn('run', '执行查询', 'play', 'primary'), btn('load', '载入已保存 SQL', 'folder-open')),
            ),
          ),
          panel(
            '示例查询',
            stack(...templates.map(([name], i) => btn('template:' + i, name, 'code', 'link'))),
          ),
        ) +
          panel(
            '查询结果',
            '<div id="result">' +
              hint(
                '可查询 events、clean、batches 表或视图。事件字段为 id、ts、player、region、action、amount、issue。',
              ) +
              '</div>',
            btn('out', '导出 JSON', 'download', 'link'),
          ),
      )
      result = []
      break
    case 4:
      screen(
        '检查玩家 ID 和交易金额',
        start,
        stats +
          panel('最近 100 条异常事件', eventTable(data.bad), btn('bad', '导出异常', 'download', 'link')),
      )
      break
    case 5:
      screen(
        '展示最近 60 批数据',
        btn('batches', '导出', 'download') + btn('clear', '清空实验数据', 'trash-2', 'danger'),
        panel('处理记录', batches(data.batches)),
      )
      break
    case 6:
      screen(
        '独立工具须先按各自 README 启动本机服务',
        '',
        grid(
          'three',
          ...labs.map(([repo, name, i, desc, port, color]) =>
            panel(
              row(tile(i, color), repo),
              stack(
                '<h3>' + name + '</h3><p>' + desc + '</p>',
                '<a class="btn" href="http://127.0.0.1:' +
                  port +
                  '" target="_blank" rel="noopener">打开本地服务 ' +
                  ico('external-link') +
                  '</a><a href="https://github.com/q103413/' +
                  repo +
                  '" rel="noopener" target="_blank">查看源码与安装步骤 ↗</a>',
              ),
            ),
          ),
        ) +
          panel(
            '分析任务',
            stack(
              ...templates.map(([name], i) =>
                between(name, btn('try:' + i, '带入工作台', 'arrow-right', 'link')),
              ),
            ),
          ),
      )
      break
  }
  if (data.config && [0, 2, 4, 5].includes(page())) timer = setTimeout(guard(render), 2200)
}
async function action(cmd, arg) {
  if (cmd === 'tab') tab = arg
  if (cmd === 'hot') {
    await api('generate', { size: 10000, bad: 2, scenario: 'hot' })
    toast('已追加 10,000 条热点事件')
  }
  if (['generate', 'start'].includes(cmd)) {
    await api(cmd, { size: +$('#size').value, bad: +$('#bad').value, scenario: $('#scenario').value })
    return go('stream')
  }
  if (cmd === 'stop') await api(cmd)
  if (cmd === 'clear') {
    if (!confirm('永久清空本地事件和批次记录？')) return
    await api(cmd)
  }
  if (cmd === 'run') {
    sql = $('#sql').value
    try {
      const res = await api('query', { sql })
      result = res.rows
      $('#result').innerHTML = result.length
        ? (res.more ? hint('只显示前 200 行') : '') +
          table(
            Object.keys(result[0]).map(esc),
            result.map((r) => Object.values(r).map(esc)),
          )
        : hint('没有返回记录')
    } catch (e) {
      result = []
      $('#result').innerHTML = hint(esc(e.message))
    }
    return
  }
  if (cmd === 'try') {
    sql = templates[arg][1]
    return go('sql')
  }
  if (cmd === 'template' || cmd === 'load') {
    $('#sql').value = cmd === 'load' ? localStorage.sql || sql : templates[arg][1]
    return
  }
  if (cmd === 'save') {
    localStorage.sql = sql = $('#sql').value
    return toast('已保存到当前浏览器')
  }
  if (cmd === 'out') return result.length ? download('result.json', result) : toast('请先运行查询')
  if (['recent', 'bad', 'batches'].includes(cmd)) return download(cmd + '.json', data[cmd])
  await render()
}
init({
  name: 'BigData Playground',
  repo: 'BigData-Playground',
  nav,
  color: blue,
  help,
  action,
  render,
  status: () => pill(data?.config ? '持续写入' : '本地模式', data?.config ? green : blue),
})
