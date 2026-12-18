import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import type { ManualRealizedTrainingCaptureInput } from '@/types/training/realized-training-capture.types'

const modulePath = '../../lib/realized-training/gpx-metric-acceptance'
const xml = readFileSync('tests/fixtures/gpx/kan-893-segments.gpx', 'utf8')
const known = (value: number) => ({ state: 'known' as const, value })
const unknown = { state: 'unknown' } as const
const input: ManualRealizedTrainingCaptureInput = {
  athleteId: 'athlete-a', sessionId: null, workoutId: null,
  date: '2026-12-01', performedAt: '2026-12-01T08:00:00Z', status: 'completed',
  metrics: { distanceKm: known(5), elevationGainM: known(50), durationMin: known(45), avgHrBpm: known(150), peakHrBpm: unknown, rpe: known(6) },
  feeling: null, athleteNotes: 'manual notes',
}
async function accept(selected: string[], capture = input, sourceXml = xml) {
  const gpxModule = await import(modulePath)
  return gpxModule.prepareGpxMetricAcceptance({ capture, xml: sourceXml, selected, operationId: 'operation-a' })
}

test('KAN-893 acceptance: no selection preserves all manual fields and creates no derived provenance', async () => {
  const result = await accept([])
  assert.equal(result.ok, true)
  assert.deepEqual(result.capture, input)
  assert.deepEqual(result.provenance, {})
})
test('KAN-893 acceptance: authoritative derivation replaces only explicitly selected metrics', async () => {
  const result = await accept(['elevationGainM', 'peakHrBpm'])
  assert.equal(result.ok, true)
  assert.deepEqual(result.capture, { ...input, metrics: { ...input.metrics, elevationGainM: known(15), peakHrBpm: known(180) } })
  assert.deepEqual(Object.keys(result.provenance).sort(), ['elevationGainM', 'peakHrBpm'])
  for (const key of ['elevationGainM', 'peakHrBpm']) {
    assert.equal(result.provenance[key].source, 'gpx_derived')
    assert.equal(result.provenance[key].algorithmVersion, 'gpx_activity_v1')
    assert.equal(result.provenance[key].operationId, 'operation-a')
    assert.equal(result.provenance[key].coverage, 'complete')
  }
  assert.match(result.fileDigest, /^[a-f0-9]{64}$/)
  assert.equal(JSON.stringify(result).includes('<trkpt'), false)
})
test('KAN-893 acceptance: missing or invalid candidates, unsupported and duplicate selections denied', async () => {
  const missing = xml.replaceAll(/<h:hr>\d+<\/h:hr>/g, '')
  assert.equal((await accept(['peakHrBpm'], input, missing)).ok, false)
  assert.equal((await accept(['rpe'])).ok, false)
  assert.equal((await accept(['peakHrBpm', 'peakHrBpm'])).ok, false)
  assert.equal((await accept(['peakHrBpm'], input, '<gpx>')).ok, false)
})
test('KAN-893 acceptance: effective I1 coherence and partial peak provenance', async () => {
  assert.equal((await accept(['peakHrBpm'], { ...input, metrics: { ...input.metrics, avgHrBpm: known(190) } })).ok, false)
  const partial = await accept(['peakHrBpm'], input, xml.replace('<h:hr>140</h:hr>', ''))
  assert.equal(partial.ok, true)
  assert.equal(partial.provenance.peakHrBpm.coverage, 'partial')
  assert.deepEqual(partial.capture.metrics.peakHrBpm, known(180))
})
