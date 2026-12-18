import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { beforeEach, test } from 'node:test'
import { sqliteConnection as db } from '@/db'
import { correctManualRealizedTrainingRecord, listRealizedTrainingCorrections } from '@/lib/realized-training/realized-training-correction-repository'
import type { ManualRealizedTrainingCaptureInput } from '@/types/training/realized-training-capture.types'

// Runner-owned SQLite only. Minimal physical fixture; canonical generated
// migrations and cross-connection concurrency get separate integration tests.
const modulePath = '../../lib/realized-training/gpx-acceptance-repository'
const xml = readFileSync('tests/fixtures/gpx/kan-893-segments.gpx', 'utf8')
const known = (value: number) => ({ state: 'known' as const, value })
const capture: ManualRealizedTrainingCaptureInput = {
  athleteId: 'gpx-a', sessionId: null, workoutId: null,
  date: '2026-12-01', performedAt: '2026-12-01T08:00:00Z', status: 'completed',
  metrics: { distanceKm: known(5), durationMin: known(45), elevationGainM: known(50), avgHrBpm: known(150), peakHrBpm: { state: 'unknown' }, rpe: known(6) },
  feeling: null, athleteNotes: 'manual',
}
const scope = { userId: 'actor-a', teamId: 'team-a', athleteProfileId: 'gpx-a' }
const request = { scope, operationId: 'op-a', xml, selected: ['peakHrBpm', 'elevationGainM'], capture, target: { kind: 'create' as const } }
function rows(table: string) {
  return db.prepare('SELECT * FROM ' + table + ' ORDER BY id').all()
}
const snapshot = () => ['workout_logs', 'workout_log_evidence', 'workout_log_corrections', 'workout_log_gpx_acceptances'].map(rows)
function evidence(id: string) {
  const row = db.prepare('SELECT source, source_activity_id, metric_provenance FROM workout_log_evidence WHERE workout_log_id = ?').get(id) as { source: string; source_activity_id: string | null; metric_provenance: string | null }
  return { source: row.source, sourceActivityId: row.source_activity_id, provenance: JSON.parse(row.metric_provenance ?? '{}') }
}

beforeEach(() => {
  assert.equal(db.name, ':memory:', 'this destructive fixture requires private in-memory SQLite')
  db.exec(
    'DROP TABLE IF EXISTS workout_log_gpx_acceptances; DROP TABLE IF EXISTS workout_log_corrections; DROP TABLE IF EXISTS workout_log_evidence; DROP TABLE IF EXISTS workout_logs; DROP TABLE IF EXISTS athlete_profiles; DROP TABLE IF EXISTS users; DROP TABLE IF EXISTS teams;' +
    'CREATE TABLE teams (id TEXT PRIMARY KEY); CREATE TABLE users (id TEXT PRIMARY KEY);' +
    'CREATE TABLE athlete_profiles (id TEXT PRIMARY KEY, team_id TEXT NOT NULL, is_deleted INTEGER NOT NULL DEFAULT 0);' +
    'CREATE TABLE workout_logs (id TEXT PRIMARY KEY, is_deleted INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, athlete_id TEXT NOT NULL, session_id TEXT, workout_id TEXT, date TEXT NOT NULL, status TEXT NOT NULL, distance_km REAL NOT NULL DEFAULT 0, duration_min REAL NOT NULL DEFAULT 0, elevation_gain INTEGER NOT NULL DEFAULT 0, avg_hr INTEGER, peak_hr INTEGER, feeling TEXT, rpe INTEGER, athlete_notes TEXT, performed_at TEXT, logged_at TEXT NOT NULL);' +
    'CREATE TABLE workout_log_evidence (id TEXT PRIMARY KEY, is_deleted INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, workout_log_id TEXT NOT NULL UNIQUE, source TEXT NOT NULL, source_activity_id TEXT, known_metric_fields TEXT NOT NULL, metric_provenance TEXT);' +
    'CREATE TABLE workout_log_corrections (id TEXT PRIMARY KEY, is_deleted INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, workout_log_id TEXT NOT NULL, corrected_by_user_id TEXT NOT NULL, corrected_at TEXT NOT NULL, reason TEXT, before_snapshot TEXT NOT NULL, after_snapshot TEXT NOT NULL);' +
    'CREATE TABLE workout_log_gpx_acceptances (id TEXT PRIMARY KEY, team_id TEXT NOT NULL, athlete_id TEXT NOT NULL, actor_user_id TEXT NOT NULL, operation_id TEXT NOT NULL, workout_log_id TEXT NOT NULL, request_digest TEXT NOT NULL, file_digest TEXT NOT NULL, result_snapshot TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE(team_id, athlete_id, actor_user_id, operation_id));' +
    "INSERT INTO teams VALUES ('team-a'),('team-b'); INSERT INTO users VALUES ('actor-a'),('actor-b'); INSERT INTO athlete_profiles VALUES ('gpx-a','team-a',0),('gpx-b','team-b',0);"
  )
})

