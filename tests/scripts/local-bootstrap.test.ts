import assert from 'node:assert/strict'
import { readFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import test from 'node:test'
import Database from 'better-sqlite3'

const root = process.cwd()
const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { scripts: Record<string, string> }

test('local bootstrap exposes an explicit independent CLI without changing scenario seed entrypoints', () => {
  assert.equal(pkg.scripts['db:local:bootstrap'], 'tsx scripts/bootstrap-local.ts')
  assert.equal(pkg.scripts['db:seed:demo'], 'tsx db/seeds/demo.ts')
  assert.equal(pkg.scripts['db:seed:acceptance'], 'tsx scripts/seed-acceptance-disposable.ts')
  const source = readFileSync('scripts/bootstrap-local.ts', 'utf8')
  assert.match(source, /assertLocalBootstrapTarget/)
  assert.match(source, /backup\(/)
  assert.match(source, /assertCanonicalAcceptanceMigrationHistory/)
  assert.match(source, /verifySupabase/)
  assert.match(source, /provisionLocalIdentities/)
})

test('local bootstrap rejects production, CI, scenario overrides and the secondary worktree before mutation', async () => {
  const { assertLocalBootstrapTarget } = await import('../../scripts/local-bootstrap-target')
  const input = { projectRoot: root, cwd: root, primaryRoot: root, env: {} }
  assert.doesNotThrow(() => assertLocalBootstrapTarget(input))
  for (const env of [
    { NODE_ENV: 'production' },
    { CI: 'true' },
    { SQLITE_SCENARIO_MODE: '1' },
    { SQLITE_DATABASE_PATH: 'sqlite.db' },
    { EPT_IDENTITY_BACKEND: 'postgres' },
    { NODE_TEST_CONTEXT: 'child-v8' },
  ]) assert.throws(() => assertLocalBootstrapTarget({ ...input, env }))
  assert.throws(() => assertLocalBootstrapTarget({ ...input, primaryRoot: resolve(root, '..') }))
  assert.throws(() => assertLocalBootstrapTarget({ ...input, cwd: resolve(root, '..') }))
})

test('local bootstrap provisions two real-subject-shaped identities atomically and preserves conflicting state', async () => {
  const { provisionLocalIdentities } = await import('../../scripts/local-bootstrap-identities')
  const workspace = mkdtempSync(join(tmpdir(), 'trwp-local-bootstrap-test-'))
  const path = join(workspace, 'sqlite.db')
  try {
    const env = { ...process.env, SQLITE_SCENARIO_MODE: '1', SQLITE_DATABASE_PATH: path, TSX_TSCONFIG_PATH: resolve(root, 'tsconfig.json') }
    const result = spawnSync(process.execPath, [resolve(root, 'node_modules/tsx/dist/cli.mjs'), resolve(root, 'scripts/upgrade-sqlite.ts')], { cwd: workspace, env, encoding: 'utf8', timeout: 120000 })
    assert.equal(result.status, 0, result.stderr)
    const db = new Database(path, { fileMustExist: true })
    try {
      db.pragma('foreign_keys = ON')
      const now = '2026-12-09T12:00:00.000Z'
      db.prepare('INSERT INTO teams(id,name,created_at,updated_at) VALUES (?,?,?,?)').run('team_1', 'Development', now, now)
      db.prepare('INSERT INTO athlete_groups(id,team_id,category_code,level_code,created_at,updated_at) VALUES (?,?,?,?,?,?)').run('team_1_S2', 'team_1', 'S', '2', now, now)
      const coach = { preset: 'coach' as const, subject: '11111111-2222-4333-8444-555555555555', email: 'coach@example.invalid' }
      const athlete = { preset: 'athlete' as const, subject: '22222222-3333-4444-8555-666666666666', email: 'athlete@example.invalid' }
      const snapshot = () => JSON.stringify(['users','external_identity_links','team_memberships','athlete_profiles','authorization_grants'].map(table => db.prepare('SELECT * FROM ' + table + ' ORDER BY id').all()))
      const before = snapshot()
      assert.throws(() => provisionLocalIdentities(db, [coach, { ...athlete, subject: coach.subject }], now))
      assert.equal(snapshot(), before)
      db.exec("CREATE TRIGGER fail_athlete BEFORE INSERT ON athlete_profiles BEGIN SELECT RAISE(ABORT, 'induced failure'); END")
      assert.throws(() => provisionLocalIdentities(db, [coach, athlete], now))
      assert.equal(snapshot(), before)
      db.exec('DROP TRIGGER fail_athlete')
      provisionLocalIdentities(db, [coach, athlete], now)
      const after = snapshot()
      assert.equal((db.prepare('SELECT COUNT(*) AS n FROM external_identity_links').get() as { n: number }).n, 2)
      assert.equal((db.prepare('SELECT COUNT(*) AS n FROM athlete_profiles').get() as { n: number }).n, 1)
      assert.equal((db.prepare('SELECT COUNT(*) AS n FROM authorization_grants').get() as { n: number }).n, 0)
      assert.deepEqual(db.prepare('SELECT preset FROM team_memberships ORDER BY preset').all(), [{ preset: 'athlete' }, { preset: 'coach' }])
      provisionLocalIdentities(db, [coach, athlete], '2026-12-10T12:00:00.000Z')
      assert.equal(snapshot(), after)
      assert.throws(() => provisionLocalIdentities(db, [coach, { ...athlete, email: coach.email }], now))
      assert.equal(snapshot(), after)
      assert.deepEqual(db.pragma('foreign_key_check'), [])
    } finally { db.close() }
  } finally { rmSync(workspace, { recursive: true, force: true }) }
})
