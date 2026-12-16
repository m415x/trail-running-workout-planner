import assert from 'node:assert/strict'
import test from 'node:test'
import { sql } from 'drizzle-orm'
import { db } from '@/db'
import { validateManualRealizedTrainingCapture } from '@/lib/realized-training/capture-contract'
import { createManualRealizedTrainingRecord, getRealizedTrainingRecord } from '@/lib/realized-training/realized-training-repository'
import { correctManualRealizedTrainingRecord, listRealizedTrainingCorrections } from '@/lib/realized-training/realized-training-correction-repository'
import { normalizeRealizedTrainingRecord } from '@/lib/readiness/realized-training'
import { evaluateReadinessDataSufficiency } from '@/lib/readiness/data-sufficiency'
import type { ManualRealizedTrainingCaptureInput, RealizedTrainingCaptureMetric } from '@/types/training/realized-training-capture.types'

const known = (value: number) => ({ state: 'known' as const, value })
const unknown = { state: 'unknown' } as const
const originalFields = ['distanceKm', 'durationMin', 'elevationGainM', 'avgHrBpm', 'rpe'] as const
function input(peak: RealizedTrainingCaptureMetric = known(180), avg = known(160)) {
  return {
    athleteId: 'i1-a', sessionId: null, workoutId: null, date: '2026-12-15',
    performedAt: '2026-12-15T08:00:00-03:00', status: 'completed' as const,
    metrics: { distanceKm: known(8), durationMin: known(60), elevationGainM: known(300), avgHrBpm: avg, rpe: known(5), peakHrBpm: peak },
    feeling: null, athleteNotes: 'original',
  } satisfies ManualRealizedTrainingCaptureInput
}
// Structural lookup permits the baseline to fail on behavior, not a missing export.
function peakOf(metrics: object) {
  return Reflect.get(metrics, 'peakHrBpm') as unknown
}

test('KAN-892 D4 rejects invalid and contradictory observed maxima', () => {
  for (const n of [0, -1, 180.5, NaN, Infinity, 251, 2147483647, 159]) {
    assert.equal(validateManualRealizedTrainingCapture(input(known(n))).ok, false, 'invalid peak: ' + n)
  }
  for (const n of [160, 180, 250]) assert.equal(validateManualRealizedTrainingCapture(input(known(n))).ok, true)
  assert.equal(validateManualRealizedTrainingCapture(input(known(1), known(1))).ok, true)
  assert.equal(validateManualRealizedTrainingCapture(input(unknown)).ok, true)
})

test('KAN-892 historical quality, limitations and Readiness coverage remain unchanged', () => {
  const raw = {
    id: 'legacy', teamId: 'i1-team', athleteId: 'i1-a', sessionId: null, workoutId: null,
    date: '2026-12-15', status: 'completed' as const, distanceKm: 8, durationMin: 60,
    elevationGainM: 300, avgHrBpm: 160, rpe: 5, loggedAt: '2026-12-15T12:00:00Z',
    source: 'manual' as const, sourceActivityId: null, knownMetricFields: originalFields,
  }
  const old = normalizeRealizedTrainingRecord(raw)
  assert.equal(old.quality, 'usable')
  assert.ok(!old.limitations.includes('partial_metric_coverage'))
  assert.equal((peakOf(old.metrics) as {state?: string} | undefined)?.state, 'unknown')
  const withPeak = { ...raw, peakHrBpm: 180, knownMetricFields: [...originalFields, 'peakHrBpm' as const] }
  const current = normalizeRealizedTrainingRecord(withPeak)
  assert.deepEqual(peakOf(current.metrics), known(180))
  assert.equal(current.quality, old.quality)
  assert.deepEqual(current.limitations, old.limitations)
  const coverage = (record: typeof old) => evaluateReadinessDataSufficiency({
    records: [record], teamId: 'i1-team', athleteId: 'i1-a', endDate: '2026-12-15',
    policy: { lookbackDays: 28, bucketDays: 7, minimumPerformedSessions: 1, minimumActiveBuckets: 1, minimumMetricCoverageRatio: 0.75 },
  })
  assert.deepEqual(coverage(current), coverage(old))
  assert.deepEqual(Object.keys(coverage(current).coverage.metrics).sort(), [...originalFields].sort())
})

