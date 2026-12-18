import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type Database from 'better-sqlite3'

type Column = { name: string; type: string; notnull: number; dflt_value: string | null; pk: number; hidden: number }
const table = 'workout_log_gpx_acceptances'
const index = 'workout_log_gpx_acceptance_operation_unique'
const keys = ['team_id', 'athlete_id', 'actor_user_id', 'operation_id']
const receiptColumns = ['id', ...keys, 'workout_log_id', 'request_digest', 'file_digest', 'result_snapshot', 'created_at']
const columns = (sqlite: Database.Database, name: string) => sqlite.pragma('table_xinfo(' + name + ')') as Column[]

export function auditGpxAcceptanceSqliteSchema(sqlite: Database.Database): string[] {
  const failures: string[] = []
  const provenance = columns(sqlite, 'workout_log_evidence').find(c => c.name === 'metric_provenance')
  if (!provenance || provenance.type.toUpperCase() !== 'TEXT' || provenance.notnull !== 0 || provenance.dflt_value !== null || provenance.pk !== 0 || provenance.hidden !== 0) {
    failures.push('workout_log_evidence.metric_provenance must be nullable TEXT without default')
  }
  const actual = columns(sqlite, table)
  if (actual.length !== receiptColumns.length || receiptColumns.some(name => {
    const c = actual.find(column => column.name === name)
    return !c || c.type.toUpperCase() !== 'TEXT' || c.notnull !== 1 || c.dflt_value !== null || c.hidden !== 0 || c.pk !== (name === 'id' ? 1 : 0)
  })) failures.push(table + ' columns are missing or incompatible')
  const indexes = sqlite.pragma('index_list(' + table + ')') as Array<{ name: string; unique: number; partial: number }>
  const unique = indexes.find(i => i.name === index)
  const indexed = sqlite.pragma('index_info(' + index + ')') as Array<{ seqno: number; name: string }>
  if (!unique || unique.unique !== 1 || unique.partial !== 0 || JSON.stringify(indexed.sort((a,b) => a.seqno - b.seqno).map(c => c.name)) !== JSON.stringify(keys)) {
    failures.push(table + ' requires exact scoped operation uniqueness')
  }
  const foreign = sqlite.pragma('foreign_key_list(' + table + ')') as Array<{ from: string; table: string; to: string; on_delete: string; on_update: string }>
  const expected = [['team_id', 'teams'], ['athlete_id', 'athlete_profiles'], ['actor_user_id', 'users'], ['workout_log_id', 'workout_logs']]
  if (foreign.length !== expected.length || expected.some(([from, target]) => !foreign.some(f => f.from === from && f.table === target && f.to === 'id' && f.on_delete.toUpperCase() === 'RESTRICT' && f.on_update.toUpperCase() === 'NO ACTION'))) {
    failures.push(table + ' requires four restrictive foreign keys')
  }
  return failures
}

export function inspectGpxAcceptanceMigrationGuard(sqlite: Database.Database): string[] {
  const root = resolve(import.meta.dirname, '../drizzle/sqlite')
  const journal = JSON.parse(readFileSync(resolve(root, 'meta/_journal.json'), 'utf8')) as {
    entries: Array<{ idx: number; tag: string; when: number }>
  }
  const entry = journal.entries[31]
  if (!entry || entry.idx !== 31 || entry.tag !== '0031_regular_lake') return ['KAN-893 canonical 0031 journal missing']
  const rows = sqlite.prepare('SELECT hash, created_at FROM __drizzle_migrations').all() as Array<{ hash: string; created_at: number }>
  const applied = rows.filter(row => row.created_at === entry.when)
  if (applied.length > 1) return ['KAN-893 duplicate 0031 metadata']
  if (!applied.length) {
    if (rows.some(row => row.created_at > entry.when)) return ['KAN-893 missing 0031 metadata before later migrations']
    const hasColumn = columns(sqlite, 'workout_log_evidence').some(c => c.name === 'metric_provenance')
    const hasTable = !!sqlite.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(table)
    return hasColumn || hasTable ? ['KAN-893 GPX physical schema exists without canonical 0031 metadata'] : []
  }
  const hash = createHash('sha256').update(readFileSync(resolve(root, entry.tag + '.sql'), 'utf8')).digest('hex')
  if (applied[0].hash !== hash) return ['KAN-893 canonical 0031 hash mismatch']
  return auditGpxAcceptanceSqliteSchema(sqlite)
}
