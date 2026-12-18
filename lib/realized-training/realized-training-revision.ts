import { createHash } from 'node:crypto'

function stable(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null'
  if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']'
  const obj = value as Record<string, unknown>
  return '{' + Object.keys(obj).filter(k => obj[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + stable(obj[k])).join(',') + '}'
}
export const digestRealizedTrainingValue = (value: unknown) => createHash('sha256').update(stable(value)).digest('hex')

/** Canonical edit revision: the exact persisted row and append-only audit IDs. */
export const realizedTrainingRevision = (row: unknown, revisions: readonly string[]) =>
  digestRealizedTrainingValue({ row, revisions: [...revisions].sort() })
