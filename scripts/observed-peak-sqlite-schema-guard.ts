import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type Database from 'better-sqlite3'

const tag = '0030_workout_log_observed_peak_hr'

export function auditObservedPeakSqliteSchema(sqlite: Database.Database): string[] {
  const columns = sqlite.pragma('table_xinfo(workout_logs)') as Array<{
    name: string; type: string; notnull: number; dflt_value: string | null; pk: number; hidden: number
  }>
  const peak = columns.find(column => column.name === 'peak_hr')
  return peak && peak.type.toUpperCase() === 'INTEGER' && peak.notnull === 0
    && peak.dflt_value === null && peak.pk === 0 && peak.hidden === 0
    ? [] : ['workout_logs.peak_hr must be nullable INTEGER without default']
}

export function inspectObservedPeakMigrationGuard(sqlite: Database.Database): string[] {
  const root = resolve(import.meta.dirname, '../drizzle/sqlite')
  const journal = JSON.parse(readFileSync(resolve(root, 'meta/_journal.json'), 'utf8')) as {
    entries: Array<{ idx: number; tag: string; when: number }>
  }
  const entry = journal.entries[30]
  if (!entry || entry.idx !== 30 || entry.tag !== tag) return ['KAN-892 canonical 0030 journal missing']
  const rows = sqlite.prepare('SELECT hash, created_at FROM __drizzle_migrations').all() as Array<{ hash: string; created_at: number }>
  const applied = rows.filter(row => row.created_at === entry.when)
  const physical = auditObservedPeakSqliteSchema(sqlite)
  if (applied.length > 1) return ['KAN-892 duplicate 0030 metadata']
  if (applied.length === 0) {
    if (rows.some(row => row.created_at > entry.when)) return ['KAN-892 missing 0030 metadata before later migrations']
    if (physical.length === 0) return ['KAN-892 peak_hr exists without canonical 0030 metadata']
    const columns = sqlite.pragma('table_info(workout_logs)') as Array<{ name: string }>
    return columns.some(column => column.name === 'peak_hr') ? physical : []
  }
  const hash = createHash('sha256').update(readFileSync(resolve(root, tag + '.sql'), 'utf8')).digest('hex')
  if (applied[0].hash !== hash) return ['KAN-892 canonical 0030 hash mismatch']
  return physical
}
