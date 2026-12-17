import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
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
