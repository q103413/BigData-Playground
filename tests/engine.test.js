import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
function temp(t) {
  const dir = mkdtempSync(join(tmpdir(), 'lab-test-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}
import { create } from '../engine.js'
test('clean view and read-only SQL', async (t) => {
  const db = create(join(temp(t), 'test.db'))
  try {
    await db('generate', { size: 500, bad: 100, scenario: 'hot' })
    const data = await db('generate', { size: 24, bad: 0, scenario: 'normal' })
    assert.equal(data.stats.invalid, 500)
    assert.equal((await db('query', { sql: 'select count(*) as n from clean' })).rows[0].n, 24)
    assert.equal((await db('query', { sql: 'select * from events' })).more, true)
    await assert.rejects(db('query', { sql: 'delete from events' }))
    await assert.rejects(db('query', { sql: 'select 1; drop table events' }))
    assert.equal((await db('state')).stats.total, 524)
  } finally {
    await db('close')
  }
})
