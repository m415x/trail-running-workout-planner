import type { GpxMetricProvenanceMap } from './gpx-metric-acceptance'
import { randomUUID } from 'node:crypto'
import { and, desc, eq, gte, lte, inArray, or, sql } from 'drizzle-orm'

import { db } from '@/db'
import { athleteProfiles, sessions, workoutLogs } from '@/db/schema'
import { workoutLogEvidence } from '@/db/readiness-schema'
import { normalizeRealizedTrainingRecord } from '@/lib/readiness/realized-training'
import {
  resolveAuthoritativeSessionLink,
  type RealizedTrainingSessionLinkCandidate,
} from '@/lib/realized-training/authoritative-session-link'
import { validateManualRealizedTrainingCapture } from '@/lib/realized-training/capture-contract'
import {
  mapManualCaptureToPersistenceRows,
  mapPersistenceToRawRealizedTrainingRecord,
} from '@/lib/realized-training/persistence-mapping'
import type { ManualRealizedTrainingCaptureInput } from '@/types/training/realized-training-capture.types'
import type { RealizedTrainingRecord } from '@/types/training/readiness.types'

export class InvalidRealizedTrainingCaptureError extends Error {
  readonly code = 'invalid_realized_training_capture'

  constructor(
    readonly issues: ReturnType<typeof validateManualRealizedTrainingCapture> extends infer TResult
      ? TResult extends { ok: false; issues: infer TIssues }
        ? TIssues
        : never
      : never,
  ) {
    super('Realized training capture is invalid')
    this.name = 'InvalidRealizedTrainingCaptureError'
  }
}

function now() {
  return new Date().toISOString()
}

function resolveCaptureScope(
  input: ManualRealizedTrainingCaptureInput,
): ManualRealizedTrainingCaptureInput {
  const athlete = db
    .select({
      id: athleteProfiles.id,
      teamId: athleteProfiles.teamId,
      isDeleted: athleteProfiles.isDeleted,
    })
    .from(athleteProfiles)
    .where(eq(athleteProfiles.id, input.athleteId))
    .get() ?? null

  let session: RealizedTrainingSessionLinkCandidate | null = null
  if (input.sessionId !== null) {
    session = db
      .select({
        id: sessions.id,
        teamId: sessions.teamId,
        workoutId: sessions.workoutId,
        isDeleted: sessions.isDeleted,
      })
      .from(sessions)
      .where(eq(sessions.id, input.sessionId))
      .get() ?? null
  }

  return resolveAuthoritativeSessionLink({ capture: input, athlete, session })
}

function normalizePersistenceRow(row: {
  log: typeof workoutLogs.$inferSelect
  evidence: typeof workoutLogEvidence.$inferSelect | null
  teamId: string
}): RealizedTrainingRecord {
  return normalizeRealizedTrainingRecord(
    mapPersistenceToRawRealizedTrainingRecord({
      teamId: row.teamId,
      log: row.log,
      evidence: row.evidence,
    }),
  )
}

/**
 * Reads one realized-training record through the authoritative athlete -> team
 * relationship. The returned H12 record never trusts a caller-provided team id.
 */
export function getRealizedTrainingRecord(id: string): RealizedTrainingRecord | null {
  const row = db
    .select({
      log: workoutLogs,
      evidence: workoutLogEvidence,
      teamId: athleteProfiles.teamId,
    })
    .from(workoutLogs)
    .innerJoin(athleteProfiles, eq(workoutLogs.athleteId, athleteProfiles.id))
    .leftJoin(workoutLogEvidence, eq(workoutLogEvidence.workoutLogId, workoutLogs.id))
    .where(and(eq(workoutLogs.id, id), eq(workoutLogs.isDeleted, false), eq(athleteProfiles.isDeleted, false)))
    .get()

  return row ? normalizePersistenceRow(row) : null
}

/**
 * Lists durable realized-training evidence for one athlete, newest analysis day
 * first. Both athlete and team are required at this repository boundary so a
 * future caller cannot bypass the team-scoped server action by supplying only an
 * athlete ID. Planned sessions are not returned unless an explicit realized row
 * links to them; absence of a row remains unknown rather than "missed".
 */
export function listRealizedTrainingRecordsForAthlete(
  athleteId: string,
  teamId: string,
): RealizedTrainingRecord[] {
  const rows = db
    .select({
      log: workoutLogs,
      evidence: workoutLogEvidence,
      teamId: athleteProfiles.teamId,
    })
    .from(workoutLogs)
    .innerJoin(athleteProfiles, eq(workoutLogs.athleteId, athleteProfiles.id))
    .leftJoin(workoutLogEvidence, eq(workoutLogEvidence.workoutLogId, workoutLogs.id))
    .where(and(
      eq(workoutLogs.athleteId, athleteId),
      eq(athleteProfiles.teamId, teamId),
      eq(workoutLogs.isDeleted, false),
      eq(athleteProfiles.isDeleted, false),
    ))
    .orderBy(desc(workoutLogs.date), desc(workoutLogs.loggedAt))
    .all()

  return rows.map(normalizePersistenceRow)
}

/**
 * Week/range variant used by calendar read models. It consumes the same durable
 * boundary as H12 and never infers realized training from planned sessions.
 */
