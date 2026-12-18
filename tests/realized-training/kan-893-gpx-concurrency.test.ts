import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import Database from 'better-sqlite3'

const require = createRequire(import.meta.url)
const worker = fileURLToPath(new URL('../fixtures/gpx/kan-893-concurrency-worker.ts', import.meta.url))

function launch(databasePath: string, request: object) {
  const child = spawn(process.execPath, [require.resolve('tsx/cli'), worker], {
    env: { ...process.env, SQLITE_SCENARIO_MODE: '1', SQLITE_DATABASE_PATH: databasePath, KAN893_TEST_REQUEST: JSON.stringify(request) },
    stdio: ['pipe', 'pipe', 'pipe'],
  })
  let output = ''
  let errors = ''
  child.stdout.on('data', chunk => { output += String(chunk) })
  child.stderr.on('data', chunk => { errors += String(chunk) })
  const done = new Promise<{ ok: boolean; reason?: string; record?: { id: string } }>((resolve, reject) => {
    child.once('error', reject)
    child.once('close', code => {
      if (code !== 0) { reject(new Error('worker exit ' + code + ': ' + errors)); return }
      try { resolve(JSON.parse(output.trim().split('\n').at(-1)!)) } catch (e) { reject(e) }
    })
  })
  // Avoid unhandled rejection while the parent is waiting for the rendezvous.
  void done.catch(() => {})
  return { child, done, output: () => output, errors: () => errors }
}

async function awaitMarker(workers: ReturnType<typeof launch>[], marker: string) {
  const deadline = Date.now() + 10000
  while (!workers.every(w => w.output().includes(marker + '\n'))) {
    if (workers.some(w => w.child.exitCode !== null) || Date.now() > deadline) {
      throw new Error('Missing worker marker ' + marker + ': ' + workers.map(w => w.errors()).join('; '))
    }
    await new Promise(resolve => setTimeout(resolve, 10))
  }
}

