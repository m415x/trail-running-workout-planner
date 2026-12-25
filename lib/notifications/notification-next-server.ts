import { createHash } from 'node:crypto'
import { cookies } from 'next/headers'
import { sqliteConnection } from '@/db'
import { configuredIdentityBackend } from '@/lib/auth/identity-backend-selection'
import { createSupabaseServerClient } from '@/lib/auth/supabase-server'
import { createExternalIdentityLookup } from '@/lib/auth/external-identity-lookup'
import { readEptSessionAccessState } from '@/lib/auth/ept-session-access'
import { createActiveTeamNextServerContext } from '@/lib/authorization/active-team-next-server'
import { ACTIVE_TEAM_COOKIE_NAME } from '@/lib/authorization/active-team-selection'
import { createSqliteNotificationService } from './sqlite-notifications'
import type { NotificationScope } from './notification-contract'

/** Fail closed on unaccredited PG identity/runtime, before any auth query or write. */
export function createNextServerNotificationService() {
  if (configuredIdentityBackend() !== 'sqlite') return null
  return createSqliteNotificationService({
    connection: sqliteConnection,
    now: () => new Date(),
    async requireAccess() {
      const supabase = await createSupabaseServerClient()
      let sessionId: string | null = null
      const access = await readEptSessionAccessState({
        async getClaims() {
          const result = await supabase.auth.getClaims()
          const value = (result.data?.claims as { session_id?: unknown } | undefined)?.session_id
          sessionId = typeof value === 'string' && value.trim() ? value : null
          return result
        },
        getUser: () => supabase.auth.getUser(),
      }, createExternalIdentityLookup())
      if (access.status !== 'authenticated' || !sessionId) return { status: 'forbidden', reason: 'invalid' }
      // No raw session identifier, subject or credential is sent to the UI.
      // This non-authorizing precondition rejects commands from obsolete mounts.
      const sessionKey = createHash('sha256').update(JSON.stringify([access.provider, access.subject, sessionId])).digest('hex')
      return { ...access, sessionKey }
    },
    async resolveActiveTeam(userId) {
      const store = await cookies()
      const persistedTeamId = store.get(ACTIVE_TEAM_COOKIE_NAME)?.value?.trim() || null
      const team = await createActiveTeamNextServerContext().resolve(userId)
      return { ...team, persistedTeamId }
    },
  })
}

/** Read-only SSR bootstrap. Unlike a Server Action, not an exposed command. */
export async function resolveNotificationScopeForHome(scope: NotificationScope) {
  try {
    return await createNextServerNotificationService()?.resolveScope(scope) ?? null
  } catch { return null }
}
