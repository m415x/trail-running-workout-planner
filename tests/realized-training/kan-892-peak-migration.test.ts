import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import Database from 'better-sqlite3'

test('KAN-892 SQLite 0030 preserves legacy logs and leaves observed peak unknown', () => {
  const sqlite = new Database(':memory:')
  try {
    sqlite.exec("CREATE TABLE workout_logs (id TEXT PRIMARY KEY, avg_hr INTEGER, athlete_notes TEXT); INSERT INTO workout_logs VALUES ('legacy', 150, 'preserve')")
    sqlite.exec(readFileSync('drizzle/sqlite/0030_workout_log_observed_peak_hr.sql', 'utf8'))
    assert.deepEqual(sqlite.prepare('SELECT * FROM workout_logs').get(), { id: 'legacy', avg_hr: 150, athlete_notes: 'preserve', peak_hr: null })
    sqlite.prepare('UPDATE workout_logs SET peak_hr = 180 WHERE id = ?').run('legacy')
    assert.equal((sqlite.prepare('SELECT peak_hr FROM workout_logs').get() as { peak_hr: number }).peak_hr, 180)
  } finally {
    sqlite.close()
  }
})

test('KAN-892 additive SQLite and PostgreSQL lineage and snapshot parity', () => {
  for (const [engine, previous, next, table] of [
    ['sqlite', '0029', '0030', 'workout_logs'],
    ['supabase', '0043', '0044', 'public.workout_logs'],
  ]) {
    const dir = 'drizzle/' + engine
    const journal = JSON.parse(readFileSync(dir + '/meta/_journal.json', 'utf8'))
    const entry = journal.entries[Number(next)]
    assert.equal(entry.tag, next + '_workout_log_observed_peak_hr')
    assert.ok(entry.when > journal.entries[Number(previous)].when)
    const before = JSON.parse(readFileSync(dir + '/meta/' + previous + '_snapshot.json', 'utf8'))
    const after = JSON.parse(readFileSync(dir + '/meta/' + next + '_snapshot.json', 'utf8'))
    assert.equal(after.prevId, before.id)
    assert.notEqual(after.id, before.id)
    assert.deepEqual(after.tables[table].columns.peak_hr, { ...before.tables[table].columns.avg_hr, name: 'peak_hr' })
    delete after.tables[table].columns.peak_hr
    assert.deepEqual(after.tables, before.tables)
    const sql = readFileSync(dir + '/' + entry.tag + '.sql', 'utf8')
    assert.match(sql.trim(), /^ALTER TABLE [`"]workout_logs[`"] ADD (?:COLUMN )?[`"]peak_hr[`"] integer;$/i)
  }
})
