import { createHash, randomUUID } from 'node:crypto'
import { and, eq } from 'drizzle-orm'
import { db } from '@/db'
import { athleteProfiles, workoutLogs } from '@/db/schema'
import { workoutLogEvidence, workoutLogCorrections, workoutLogGpxAcceptances } from '@/db/readiness-schema'
import { mapPersistenceToManualRealizedTrainingClientInput } from './persistence-mapping'
import { prepareGpxMetricAcceptance } from './gpx-metric-acceptance'
import { createManualRealizedTrainingRecord } from './realized-training-repository'
import { correctManualRealizedTrainingRecord } from './realized-training-correction-repository'
import type { ManualRealizedTrainingCaptureInput } from '@/types/training/realized-training-capture.types'
import type { RealizedTrainingRecord } from '@/types/training/readiness.types'

type Scope = { userId: string; teamId: string; athleteProfileId: string }
type Target = { kind: 'create' } | { kind: 'correct'; workoutLogId: string; expectedRevision: string }
type Request = { scope: Scope; operationId: string; xml: string; selected: readonly string[]; capture: ManualRealizedTrainingCaptureInput; target: Target; reason?: string | null }
type Result = { ok: true; record: RealizedTrainingRecord } | { ok: false; reason: string }

function stable(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null'
  if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']'
  const obj = value as Record<string, unknown>
  return '{' + Object.keys(obj).filter(k => obj[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + stable(obj[k])).join(',') + '}'
}
const digest = (value: unknown) => createHash('sha256').update(stable(value)).digest('hex')

function scopeExists(scope: Scope) {
  return !!db.select({ id: athleteProfiles.id }).from(athleteProfiles).where(and(eq(athleteProfiles.id, scope.athleteProfileId), eq(athleteProfiles.teamId, scope.teamId), eq(athleteProfiles.isDeleted, false))).get()
}

/** Repository scope is supplied only by the authenticated SELF/H6 boundary. */
export function getRealizedGpxEditState(scope: Scope, id: string) {
  return db.transaction(() => {
  if (!scopeExists(scope)) return null
  const row = db.select({ log: workoutLogs, evidence: workoutLogEvidence }).from(workoutLogs)
    .innerJoin(workoutLogEvidence, eq(workoutLogEvidence.workoutLogId, workoutLogs.id))
    .where(and(eq(workoutLogs.id, id), eq(workoutLogs.athleteId, scope.athleteProfileId), eq(workoutLogs.isDeleted, false))).get()
  if (!row || row.evidence.source !== 'manual') return null
  const revisions = db.select({ id: workoutLogCorrections.id }).from(workoutLogCorrections)
    .where(eq(workoutLogCorrections.workoutLogId, id)).all().map(r => r.id).sort()
  const editableInput = mapPersistenceToManualRealizedTrainingClientInput(row)
  return editableInput ? { editableInput, revision: digest({ row, revisions }), metricProvenance: row.evidence.metricProvenance ?? {} } : null
  })
}

export function getRealizedGpxRevision(scope: Scope, id: string): string | null {
  return getRealizedGpxEditState(scope, id)?.revision ?? null
}

/** Immediate SQLite transaction serializes receipt lookup, revision check,
 * WorkoutLog/evidence/audit mutation and receipt insertion across connections.
 * Nested repository transactions are savepoints on the same connection.
 */
export function acceptRealizedGpx(input: Request): Result {
  try {
    if (!input.selected.length || input.capture.athleteId !== input.scope.athleteProfileId) return { ok: false, reason: 'invalid_scope_or_selection' }
    const prepared = prepareGpxMetricAcceptance(input)
    if (!prepared.ok) return prepared
    if (!prepared.fileDigest) return { ok: false, reason: 'invalid_gpx' }
    const fileDigest = prepared.fileDigest
    const requestDigest = digest({ capture: prepared.capture, target: input.target, selected: [...input.selected].sort(), provenance: prepared.provenance, fileDigest, reason: input.reason ?? null })
    return db.transaction((): Result => {
      if (!scopeExists(input.scope)) return { ok: false, reason: 'denied' }
      const receipt = db.select().from(workoutLogGpxAcceptances).where(and(
        eq(workoutLogGpxAcceptances.teamId, input.scope.teamId),
        eq(workoutLogGpxAcceptances.athleteId, input.scope.athleteProfileId),
        eq(workoutLogGpxAcceptances.actorUserId, input.scope.userId),
        eq(workoutLogGpxAcceptances.operationId, input.operationId),
      )).get()
      if (receipt) return receipt.requestDigest === requestDigest
        ? { ok: true, record: receipt.resultSnapshot }
        : { ok: false, reason: 'operation_conflict' }
      let record: RealizedTrainingRecord
      if (input.target.kind === 'create') record = createManualRealizedTrainingRecord(prepared.capture, prepared.provenance)
      else {
        const revision = getRealizedGpxRevision(input.scope, input.target.workoutLogId)
        if (!revision || revision !== input.target.expectedRevision) return { ok: false, reason: 'revision_conflict' }
        record = correctManualRealizedTrainingRecord({
          workoutLogId: input.target.workoutLogId, athleteId: input.scope.athleteProfileId,
          correctedByUserId: input.scope.userId, reason: input.reason ?? null, replacement: prepared.capture,
        }, prepared.provenance)
      }
      db.insert(workoutLogGpxAcceptances).values({
        id: randomUUID(), teamId: input.scope.teamId, athleteId: input.scope.athleteProfileId,
        actorUserId: input.scope.userId, operationId: input.operationId, workoutLogId: record.id,
        fileDigest, requestDigest, resultSnapshot: record, createdAt: new Date().toISOString(),
      }).run()
      return { ok: true, record }
    }, { behavior: 'immediate' })
  } catch {
    return { ok: false, reason: 'gpx_persistence_failed' }
  }
}