test('KAN-893 durable acceptance: canonical manual WorkoutLog, selected provenance, exact replay and independent operation', async () => {
  const api = await import(modulePath)
  const first = api.acceptRealizedGpx(request)
  assert.equal(first.ok, true)
  const id = first.record.id
  assert.deepEqual(first.record.metrics.peakHrBpm, known(180))
  assert.deepEqual(first.record.metrics.elevationGainM, known(15))
  const persisted = evidence(id)
  assert.equal(persisted.source, 'manual')
  assert.equal(persisted.sourceActivityId, null)
  assert.deepEqual(Object.keys(persisted.provenance).sort(), ['elevationGainM', 'peakHrBpm'])
  assert.equal(persisted.provenance.peakHrBpm.operationId, 'op-a')
  const before = snapshot()
  assert.deepEqual(api.acceptRealizedGpx(request).record, first.record)
  assert.deepEqual(snapshot(), before)
  assert.equal(api.acceptRealizedGpx({ ...request, selected: ['peakHrBpm'] }).ok, false)
  assert.deepEqual(snapshot(), before)
  const second = api.acceptRealizedGpx({ ...request, operationId: 'op-b' })
  assert.equal(second.ok, true)
  assert.notEqual(second.record.id, id)
  assert.equal(rows('workout_logs').length, 2)
  assert.equal(rows('workout_log_gpx_acceptances').length, 2)
  assert.ok(!JSON.stringify(snapshot()).includes('<trkpt'))
})

test('KAN-893 durable acceptance: correction replay, stale revision conflict, manual override and audit history', async () => {
  const api = await import(modulePath)
  const first = api.acceptRealizedGpx(request)
  assert.equal(first.ok, true)
  const id = first.record.id
  const revision = api.getRealizedGpxRevision(scope, id)
  assert.equal(typeof revision, 'string')
  const correction = { ...request, operationId: 'op-c', selected: ['peakHrBpm'], target: { kind: 'correct', workoutLogId: id, expectedRevision: revision }, capture: { ...capture, metrics: { ...capture.metrics, elevationGainM: known(15) }, athleteNotes: 'changed' } }
  const result = api.acceptRealizedGpx(correction)
  assert.equal(result.ok, true)
  assert.equal(result.record.id, id)
  assert.equal(rows('workout_logs').length, 1)
  assert.equal(rows('workout_log_corrections').length, 1)
  assert.equal(evidence(id).provenance.elevationGainM.operationId, 'op-a')
  assert.equal(evidence(id).provenance.peakHrBpm.operationId, 'op-c')
  const after = snapshot()
  assert.deepEqual(api.acceptRealizedGpx(correction).record, result.record)
  assert.deepEqual(snapshot(), after)
  assert.equal(api.acceptRealizedGpx({ ...correction, operationId: 'op-stale' }).ok, false)
  assert.deepEqual(snapshot(), after)
  const manual = correctManualRealizedTrainingRecord({ workoutLogId: id, athleteId: 'gpx-a', correctedByUserId: 'actor-a', reason: null, replacement: { ...correction.capture, metrics: { ...correction.capture.metrics, peakHrBpm: known(185) } } })
  assert.deepEqual(manual.metrics.peakHrBpm, known(185))
  assert.equal(evidence(id).provenance.peakHrBpm, undefined)
  assert.equal(evidence(id).provenance.elevationGainM.operationId, 'op-a')
  const audit = listRealizedTrainingCorrections(id)
  assert.equal(audit.length, 2)
  const beforeProvenance = audit[1].before.metricProvenance
  const afterProvenance = audit[1].after.metricProvenance
  assert.ok(beforeProvenance?.peakHrBpm)
  assert.equal(beforeProvenance.peakHrBpm.operationId, 'op-c')
  assert.ok(afterProvenance)
  assert.equal(afterProvenance.peakHrBpm, undefined)
  assert.equal(afterProvenance.elevationGainM?.operationId, 'op-a')
  assert.deepEqual(api.acceptRealizedGpx(correction).record, result.record)
  assert.equal(rows('workout_log_corrections').length, 2)
})

