import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

// Dynamic import keeps this executable against the I1 baseline without a TypeScript
// missing-module error. RED must be a runtime failure, not a broken test build.
const modulePath = '../../lib/realized-training/gpx-activity-analysis'
async function analyze(xml: string) {
  const gpxModule = await import(modulePath)
  return gpxModule.analyzeRealizedGpx(xml)
}
const fixture = readFileSync('tests/fixtures/gpx/kan-893-segments.gpx', 'utf8')
const route = readFileSync('public/tracks/tierra-de-gigantes-2026-10k.gpx', 'utf8')
const activity = readFileSync('public/tracks/matagusanos-12k.gpx', 'utf8')

test('KAN-893 analysis: independent segments, duplicates, D+ and time-weighted HR', async () => {
  const result = await analyze(fixture)
  assert.equal(result.ok, true)
  assert.equal(result.metrics.distanceKm.state, 'available')
  assert.ok(Math.abs(result.metrics.distanceKm.value - 0.22238985) < 0.001)
  assert.equal(result.metrics.elevationGainM.value, 15)
  assert.equal(result.metrics.durationMin.value, 4)
  assert.equal(result.metrics.avgHrBpm.value, 145)
  assert.equal(result.metrics.peakHrBpm.value, 180)
  assert.equal(result.metrics.peakHrBpm.coverage, 'complete')
})
test('KAN-893 analysis: absent vs invalid coordinates, elevation, time and HR', async () => {
  const missing = await analyze(fixture.replace('<ele>20</ele>', '').replace('<h:hr>140</h:hr>', ''))
  assert.equal(missing.ok, true)
  assert.equal(missing.metrics.elevationGainM.state, 'insufficient')
  assert.equal(missing.metrics.avgHrBpm.state, 'insufficient')
  assert.equal(missing.metrics.peakHrBpm.coverage, 'partial')
  assert.equal(missing.metrics.peakHrBpm.value, 180)
  const invalid = await analyze(fixture.replace('lat="0" lon="0.001"', 'lat="91" lon="0.001"').replace('<ele>20</ele>', '<ele>NaN</ele>').replace('<h:hr>140</h:hr>', '<h:hr>251</h:hr>'))
  assert.equal(invalid.ok, true)
  assert.equal(invalid.metrics.distanceKm.state, 'invalid')
  assert.equal(invalid.metrics.elevationGainM.state, 'invalid')
  assert.equal(invalid.metrics.avgHrBpm.state, 'invalid')
  assert.equal(invalid.metrics.peakHrBpm.state, 'invalid')
  const backward = await analyze(fixture.replace('08:01:00Z', '07:59:00Z'))
  assert.equal(backward.metrics.durationMin.state, 'invalid')
  assert.equal(backward.metrics.avgHrBpm.state, 'invalid')
})
test('KAN-893 analysis: malformed, unsafe or ambiguous GPX rejected', async () => {
  for (const xml of ['<gpx>', '<!DOCTYPE gpx [<!ENTITY x SYSTEM "file:///private">]>' + fixture, fixture.replace('</gpx>', '<trk><trkseg/></trk></gpx>'), 'x'.repeat(10 * 1024 * 1024 + 1)]) {
    assert.equal((await analyze(xml)).ok, false)
  }
})
test('KAN-893 analysis: real geometry-only and activity fixtures are distinguished', async () => {
  const geometry = await analyze(route)
  assert.equal(geometry.ok, true)
  assert.equal(geometry.metrics.distanceKm.state, 'available')
  assert.equal(geometry.metrics.elevationGainM.state, 'available')
  for (const key of ['durationMin', 'avgHrBpm', 'peakHrBpm']) assert.equal(geometry.metrics[key].state, 'missing')
  const recorded = await analyze(activity)
  assert.equal(recorded.ok, true)
  assert.equal(recorded.metrics.distanceKm.state, 'available')
  assert.equal(recorded.metrics.elevationGainM.state, 'available')
})
