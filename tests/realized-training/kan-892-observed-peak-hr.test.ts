import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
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
    'CREATE TABLE athlete_profiles (id TEXT PRIMARY KEY, team_id TEXT NOT NULL, is_deleted INTEGER NOT NULL DEFAULT 0, physiology TEXT)',
    'CREATE TABLE workout_logs (id TEXT PRIMARY KEY, is_deleted INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, athlete_id TEXT NOT NULL, session_id TEXT, workout_id TEXT, date TEXT NOT NULL, status TEXT NOT NULL, distance_km REAL NOT NULL DEFAULT 0, duration_min REAL NOT NULL DEFAULT 0, elevation_gain INTEGER NOT NULL DEFAULT 0, avg_hr INTEGER, peak_hr INTEGER, feeling TEXT, rpe INTEGER, athlete_notes TEXT, performed_at TEXT, logged_at TEXT NOT NULL)',
    'CREATE TABLE workout_log_evidence (id TEXT PRIMARY KEY, is_deleted INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, workout_log_id TEXT NOT NULL, source TEXT NOT NULL, source_activity_id TEXT, known_metric_fields TEXT NOT NULL, metric_provenance TEXT)',
    'CREATE TABLE workout_log_corrections (id TEXT PRIMARY KEY, is_deleted INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, workout_log_id TEXT NOT NULL, corrected_by_user_id TEXT NOT NULL, corrected_at TEXT NOT NULL, reason TEXT, before_snapshot TEXT NOT NULL, after_snapshot TEXT NOT NULL)',
  ]) db.run(sql.raw(ddl))
  db.run(sql.raw("INSERT INTO athlete_profiles VALUES ('i1-a','i1-team',0,'{\"maxHr\":195,\"restHr\":52}'),('i1-b','other-team',0,NULL)"))
  db.run(sql.raw('CREATE TABLE teams (id TEXT PRIMARY KEY)'))
  db.run(sql.raw('CREATE TABLE users (id TEXT PRIMARY KEY)'))
  db.run(sql.raw("INSERT INTO teams VALUES ('i1-team')"))
  db.run(sql.raw("INSERT INTO users VALUES ('actor-a')"))
  const journal = JSON.parse(readFileSync('drizzle/sqlite/meta/_journal.json', 'utf8')) as { entries: { tag: string }[] }
  const biometricMigration = journal.entries[27].tag
  assert.match(biometricMigration, /^0027_/)
  for (const statement of readFileSync('drizzle/sqlite/' + biometricMigration + '.sql', 'utf8').split('--> statement-breakpoint')) {
    if (statement.trim()) db.run(sql.raw(statement))
  }
  db.run(sql.raw(`INSERT INTO athlete_biometric_observations
    (id, team_id, athlete_profile_id, kind, value_scaled, unit, observed_on, recorded_at, recorded_by_user_id, source, supersedes_observation_id, operation_key, request_digest, correction_reason)
    VALUES ('obs-1','i1-team','i1-a','max_hr',194,'bpm','2026-12-01','2026-12-01T12:00:00Z','actor-a','athlete_declared',NULL,'op-1','digest-1',NULL),
    ('obs-2','i1-team','i1-a','max_hr',195,'bpm','2026-12-02','2026-12-02T12:00:00Z','actor-a','athlete_declared','obs-1','op-2','digest-2','correction')`))
  db.run(sql.raw('CREATE TABLE physiology_records (id TEXT PRIMARY KEY, athlete_id TEXT NOT NULL, max_hr INTEGER NOT NULL, rest_hr INTEGER NOT NULL)'))
  db.run(sql.raw("INSERT INTO physiology_records VALUES ('phys-1','i1-a',195,52)"))
  db.run(sql.raw('CREATE TABLE field_performance_tests (id TEXT PRIMARY KEY, athlete_id TEXT NOT NULL, elapsed_time_sec REAL NOT NULL, review_status TEXT)'))
  db.run(sql.raw("INSERT INTO field_performance_tests VALUES ('test-1','i1-a',220,'accepted')"))
  db.run(sql.raw('CREATE TABLE field_performance_test_events (id TEXT PRIMARY KEY, team_id TEXT NOT NULL)'))
  db.run(sql.raw("INSERT INTO field_performance_test_events VALUES ('event-1','i1-team')"))
  const protectedTables = ['athlete_profiles', 'athlete_biometric_observations', 'physiology_records', 'field_performance_tests', 'field_performance_test_events']
  const physiologicalSnapshot = () => protectedTables.map(table => db.all(sql.raw('SELECT * FROM ' + table + ' ORDER BY id')))
  const physiologicalBefore = physiologicalSnapshot()
  // Reject even transient writes that a final-state comparison alone would miss.
  for (const table of protectedTables) {
    for (const operation of ['INSERT', 'UPDATE', 'DELETE']) {
      db.run(sql.raw(`CREATE TRIGGER protect_${table}_${operation} BEFORE ${operation} ON ${table} BEGIN SELECT RAISE(ABORT, 'unexpected physiological write'); END`))
    }
  }
  const created = createManualRealizedTrainingRecord(input())
  assert.deepEqual(peakOf(created.metrics), known(180))
  assert.deepEqual(physiologicalSnapshot(), physiologicalBefore)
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
  const corrected = correctManualRealizedTrainingRecord({ ...request, replacement: input(known(185)) })
  assert.deepEqual(peakOf(corrected.metrics), known(185))
  assert.deepEqual(physiologicalSnapshot(), physiologicalBefore)
  assert.deepEqual(listRealizedTrainingCorrections(created.id)[0], audit[0])
  const cleared = correctManualRealizedTrainingRecord({ ...request, replacement: input(unknown) })
  assert.equal((peakOf(cleared.metrics) as {state?: string})?.state, 'unknown')
  assert.deepEqual(physiologicalSnapshot(), physiologicalBefore)
})
