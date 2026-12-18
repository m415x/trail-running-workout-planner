import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import type { ManualRealizedTrainingClientInput } from '@/types/training/realized-training-capture.types'

const modulePath = '../../lib/realized-training/gpx-self-boundary'
const xml = readFileSync('tests/fixtures/gpx/kan-893-segments.gpx', 'utf8')
const known = (value: number) => ({ state: 'known' as const, value })
const capture: ManualRealizedTrainingClientInput = {
  sessionId: null, workoutId: null, date: '2026-12-01', performedAt: '2026-12-01T08:00:00Z', status: 'completed',
  metrics: { distanceKm: known(5), durationMin: known(45), elevationGainM: known(50), avgHrBpm: known(150), peakHrBpm: { state: 'unknown' }, rpe: known(6) },
  feeling: null, athleteNotes: null,
}
const access = { status: 'authenticated', userId: 'actor-a' } as const
const subject = { status: 'resolved', userId: 'actor-a', teamId: 'team-a', athleteProfileId: 'athlete-a' } as const
const request = { capture, xml, selected: ['peakHrBpm'], operationId: 'op-a', target: { kind: 'create' } }
const now = '2026-12-18T12:00:00Z'
async function boundary(options: { economic?: string; denied?: boolean; wrongActor?: boolean; wrongSession?: boolean } = {}) {
  const api = await import(modulePath)
  const writes: unknown[] = []
  const reads: unknown[] = []
  const result = api.createGpxSelfBoundary({
    resolveSelf: async () => options.denied ? { status: 'denied' } : { ...subject, userId: options.wrongActor ? 'actor-b' : subject.userId },
    evaluateEconomicAccess: async () => ({ status: options.economic ?? 'allowed' }),
    resolveEffectiveSession: async () => ({ status: 'resolved', athleteProfileId: options.wrongSession ? 'athlete-b' : 'athlete-a', sessionId: 'session-a' }),
    persist: (input: unknown) => { writes.push(input); return { ok: true, record: { id: 'log-a' } } },
    readRevision: (scope: unknown, id: string) => { reads.push({ scope, id }); return id === 'log-a' ? 'revision-a' : null },
  })
  return { result, writes, reads }
}
test('KAN-893 SELF/H6 deny before analysis, revision or persistence', async () => {
  for (const options of [{ denied: true }, { wrongActor: true }, { economic: 'blocked' }, { economic: 'unavailable' }]) {
    const { result, writes, reads } = await boundary(options)
    assert.equal((await result.preview(access, xml, now)).success, false)
    assert.equal((await result.save(access, request, now)).success, false)
    assert.equal((await result.revision(access, 'log-a', now)).success, false)
    assert.deepEqual(writes, [])
    assert.deepEqual(reads, [])
  }
  const { result, writes } = await boundary()
  assert.equal((await result.save({ status: 'forbidden', reason: 'anonymous' }, request, now)).success, false)
  assert.deepEqual(writes, [])
})
test('KAN-893 SELF authorizes explicit preview without mutation and strips caller identity', async () => {
  const { result, writes } = await boundary()
  const preview = await result.preview(access, xml, now)
  assert.equal(preview.success, true)
  assert.equal(preview.data.metrics.peakHrBpm.value, 180)
  assert.deepEqual(writes, [])
  const saved = await result.save(access, { ...request, scope: { userId: 'forged', teamId: 'other' }, capture: { ...capture, athleteId: 'other' } }, now)
  assert.equal(saved.success, true)
  assert.equal(writes.length, 1)
  assert.deepEqual(Reflect.get(writes[0] as object, 'scope'), { userId: 'actor-a', teamId: 'team-a', athleteProfileId: 'athlete-a' })
  assert.equal(Reflect.get(writes[0] as object, 'capture').athleteId, 'athlete-a')
})
test('KAN-893 SELF linked session denial and scoped correction revision', async () => {
  const blocked = await boundary({ wrongSession: true })
  assert.equal((await blocked.result.save(access, { ...request, capture: { ...capture, sessionId: 'session-a' } }, now)).success, false)
  assert.deepEqual(blocked.writes, [])
  const { result, writes, reads } = await boundary()
  assert.equal((await result.save(access, { ...request, capture: { ...capture, workoutId: 'forged' } }, now)).success, false)
  assert.equal((await result.revision(access, 'foreign-log', now)).success, false)
  assert.equal((await result.revision(access, 'log-a', now)).data, 'revision-a')
  assert.equal(reads.length, 2)
  assert.equal((await result.save(access, { ...request, target: { kind: 'correct', workoutLogId: 'log-a', expectedRevision: 'revision-a' } }, now)).success, true)
  assert.equal(writes.length, 1)
})
