import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import test from 'node:test'
import Database from 'better-sqlite3'

test('KAN-893 physical HEAD verifier and versioned preflight require GPX evidence schema before reconciliation', () => {
  const verify = readFileSync('scripts/verify-sqlite.ts', 'utf8')
  const upgrade = readFileSync('scripts/upgrade-sqlite.ts', 'utf8')
  assert.match(verify, /auditGpxAcceptanceSqliteSchema\(sqlite\)/)
  assert.match(upgrade, /inspectGpxAcceptanceMigrationGuard\(preflight\)/)
  assert.ok(upgrade.indexOf('inspectGpxAcceptanceMigrationGuard(preflight)') < upgrade.indexOf("if (state === 'versioned' && reconcileVersionedHeadMetadata())"))
})

test('KAN-893 physical guard rejects absent, partial and incorrect GPX receipt schema', async () => {
  const path = '../../scripts/gpx-acceptance-sqlite-schema-guard'
  const { auditGpxAcceptanceSqliteSchema } = await import(path)
  const sqlite = new Database(':memory:')
  try {
    sqlite.exec('CREATE TABLE workout_log_evidence (id TEXT PRIMARY KEY)')
    assert.ok(auditGpxAcceptanceSqliteSchema(sqlite).length > 0)
    sqlite.exec('ALTER TABLE workout_log_evidence ADD COLUMN metric_provenance TEXT')
    assert.ok(auditGpxAcceptanceSqliteSchema(sqlite).length > 0)
    sqlite.exec('CREATE TABLE workout_log_gpx_acceptances (id TEXT PRIMARY KEY, team_id TEXT NOT NULL, athlete_id TEXT NOT NULL, actor_user_id TEXT NOT NULL, operation_id TEXT NOT NULL, workout_log_id TEXT NOT NULL, request_digest TEXT NOT NULL, file_digest TEXT NOT NULL, result_snapshot TEXT NOT NULL, created_at TEXT NOT NULL)')
    assert.ok(auditGpxAcceptanceSqliteSchema(sqlite).length > 0)
    sqlite.exec('CREATE UNIQUE INDEX workout_log_gpx_acceptance_operation_unique ON workout_log_gpx_acceptances (operation_id)')
    assert.ok(auditGpxAcceptanceSqliteSchema(sqlite).length > 0)
  } finally {
    sqlite.close()
  }
})

test('KAN-893 actual generated 0031: pending, applied, missing metadata and physical drift', async () => {
  const path = '../../scripts/gpx-acceptance-sqlite-schema-guard'
  const { auditGpxAcceptanceSqliteSchema, inspectGpxAcceptanceMigrationGuard } = await import(path)
  const journal = JSON.parse(readFileSync('drizzle/sqlite/meta/_journal.json', 'utf8')) as { entries: Array<{ idx: number; tag: string; when: number }> }
  const entry = journal.entries[31]
  assert.equal(entry.tag, '0031_regular_lake')
  const migration = readFileSync('drizzle/sqlite/' + entry.tag + '.sql', 'utf8')
  const sqlite = new Database(':memory:')
  try {
    sqlite.exec('CREATE TABLE teams (id TEXT PRIMARY KEY); CREATE TABLE users (id TEXT PRIMARY KEY); CREATE TABLE athlete_profiles (id TEXT PRIMARY KEY); CREATE TABLE workout_logs (id TEXT PRIMARY KEY); CREATE TABLE workout_log_evidence (id TEXT PRIMARY KEY); CREATE TABLE __drizzle_migrations (hash TEXT NOT NULL, created_at NUMERIC)')
    sqlite.exec("INSERT INTO workout_log_evidence VALUES ('legacy')")
    assert.deepEqual(inspectGpxAcceptanceMigrationGuard(sqlite), [])
    sqlite.exec(migration.replaceAll('--> statement-breakpoint', ''))
    assert.deepEqual(auditGpxAcceptanceSqliteSchema(sqlite), [])
    assert.deepEqual(sqlite.prepare('SELECT * FROM workout_log_evidence').get(), { id: 'legacy', metric_provenance: null })
    assert.match(inspectGpxAcceptanceMigrationGuard(sqlite).join('; '), /without canonical/)
    sqlite.prepare('INSERT INTO __drizzle_migrations VALUES (?, ?)').run(createHash('sha256').update(migration).digest('hex'), entry.when)
    assert.deepEqual(inspectGpxAcceptanceMigrationGuard(sqlite), [])
    sqlite.exec('DROP INDEX workout_log_gpx_acceptance_operation_unique')
    assert.match(inspectGpxAcceptanceMigrationGuard(sqlite).join('; '), /uniqueness/)
    sqlite.exec("UPDATE __drizzle_migrations SET hash = 'wrong'")
    assert.match(inspectGpxAcceptanceMigrationGuard(sqlite).join('; '), /hash mismatch/)
  } finally {
    sqlite.close()
  }
})
