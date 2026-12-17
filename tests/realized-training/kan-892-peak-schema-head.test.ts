import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import Database from 'better-sqlite3'

test('KAN-892 physical HEAD verifier must require nullable integer peak_hr before reconciliation', () => {
  const verifier = readFileSync('scripts/verify-sqlite.ts', 'utf8')
  assert.match(verifier, /auditObservedPeakSqliteSchema\(sqlite\)/)
})

test('KAN-892 versioned upgrade must reject registered 0030 physical drift before reconciliation', () => {
  const upgrade = readFileSync('scripts/upgrade-sqlite.ts', 'utf8')
  assert.match(upgrade, /inspectObservedPeakMigrationGuard\(preflight\)/)
  assert.ok(upgrade.indexOf('inspectObservedPeakMigrationGuard(preflight)') < upgrade.indexOf("if (state === 'versioned' && reconcileVersionedHeadMetadata())"))
})

test('KAN-892 physical guard detects absent and incompatible columns and accepts nullable integer', async () => {
  const path = '../../scripts/observed-peak-sqlite-schema-guard'
  const { auditObservedPeakSqliteSchema } = await import(path)
  for (const [definition, expected] of [['', false], [', peak_hr TEXT', false], [', peak_hr INTEGER NOT NULL DEFAULT 0', false], [', peak_hr INTEGER', true]] as const) {
    const sqlite = new Database(':memory:')
    try {
      sqlite.exec('CREATE TABLE workout_logs (id TEXT PRIMARY KEY' + definition + ')')
      assert.equal(auditObservedPeakSqliteSchema(sqlite).length === 0, expected)
    } finally {
      sqlite.close()
    }
  }
})