test('KAN-893 durable acceptance: scope mismatch and invalid effective capture write nothing', async () => {
  const api = await import(modulePath)
  const before = snapshot()
  assert.equal(api.acceptRealizedGpx({ ...request, scope: { ...scope, teamId: 'team-b' } }).ok, false)
  assert.equal(api.acceptRealizedGpx({ ...request, capture: { ...capture, athleteId: 'gpx-b' } }).ok, false)
  assert.equal(api.acceptRealizedGpx({ ...request, capture: { ...capture, metrics: { ...capture.metrics, avgHrBpm: known(190) } } }).ok, false)
  assert.deepEqual(snapshot(), before)
})

test('KAN-893 durable acceptance: failure recording receipt rolls back create and correction', async () => {
  const api = await import(modulePath)
  const first = api.acceptRealizedGpx(request)
  assert.equal(first.ok, true)
  const id = first.record.id
  const revision = api.getRealizedGpxRevision(scope, id)
  db.exec("CREATE TRIGGER reject_receipt BEFORE INSERT ON workout_log_gpx_acceptances BEGIN SELECT RAISE(ABORT, 'forced receipt failure'); END")
  const before = snapshot()
  assert.equal(api.acceptRealizedGpx({ ...request, operationId: 'op-fail-create' }).ok, false)
  assert.deepEqual(snapshot(), before)
  assert.equal(api.acceptRealizedGpx({ ...request, operationId: 'op-fail-correct', target: { kind: 'correct', workoutLogId: id, expectedRevision: revision } }).ok, false)
  assert.deepEqual(snapshot(), before)
})

test('KAN-893 derived distance precision survives acceptance, durable read, editing and unrelated correction; Coach provenance stays scoped', async () => {
  const api = await import(modulePath)
  const { getRealizedTrainingRecord, listRealizedMetricProvenance } = await import('@/lib/realized-training/realized-training-repository')
  const { analyzeRealizedGpx } = await import('@/lib/realized-training/gpx-activity-analysis')
  const analysis = analyzeRealizedGpx(xml)
  assert.equal(analysis.ok, true)
  const candidate = analysis.metrics.distanceKm
  assert.equal(candidate.state, 'available')
  assert.ok(Math.abs(candidate.value - 0.22238985328911748) < 1e-12)
  const accepted = api.acceptRealizedGpx({ ...request, selected: ['distanceKm'] })
  assert.equal(accepted.ok, true)
  const id = accepted.record.id
  assert.deepEqual(accepted.record.metrics.distanceKm, known(candidate.value))
  assert.deepEqual(db.prepare('SELECT distance_km FROM workout_logs WHERE id = ?').get(id), { distance_km: candidate.value })
  assert.deepEqual(getRealizedTrainingRecord(id)?.metrics.distanceKm, known(candidate.value))
  const edit = api.getRealizedGpxEditState(scope, id)
  assert.ok(edit)
  assert.deepEqual(edit.editableInput.metrics.distanceKm, known(candidate.value))
  const correction = api.acceptRealizedGpx({ ...request, operationId: 'precision-correction', selected: ['peakHrBpm'], capture: { ...edit.editableInput, athleteId: scope.athleteProfileId, athleteNotes: 'unrelated' }, target: { kind: 'correct', workoutLogId: id, expectedRevision: edit.revision } })
  assert.equal(correction.ok, true)
  assert.deepEqual(correction.record.metrics.distanceKm, known(candidate.value))
  assert.deepEqual(getRealizedTrainingRecord(id)?.metrics.distanceKm, known(candidate.value))
  const display = listRealizedMetricProvenance('gpx-a', 'team-a')
  assert.equal(display[id]?.distanceKm?.operationId, 'op-a')
  assert.equal(display[id]?.peakHrBpm?.operationId, 'precision-correction')
  assert.deepEqual(listRealizedMetricProvenance('gpx-a', 'team-b'), {})
  assert.deepEqual(listRealizedMetricProvenance('gpx-b', 'team-a'), {})
  assert.doesNotMatch(JSON.stringify(display), /fileDigest|requestDigest|<trkpt/)
  const before = snapshot()
  const stale = api.acceptRealizedGpx({ ...request, operationId: 'stale-editor', target: { kind: 'correct', workoutLogId: id, expectedRevision: edit.revision } })
  assert.deepEqual(stale, { ok: false, reason: 'revision_conflict' })
  assert.deepEqual(snapshot(), before)
})

