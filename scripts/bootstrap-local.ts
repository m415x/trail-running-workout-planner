import { spawnSync, execFileSync } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, lstatSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, resolve, join } from 'node:path'
import Database from 'better-sqlite3'
import { config } from 'dotenv'
import { assertLocalBootstrapTarget } from './local-bootstrap-target'
import { assertCanonicalAcceptanceMigrationHistory } from './acceptance-dev-migrations'
import { verifySupabase } from './local-bootstrap-auth'
import { provisionLocalIdentities } from './local-bootstrap-identities'

const projectRoot = resolve(import.meta.dirname, '..')
const git = (...args: string[]) => execFileSync('git', args, { cwd: projectRoot, encoding: 'utf8' }).trim()
const hash = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex')
const sidecars = (path: string) => ['-wal', '-shm', '-journal'].some((suffix) => existsSync(path + suffix))

function inspect(db: Database.Database, allowCanonicalPrefix = false): boolean {
  if (db.pragma('integrity_check', { simple: true }) !== 'ok' || (db.pragma('foreign_key_check') as unknown[]).length) {
    throw new Error('Local bootstrap: SQLite integrity failure')
  }
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all() as {
    name: string
  }[]
  const domain = tables.filter((t) => t.name !== '__drizzle_migrations')
  if (tables.some((t) => t.name === '__drizzle_migrations')) {
    const appliedRows = db.prepare('SELECT hash, created_at FROM __drizzle_migrations ORDER BY created_at').all() as {
      hash: string
      created_at: number
    }[]
    if (!appliedRows.length && domain.length) throw new Error('Local bootstrap: missing migration history')
    assertCanonicalAcceptanceMigrationHistory({ projectRoot, appliedRows, allowCanonicalPrefix })
  } else if (domain.length || !allowCanonicalPrefix) {
    throw new Error('Local bootstrap: unversioned SQLite; manual reconciliation required')
  }
  return domain.every((t) => !db.prepare('SELECT 1 FROM "' + t.name.replaceAll('"', '""') + '" LIMIT 1').get())
}

async function main() {
  if (process.argv.slice(2).join(' ') !== '--apply')
    throw new Error('Usage: pn db:local:bootstrap --apply (Next.js stopped)')
  const gitDir = git('rev-parse', '--path-format=absolute', '--git-dir')
  const commonDir = git('rev-parse', '--path-format=absolute', '--git-common-dir')
  const primaryRoot = dirname(commonDir)
  if (resolve(gitDir) !== resolve(commonDir)) throw new Error('Local bootstrap: secondary worktree forbidden')
  const target = assertLocalBootstrapTarget({ projectRoot, cwd: process.cwd(), primaryRoot, env: process.env })
  config({ path: resolve(projectRoot, '.env.local'), quiet: true })
  assertLocalBootstrapTarget({ projectRoot, cwd: process.cwd(), primaryRoot, env: process.env })
  if (sidecars(target)) throw new Error('Local bootstrap: stop all SQLite users and close WAL/journal before bootstrap')
  const identities = await verifySupabase(process.env)
  console.log('Local bootstrap: both Supabase identities verified')
  const originalExists = existsSync(target)
  const originalHash = originalExists ? hash(target) : null
  const workspace = mkdtempSync(join(tmpdir(), 'trail-running-sqlite-base-seed-local-'))
  const staged = join(workspace, 'sqlite.db')
  const backupDir = resolve(projectRoot, '.local-bootstrap')
  const lock = resolve(backupDir, 'running')
  let locked = false
  let candidate: string | undefined
  try {
    mkdirSync(backupDir, { recursive: true })
    if (!lstatSync(backupDir).isDirectory() || lstatSync(backupDir).isSymbolicLink())
      throw new Error('Local bootstrap: unsafe backup directory')
    mkdirSync(lock)
    locked = true
    let empty = true
    if (originalExists) {
      const source = new Database(target, { readonly: true, fileMustExist: true })
      try {
        empty = inspect(source, true)
        const backup = join(backupDir, 'sqlite-' + randomUUID() + '.db')
        await source.backup(backup)
        await source.backup(staged)
        console.log('Local bootstrap: consistent backup retained in .local-bootstrap')
      } finally {
        source.close()
      }
    }
    const env = {
      ...process.env,
      SQLITE_SCENARIO_MODE: '1',
      SQLITE_DATABASE_PATH: staged,
      SQLITE_SEED_DISPOSABLE_ACK: '1',
      TSX_TSCONFIG_PATH: resolve(projectRoot, 'tsconfig.json'),
    }

    // Child seed/migration processes do not need authentication credentials.
    const childEnv: NodeJS.ProcessEnv = {
      NODE_ENV: 'development',
      PATH: process.env.PATH,
      Path: process.env.Path,
      SystemRoot: process.env.SystemRoot,
      SYSTEMROOT: process.env.SYSTEMROOT,
      TEMP: process.env.TEMP,
      TMP: process.env.TMP,
      HOME: process.env.HOME,
      USERPROFILE: process.env.USERPROFILE,
      LOCALAPPDATA: process.env.LOCALAPPDATA,
      APPDATA: process.env.APPDATA,
      COMSPEC: process.env.COMSPEC,
      SQLITE_SCENARIO_MODE: '1',
      SQLITE_DATABASE_PATH: staged,
      SQLITE_SEED_DISPOSABLE_ACK: '1',
      TSX_TSCONFIG_PATH: resolve(projectRoot, 'tsconfig.json'),
    }

    const run = (script: string) => {
      const result = spawnSync(
        process.execPath,
        [resolve(projectRoot, 'node_modules/tsx/dist/cli.mjs'), resolve(projectRoot, script)],
        { cwd: workspace, env: childEnv, encoding: 'utf8', timeout: 180000 },
      )
      if (result.status !== 0 || result.error) throw new Error('Local bootstrap: official phase failed: ' + script)
    }
    run('scripts/upgrade-sqlite.ts')
    if (empty) {
      run('db/seeds/demo.ts')
      console.log('Local bootstrap: official demo dataset prepared')
    }
    run('scripts/verify-sqlite.ts')
    const db = new Database(staged, { fileMustExist: true })
    try {
      db.pragma('foreign_keys = ON')
      inspect(db)
      provisionLocalIdentities(db, identities)
      inspect(db)
      candidate = join(backupDir, 'publish-' + randomUUID() + '.db')
      await db.backup(candidate)
    } finally {
      db.close()
    }
    // Offline operator contract: never replace a changed database or one with active sidecars.
    assertLocalBootstrapTarget({ projectRoot, cwd: process.cwd(), primaryRoot, env: process.env })
    if (
      sidecars(target) ||
      existsSync(target) !== originalExists ||
      (originalExists && hash(target) !== originalHash)
    ) {
      throw new Error('Local bootstrap: original database changed; publication refused')
    }
    // Same-volume atomic rename; a Windows sharing violation fails without removing the original.
    renameSync(candidate, target)
    candidate = undefined
    console.log('Local bootstrap: PASS; root sqlite.db published. Start pn dev and verify both logins.')
  } finally {
    if (candidate) rmSync(candidate, { force: true })
    rmSync(workspace, { recursive: true, force: true })
    if (locked) rmSync(lock, { recursive: true })
  }
}

void main().catch((error: unknown) => {
  const message =
    error instanceof Error && (error.message.startsWith('Local bootstrap:') || error.message.startsWith('Usage:'))
      ? error.message
      : 'Local bootstrap: failed; original database not intentionally replaced'
  console.error(message)
  process.exitCode = 1
})