test('KAN-893 independent SQLite processes serialize concurrent identical and conflicting requests', { timeout: 90000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'kan893-race-'))
  const path = join(dir, 'isolated.db')
  const setup = new Database(path)
  const children: ChildProcess[] = []
  try {
    setup.exec(
      'CREATE TABLE teams (id TEXT PRIMARY KEY); CREATE TABLE users (id TEXT PRIMARY KEY);' +
      'CREATE TABLE athlete_profiles (id TEXT PRIMARY KEY, team_id TEXT NOT NULL, is_deleted INTEGER NOT NULL DEFAULT 0);' +
      'CREATE TABLE workout_logs (id TEXT PRIMARY KEY, is_deleted INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, athlete_id TEXT NOT NULL, session_id TEXT, workout_id TEXT, date TEXT NOT NULL, status TEXT NOT NULL, distance_km REAL NOT NULL DEFAULT 0, duration_min REAL NOT NULL DEFAULT 0, elevation_gain INTEGER NOT NULL DEFAULT 0, avg_hr INTEGER, peak_hr INTEGER, feeling TEXT, rpe INTEGER, athlete_notes TEXT, performed_at TEXT, logged_at TEXT NOT NULL);' +
      'CREATE TABLE workout_log_evidence (id TEXT PRIMARY KEY, is_deleted INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, workout_log_id TEXT NOT NULL UNIQUE, source TEXT NOT NULL, source_activity_id TEXT, known_metric_fields TEXT NOT NULL);' +
      'CREATE TABLE workout_log_corrections (id TEXT PRIMARY KEY, is_deleted INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, workout_log_id TEXT NOT NULL, corrected_by_user_id TEXT NOT NULL, corrected_at TEXT NOT NULL, reason TEXT, before_snapshot TEXT NOT NULL, after_snapshot TEXT NOT NULL);' +
      "INSERT INTO teams VALUES ('team-a'); INSERT INTO users VALUES ('actor-a'); INSERT INTO athlete_profiles VALUES ('gpx-a','team-a',0);"
    )
    setup.exec(readFileSync('drizzle/sqlite/0031_regular_lake.sql', 'utf8').replaceAll('--> statement-breakpoint', ''))
    const known = (value: number) => ({ state: 'known', value })
    const request = {
      scope: { userId: 'actor-a', teamId: 'team-a', athleteProfileId: 'gpx-a' },
      operationId: 'race-a', xml: readFileSync('tests/fixtures/gpx/kan-893-segments.gpx', 'utf8'),
      selected: ['peakHrBpm'], target: { kind: 'create' },
      capture: { athleteId: 'gpx-a', sessionId: null, workoutId: null, date: '2026-12-01',
        performedAt: '2026-12-01T08:00:00Z', status: 'completed',
        metrics: { distanceKm: known(5), durationMin: known(45), elevationGainM: known(50), avgHrBpm: known(150), peakHrBpm: { state: 'unknown' }, rpe: known(6) },
        feeling: null, athleteNotes: 'manual' },
    }
    async function race(a: object, b: object) {
      const workers = [launch(path, a), launch(path, b)]
      children.push(...workers.map(w => w.child))
      await awaitMarker(workers, 'ready')
      setup.exec('BEGIN IMMEDIATE')
      try {
        workers.forEach(w => w.child.stdin!.write('go'))
        await awaitMarker(workers, 'attempt')
        await new Promise(resolve => setTimeout(resolve, 100))
        assert.ok(workers.every(w => w.output().trim().endsWith('attempt')), 'both attempts must remain pending under the held write lock')
      } finally { setup.exec('COMMIT') }
      workers.forEach(w => w.child.stdin!.end())
      return Promise.all(workers.map(w => w.done))
    }
    const same = await race(request, request)
    assert.ok(same.every(r => r.ok), JSON.stringify(same))
    assert.equal(same[0].record?.id, same[1].record?.id)
    const different = await race({ ...request, operationId: 'race-b' }, { ...request, operationId: 'race-b', selected: ['elevationGainM'] })
    assert.equal(different.filter(r => r.ok).length, 1, JSON.stringify(different))
    assert.equal(different.find(r => !r.ok)?.reason, 'operation_conflict')
    for (const table of ['workout_logs', 'workout_log_evidence', 'workout_log_gpx_acceptances']) {
      assert.deepEqual(setup.prepare('SELECT count(*) AS n FROM ' + table).get(), { n: 2 })
    }
    assert.deepEqual(setup.prepare('SELECT count(*) AS n FROM workout_log_corrections').get(), { n: 0 })
    const id = same[0].record?.id
    assert.ok(id)
    function readRevision() {
      const result = spawnSync(process.execPath, [require.resolve('tsx/cli'), worker], {
        encoding: 'utf8',
        env: { ...process.env, SQLITE_SCENARIO_MODE: '1', SQLITE_DATABASE_PATH: path, KAN893_TEST_READ_REVISION: '1', KAN893_TEST_REQUEST: JSON.stringify({ ...request, target: { kind: 'correct', workoutLogId: id } }) },
      })
      assert.equal(result.status, 0, result.stderr)
      const revision = JSON.parse(result.stdout).revision
      assert.equal(typeof revision, 'string')
      return revision as string
    }
    const openedRevision = readRevision()
    const correction = { ...request, operationId: 'race-c', target: { kind: 'correct', workoutLogId: id, expectedRevision: openedRevision } }
    const correctionReplay = await race(correction, correction)
    assert.ok(correctionReplay.every(r => r.ok), JSON.stringify(correctionReplay))
    assert.equal(correctionReplay[0].record?.id, id)
    assert.equal(correctionReplay[1].record?.id, id)
    assert.deepEqual(setup.prepare('SELECT count(*) AS n FROM workout_log_corrections').get(), { n: 1 })
    const revision = readRevision()
    assert.notEqual(revision, openedRevision)
    const differentCorrection = { ...correction, target: { ...correction.target, expectedRevision: revision } }
    const competing = await race({ ...differentCorrection, operationId: 'race-d', capture: { ...request.capture, athleteNotes: 'editor D' } }, { ...differentCorrection, operationId: 'race-e', capture: { ...request.capture, athleteNotes: 'editor E' } })
    assert.equal(competing.filter(r => r.ok).length, 1, JSON.stringify(competing))
    assert.equal(competing.find(r => !r.ok)?.reason, 'revision_conflict')
    assert.deepEqual(setup.prepare('SELECT count(*) AS n FROM workout_logs').get(), { n: 2 })
    assert.deepEqual(setup.prepare('SELECT count(*) AS n FROM workout_log_evidence').get(), { n: 2 })
    assert.deepEqual(setup.prepare('SELECT count(*) AS n FROM workout_log_corrections').get(), { n: 2 })
    assert.deepEqual(setup.prepare('SELECT count(*) AS n FROM workout_log_gpx_acceptances').get(), { n: 4 })
    const durable = () => ['workout_logs','workout_log_evidence','workout_log_corrections','workout_log_gpx_acceptances'].map(table => setup.prepare('SELECT * FROM ' + table + ' ORDER BY id').all())
    const before = durable()
    const stale = await race({ ...correction, operationId: 'stale-one' }, { ...correction, operationId: 'stale-two' })
    assert.ok(stale.every(r => !r.ok && r.reason === 'revision_conflict'))
    assert.deepEqual(durable(), before)
  } finally {
    for (const child of children) if (child.exitCode === null) child.kill()
    setup.close()
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
  }
})
