import { realpathSync, lstatSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

export function assertLocalBootstrapTarget(input: {
  projectRoot: string
  cwd: string
  primaryRoot: string
  env: Record<string, string | undefined>
}): string {
  const { env } = input
  if (env.NODE_ENV === 'production' || env.CI || env.VERCEL || env.NODE_TEST_CONTEXT
    || env.SQLITE_SCENARIO_MODE || env.SQLITE_DATABASE_PATH || env.SQLITE_SEED_DISPOSABLE_ACK
    || env.H4B_DISPOSABLE_ORCHESTRATION || (env.EPT_IDENTITY_BACKEND && env.EPT_IDENTITY_BACKEND !== 'sqlite')) {
    throw new Error('Local bootstrap: unsafe runtime environment')
  }
  const norm = (path: string) => process.platform === 'win32' ? path.toLowerCase() : path
  const root = realpathSync(input.projectRoot)
  if (norm(root) !== norm(realpathSync(input.cwd)) || norm(root) !== norm(realpathSync(input.primaryRoot))) {
    throw new Error('Local bootstrap: original repository root required')
  }
  const target = resolve(root, 'sqlite.db')
  if (existsSync(target)) {
    const stat = lstatSync(target)
    if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1 || norm(realpathSync(target)) !== norm(target)) {
      throw new Error('Local bootstrap: unsafe SQLite file')
    }
  }
  return target
}
