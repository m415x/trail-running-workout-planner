import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
const read = (path: string) => readFileSync(path, 'utf8')
const modulePath = '../../lib/realized-training/gpx-upload-transport'

test('KAN-893 upload transport enforces byte limits even without content-length, rejects foreign origin', async () => {
  const { readBoundedGpxBody, isSameOriginGpxRequest } = await import(modulePath)
  const request = (body: string, origin = 'https://app.example') => new Request('https://app.example/api/realized-training/gpx', { method: 'POST', headers: { origin }, body })
  assert.equal(isSameOriginGpxRequest(request('x')), true)
  assert.equal(isSameOriginGpxRequest(request('x', 'https://foreign.example')), false)
  assert.equal(await readBoundedGpxBody(request('abc'), 3), 'abc')
  await assert.rejects(() => readBoundedGpxBody(request('éé'), 3))
  await assert.rejects(() => readBoundedGpxBody(new Request('https://app.example/api/realized-training/gpx', { method: 'POST', headers: { 'content-length': '999' }, body: 'x' }), 3))
})
test('KAN-893 explicit GPX selection is initially empty and never selects unavailable candidates', async () => {
  const { toggleGpxSelection } = await import('../../lib/realized-training/' + 'gpx-dialog-selection')
  const available = { state: 'available', value: 180, coverage: 'complete' }
  assert.deepEqual(toggleGpxSelection([], 'peakHrBpm', { state: 'missing' }, true), [])
  assert.deepEqual(toggleGpxSelection([], 'peakHrBpm', available, true), ['peakHrBpm'])
  assert.deepEqual(toggleGpxSelection(['peakHrBpm'], 'peakHrBpm', available, false), [])
})
test('KAN-893 dedicated upload route and existing dialogs connect to the authorized boundary', () => {
  const route = read('app/api/realized-training/gpx/route.ts')
  assert.match(route, /createGpxSelfBoundary/)
  assert.match(route, /readBoundedGpxBody/)
  assert.match(route, /requireAuthenticatedEptAction/)
  assert.match(route, /isSameOriginGpxRequest/)
  const dialog = read('features/workouts/components/LogWorkoutDialog.tsx')
  assert.match(dialog, /type=['"]file['"]/)
  assert.match(dialog, /Gpx|GPX/)
  const hook = read('features/workouts/hooks/useLogWorkoutDialog.ts')
  assert.match(hook, /toggleGpxSelection/)
  assert.match(hook, /previewRealizedGpx/)
  assert.match(hook, /onSave\(payload/)
  assert.match(read('features/workouts/hooks/useWorkoutCard.ts'), /saveRealizedGpx/)
  assert.match(read('features/workouts/components/WorkoutCard.tsx'), /saveRealizedGpx/)
})