test('KAN-893 A6 restores distinct active free records on the selected day, by ID, with exact metrics and provenance', async () => {
  const api = await import(modulePath)
  const { createManualRealizedTrainingRecord, listRealizedTrainingRecordsForAthleteInDateRange } = await import('@/lib/realized-training/realized-training-repository')
  const dayModule = '../../lib/realized-training/day-status-reconciliation'
  const day = await import(dayModule)
  const first = api.acceptRealizedGpx(request)
  assert.equal(first.ok, true)
  const manual = createManualRealizedTrainingRecord(capture)
  const other = createManualRealizedTrainingRecord({ ...capture, athleteId: 'gpx-b' })
  const deleted = createManualRealizedTrainingRecord(capture)
  db.prepare('UPDATE workout_logs SET is_deleted = 1 WHERE id = ?').run(deleted.id)
  const differentDay = createManualRealizedTrainingRecord({ ...capture, date: '2026-12-02' })
  const records = listRealizedTrainingRecordsForAthleteInDateRange('gpx-a', 'team-a', '2026-12-01', '2026-12-02')
  assert.deepEqual(new Set(day.listFreeRealizedTrainingOnDate(records, capture.date).map((record: { id: string }) => record.id)), new Set([first.record.id, manual.id]))
  assert.equal(day.hasUnplannedTrainingOnDate(records, capture.date), true)
  assert.equal(day.reconcileTrainingDayStatus({ date: capture.date, today: '2026-12-03', hasPlannedSession: false, matchedEvidenceOutcome: null }), 'rest')
  assert.equal(day.reconcileTrainingDayStatus({ date: capture.date, today: '2026-12-03', hasPlannedSession: true, matchedEvidenceOutcome: null }), 'missed')

  const edit = api.getFreeRealizedGpxEditState(scope, first.record.id)
  assert.ok(edit)
  assert.equal(edit.editableInput.sessionId, null)
  assert.equal(edit.editableInput.workoutId, null)
  assert.deepEqual(edit.editableInput.metrics.peakHrBpm, known(180))
  assert.deepEqual(edit.editableInput.metrics.elevationGainM, known(15))
  assert.equal(edit.metricProvenance.peakHrBpm.operationId, 'op-a')
  assert.match(edit.revision, /^[a-f0-9]{64}$/)

  const manualEdit = api.getFreeRealizedGpxEditState(scope, manual.id)
  assert.ok(manualEdit)
  assert.deepEqual(manualEdit.editableInput.metrics.peakHrBpm, { state: 'unknown' })
  assert.deepEqual(manualEdit.metricProvenance, {})
  assert.equal(api.getFreeRealizedGpxEditState(scope, other.id), null)
  assert.equal(api.getFreeRealizedGpxEditState(scope, deleted.id), null)
  assert.equal(api.getFreeRealizedGpxEditState({ ...scope, teamId: 'team-b' }, first.record.id), null)
  assert.notEqual(differentDay.id, manual.id)
})