test('KAN-892 runner-owned SQLite round trip, effective correction, audit and denial', () => {
  for (const ddl of [
    'CREATE TABLE athlete_profiles (id TEXT PRIMARY KEY, team_id TEXT NOT NULL, is_deleted INTEGER NOT NULL DEFAULT 0)',
    'CREATE TABLE workout_logs (id TEXT PRIMARY KEY, is_deleted INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, athlete_id TEXT NOT NULL, session_id TEXT, workout_id TEXT, date TEXT NOT NULL, status TEXT NOT NULL, distance_km REAL NOT NULL DEFAULT 0, duration_min REAL NOT NULL DEFAULT 0, elevation_gain INTEGER NOT NULL DEFAULT 0, avg_hr INTEGER, peak_hr INTEGER, feeling TEXT, rpe INTEGER, athlete_notes TEXT, performed_at TEXT, logged_at TEXT NOT NULL)',
    'CREATE TABLE workout_log_evidence (id TEXT PRIMARY KEY, is_deleted INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, workout_log_id TEXT NOT NULL, source TEXT NOT NULL, source_activity_id TEXT, known_metric_fields TEXT NOT NULL)',
    'CREATE TABLE workout_log_corrections (id TEXT PRIMARY KEY, is_deleted INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, workout_log_id TEXT NOT NULL, corrected_by_user_id TEXT NOT NULL, corrected_at TEXT NOT NULL, reason TEXT, before_snapshot TEXT NOT NULL, after_snapshot TEXT NOT NULL)',
  ]) db.run(sql.raw(ddl))
  db.run(sql.raw("INSERT INTO athlete_profiles VALUES ('i1-a','i1-team',0),('i1-b','other-team',0)"))
  const created = createManualRealizedTrainingRecord(input())
  assert.deepEqual(peakOf(created.metrics), known(180))
  assert.deepEqual(peakOf(getRealizedTrainingRecord(created.id)!.metrics), known(180))
  const snapshot = () => ['workout_logs', 'workout_log_evidence', 'workout_log_corrections'].map(table => db.all(sql.raw('SELECT * FROM ' + table + ' ORDER BY id')))
  const before = snapshot()
  assert.throws(() => createManualRealizedTrainingRecord(input(known(251))))
  const request = { workoutLogId: created.id, athleteId: 'i1-a', correctedByUserId: 'actor-a', reason: null, replacement: input() }
  assert.throws(() => correctManualRealizedTrainingRecord({ ...request, athleteId: 'i1-b' }))
  assert.throws(() => correctManualRealizedTrainingRecord({ ...request, replacement: input(known(180), known(190)) }))
  assert.throws(() => correctManualRealizedTrainingRecord({ ...request, replacement: input(known(150)) }))
  assert.deepEqual(snapshot(), before)
  const legacyReplacement: ManualRealizedTrainingCaptureInput = { ...input(), metrics: { distanceKm: known(8), durationMin: known(60), elevationGainM: known(300), avgHrBpm: known(160), rpe: known(5) }, athleteNotes: 'edited notes' }
  assert.throws(() => correctManualRealizedTrainingRecord({ ...request, replacement: { ...legacyReplacement, metrics: { ...legacyReplacement.metrics, avgHrBpm: known(190) } } }))
  assert.deepEqual(snapshot(), before)
  const notesOnly = correctManualRealizedTrainingRecord({ ...request, replacement: legacyReplacement })
  assert.deepEqual(peakOf(notesOnly.metrics), known(180))
  const audit = listRealizedTrainingCorrections(created.id)
  assert.equal(audit.length, 1)
  assert.deepEqual(peakOf(audit[0].before.metrics), known(180))
  assert.deepEqual(peakOf(audit[0].after.metrics), known(180))
  const corrected = correctManualRealizedTrainingRecord({ ...request, replacement: input(known(190)) })
  assert.deepEqual(peakOf(corrected.metrics), known(190))
  assert.deepEqual(listRealizedTrainingCorrections(created.id)[0], audit[0])
  const cleared = correctManualRealizedTrainingRecord({ ...request, replacement: input(unknown) })
  assert.equal((peakOf(cleared.metrics) as {state?: string})?.state, 'unknown')
})