export function listRealizedTrainingRecordsForAthleteInDateRange(
  athleteId: string,
  teamId: string,
  startDate: string,
  endDate: string,
): RealizedTrainingRecord[] {
  const rows = db
    .select({
      log: workoutLogs,
      evidence: workoutLogEvidence,
      teamId: athleteProfiles.teamId,
    })
    .from(workoutLogs)
    .innerJoin(athleteProfiles, eq(workoutLogs.athleteId, athleteProfiles.id))
    .leftJoin(workoutLogEvidence, eq(workoutLogEvidence.workoutLogId, workoutLogs.id))
    .where(and(
      eq(workoutLogs.athleteId, athleteId),
      eq(athleteProfiles.teamId, teamId),
      gte(workoutLogs.date, startDate),
      lte(workoutLogs.date, endDate),
      eq(workoutLogs.isDeleted, false),
      eq(athleteProfiles.isDeleted, false),
    ))
    .orderBy(desc(workoutLogs.date), desc(workoutLogs.loggedAt))
    .all()

  return rows.map(normalizePersistenceRow)
}

/**
 * Persists the realized row and its evidence sidecar in one SQLite transaction.
 * A partial write must never be observable: either both rows commit or neither
 * does. Provenance is server-owned for manual capture.
 */
export function createManualRealizedTrainingRecord(
  input: ManualRealizedTrainingCaptureInput,
  metricProvenance?: GpxMetricProvenanceMap,
): RealizedTrainingRecord {
  const validation = validateManualRealizedTrainingCapture(input)
  if (!validation.ok) throw new InvalidRealizedTrainingCaptureError(validation.issues)

  const scopedCapture = resolveCaptureScope(validation.value)
  const timestamp = now()
  const rows = mapManualCaptureToPersistenceRows(scopedCapture, {
    workoutLogId: randomUUID(),
    evidenceId: randomUUID(),
    loggedAt: timestamp,
  })

  db.transaction((tx) => {
    tx.insert(workoutLogs)
      .values({
        ...rows.workoutLog,
        createdAt: timestamp,
        updatedAt: timestamp,
      })
      .run()

    tx.insert(workoutLogEvidence)
      .values({
        ...rows.evidence,
        ...(metricProvenance ? { metricProvenance } : {}),
        knownMetricFields: [...rows.evidence.knownMetricFields],
        createdAt: timestamp,
        updatedAt: timestamp,
      })
      .run()
  })

  const persisted = getRealizedTrainingRecord(rows.workoutLog.id)
  if (!persisted) {
    throw new Error('Realized training record was committed but could not be reloaded')
  }

  return persisted
}

/** Recover only records sharing an authoritative session or stable imported
 * identity with the requested evidence. Scope remains athlete and Team owned.
 */
export function listRelatedRealizedTrainingRecords(
  athleteId: string,
  teamId: string,
  sessionIds: readonly string[],
  sourceKeys: readonly { source: RealizedTrainingRecord['provenance']['source']; sourceActivityId: string }[],
): RealizedTrainingRecord[] {
  const predicates = [
    ...(sessionIds.length ? [inArray(workoutLogs.sessionId, [...sessionIds])] : []),
    ...sourceKeys.map(key => and(eq(workoutLogEvidence.source, key.source), sql`trim(${workoutLogEvidence.sourceActivityId}) = ${key.sourceActivityId}`)),
  ]
  if (!predicates.length) return []
  return db.select({ log: workoutLogs, evidence: workoutLogEvidence, teamId: athleteProfiles.teamId })
    .from(workoutLogs)
    .innerJoin(athleteProfiles, eq(workoutLogs.athleteId, athleteProfiles.id))
    .leftJoin(workoutLogEvidence, eq(workoutLogEvidence.workoutLogId, workoutLogs.id))
    .where(and(eq(workoutLogs.athleteId, athleteId), eq(athleteProfiles.teamId, teamId),
      eq(workoutLogs.isDeleted, false), eq(athleteProfiles.isDeleted, false), or(...predicates)))
    .orderBy(desc(workoutLogs.date), desc(workoutLogs.loggedAt))
    .all().map(normalizePersistenceRow)
}

/** Factual display only; separate from H12 and never expose private receipt digests. */
export function listRealizedMetricProvenance(athleteId: string, teamId: string): Record<string, GpxMetricProvenanceMap> {
  const rows = db.select({ id: workoutLogs.id, provenance: workoutLogEvidence.metricProvenance })
    .from(workoutLogs)
    .innerJoin(athleteProfiles, eq(workoutLogs.athleteId, athleteProfiles.id))
    .innerJoin(workoutLogEvidence, eq(workoutLogEvidence.workoutLogId, workoutLogs.id))
    .where(and(eq(workoutLogs.athleteId, athleteId), eq(athleteProfiles.teamId, teamId), eq(athleteProfiles.isDeleted, false), eq(workoutLogs.isDeleted, false), eq(workoutLogEvidence.isDeleted, false), eq(workoutLogEvidence.source, 'manual')))
    .all()
  return Object.fromEntries(rows.filter(row => row.provenance && Object.keys(row.provenance).length).map(row => [row.id, row.provenance!]))
}