test('KAN-893 A6 correction of a free row honors the revision opened by the editor, never inserts another log, and preserves independent records', async () => {
  const api = await import(modulePath)
  const { createManualRealizedTrainingRecord } = await import('@/lib/realized-training/realized-training-repository')
  const first = api.acceptRealizedGpx(request)
  assert.equal(first.ok, true)
  const id = first.record.id
  const sibling = createManualRealizedTrainingRecord(capture)
  const opened = api.getRealizedGpxEditState(scope, id)
  assert.ok(opened)
  const replacement = { ...opened.editableInput, metrics: { ...opened.editableInput.metrics, peakHrBpm: known(185) } }
  const correction = { workoutLogId: id, athleteId: scope.athleteProfileId, correctedByUserId: scope.userId, reason: null, replacement, expectedRevision: opened.revision }
  const beforeSibling = db.prepare('SELECT * FROM workout_logs WHERE id = ?').get(sibling.id)
  const updated = correctManualRealizedTrainingRecord(correction)
  assert.equal(updated.id, id)
  assert.deepEqual(updated.metrics.peakHrBpm, known(185))
  assert.equal(evidence(id).provenance.peakHrBpm, undefined)
  assert.equal(evidence(id).provenance.elevationGainM.operationId, 'op-a')
  assert.equal(rows('workout_logs').length, 2)
  const afterManual = snapshot()
  assert.throws(() => correctManualRealizedTrainingRecord(correction), /revision_conflict/)
  assert.deepEqual(snapshot(), afterManual)
  const staleGpx = api.acceptRealizedGpx({ ...request, operationId: 'free-stale', target: { kind: 'correct', workoutLogId: id, expectedRevision: opened.revision }, capture: { ...replacement, athleteId: scope.athleteProfileId } })
  assert.deepEqual(staleGpx, { ok: false, reason: 'revision_conflict' })
  assert.deepEqual(snapshot(), afterManual)
  const reopened = api.getRealizedGpxEditState(scope, id)
  assert.ok(reopened)
  const accepted = api.acceptRealizedGpx({ ...request, operationId: 'free-correct', selected: ['peakHrBpm'], target: { kind: 'correct', workoutLogId: id, expectedRevision: reopened.revision }, capture: { ...reopened.editableInput, athleteId: scope.athleteProfileId } })
  assert.equal(accepted.ok, true)
  assert.equal(accepted.record.id, id)
  assert.deepEqual(accepted.record.metrics.peakHrBpm, known(180))
  assert.equal(evidence(id).provenance.peakHrBpm.operationId, 'free-correct')
  assert.equal(rows('workout_logs').length, 2)
  assert.equal(listRealizedTrainingCorrections(id).length, 2)
  assert.deepEqual(db.prepare('SELECT * FROM workout_logs WHERE id = ?').get(sibling.id), beforeSibling)
  const additional = api.acceptRealizedGpx({ ...request, operationId: 'free-additional' })
  assert.equal(additional.ok, true)
  assert.notEqual(additional.record.id, id)
  assert.notEqual(additional.record.id, sibling.id)
  assert.equal(rows('workout_logs').length, 3)
  const afterAdditional = snapshot()
  assert.throws(() => correctManualRealizedTrainingRecord({ ...correction, athleteId: 'gpx-b' }), /realized_training_record_not_found/)
  assert.deepEqual(snapshot(), afterAdditional)
})

test('KAN-893 A6 Home wires independent free records and their authorized ID-based editor without replacing planned cards', () => {
  const hook = readFileSync('features/workouts/hooks/useHomeTab.ts', 'utf8')
  const home = readFileSync('features/workouts/HomeTab.tsx', 'utf8')
  const cards = readFileSync('features/workouts/components/WorkoutCard.tsx', 'utf8')
  const actions = readFileSync('app/actions/realized-training-actions.ts', 'utf8')
  assert.match(hook, /listFreeRealizedTrainingOnDate\(realizedTraining,/)
  assert.match(home, /currentFreeWorkouts\.map\(/)
  assert.match(home, /key=\{record\.id\}/)
  assert.match(home, /currentWorkouts\.map\(/)
  assert.match(cards, /getManualFreeRealizedStateAction\(/)
  assert.match(cards, /expectedRevision:/)
  assert.match(actions, /export async function getManualFreeRealizedStateAction\(/)
  assert.match(actions, /getFreeRealizedGpxEditState\(/)
})
