import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = (path: string) => readFileSync(path, 'utf8')

test('KAN-646 T5 regional contract: SQLite and PostgreSQL persist nullable Team IANA zone without defaults', () => {
  for (const path of ['db/schema.ts', 'db/supabase/schema.ts']) {
    const schema = read(path)
    const section = schema.slice(schema.indexOf('export const teams ='), schema.indexOf('export const trainingLocations ='))
    assert.match(section, /timeZone:\s*text\('time_zone'\)/, path + ': Teams must have nullable timeZone')
    assert.doesNotMatch(section, /timeZone:[^\n]*\.notNull\(|timeZone:[^\n]*\.default\(/,
      path + ': existing Teams must stay unprovisioned')
  }
})

test('KAN-646 T5 regional contract: new observations capture immutable zone provenance in both DB schemas', () => {
  for (const path of [
    'db/athlete-biometric-observation-schema.ts',
    'db/supabase/athlete-biometric-observation-schema.ts',
  ]) {
    const schema = read(path)
    assert.match(schema, /observedTimeZone:\s*text\('observed_time_zone'\)/,
      path + ': immutable timezone of observation must be available')
    assert.doesNotMatch(schema, /observedTimeZone:[^\n]*\.default\(/,
      path + ': historical observations must not be assigned inferred zone')
  }
})

test('KAN-646 T5 regional contract: Drizzle migration journals append canonical numbers without rewriting old migrations', () => {
  const sqlite = JSON.parse(read('drizzle/sqlite/meta/_journal.json')) as { entries: { idx: number; tag: string }[] }
  const pg = JSON.parse(read('drizzle/supabase/meta/_journal.json')) as { entries: { idx: number; tag: string }[] }
  const regionalSqlite = sqlite.entries.find(entry => entry.idx === 28)
  const regionalPg = pg.entries.find(entry => entry.idx === 42)
  assert.match(regionalSqlite?.tag ?? '', /^0028_/)
  assert.match(regionalPg?.tag ?? '', /^0042_/)
  // Historical lineage is not a permanent head freeze; later migrations append.
  assert.equal(sqlite.entries[29]?.tag, '0029_group_session_vertical_prescription', 'KAN-878 remains directly after KAN-646 SQLite')
  assert.equal(pg.entries[43]?.tag, '0043_group_session_vertical_prescription', 'KAN-878 remains directly after KAN-646 PostgreSQL')
  assert.deepEqual(sqlite.entries.map(entry => entry.idx), sqlite.entries.map((_, index) => index))
  assert.deepEqual(pg.entries.map(entry => entry.idx), pg.entries.map((_, index) => index))
  assert.match(read('drizzle/sqlite/' + regionalSqlite?.tag + '.sql'), /ALTER TABLE ["`]?teams["`]? ADD (?:COLUMN )?["`]?time_zone["`]?/i)
  assert.match(read('drizzle/supabase/' + regionalPg?.tag + '.sql'), /ALTER TABLE ["`]?teams["`]? ADD (?:COLUMN )?["`]?time_zone["`]?/i)
})
