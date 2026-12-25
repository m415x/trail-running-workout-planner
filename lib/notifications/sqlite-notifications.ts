import { randomUUID } from 'node:crypto'
import type Database from 'better-sqlite3'
import { and, desc, eq, gt, isNotNull, isNull, lt, or } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { athleteProfiles, externalIdentityLinks, notificationEpisodes, teamMemberships, teams, users } from '@/db/schema'
import { authorizeEffectiveCapability } from '@/lib/authorization/effective-authorization'
import { resolveActiveTeamContext } from '@/lib/authorization/active-team-context'
import type { RequireAuthenticatedActionResult } from '@/lib/auth/require-authenticated-action'
import { getCurrentISODateInTimeZone } from '@/lib/date-time/current-calendar-date'
import { APPLICATION_REGIONAL_FALLBACKS } from '@/lib/regionalization/application-regional-context'
import { projectEconomicNotification } from './economic-notification-producer'
import { readSerializedEconomicAccount } from './sqlite-economic-snapshot'
import { NOTIFICATION_HISTORY_PAGE_SIZE, unavailableNotifications, type EconomicCondition, type MarkNotificationReadResult, type NotificationCenterState, type NotificationEpisode, type NotificationHistoryCursor, type NotificationHistoryResult, type NotificationReadResult, type NotificationResolutionReason, type NotificationScope, type ResolvedNotificationEpisode } from './notification-contract'

type VerifiedAccess = Extract<RequireAuthenticatedActionResult, { status: 'authenticated' }> & {
  provider?: string
  subject?: string
  sessionKey?: string
}
type Access = VerifiedAccess | Extract<RequireAuthenticatedActionResult, { status: 'forbidden' }>
type TeamEvidence = { status: string; teamId?: string; persistedTeamId?: string | null }
type Deps = {
  connection: Database.Database
  requireAccess(): Promise<Access>
  resolveActiveTeam(userId: string): Promise<TeamEvidence>
  now(): Date
}
type Capability = 'notifications.self.read' | 'notifications.self.manage'
type Row = typeof notificationEpisodes.$inferSelect

function safeEpisode(row: Row): NotificationEpisode {
  const condition = row.conditionCode as EconomicCondition
  if (!['prior_overdue_debt', 'current_pending', 'current_overdue'].includes(condition)
    || row.destinationKey !== 'membership_account' || row.type !== 'membership_economic' || row.sourceKey !== 'membership') throw new Error('Invalid notification episode')
  return {
    id: row.id, conditionCode: condition, periodKey: row.periodKey, destinationKey: 'membership_account',
    observedOn: row.observedOn, createdAt: row.createdAt, readAt: row.readAt, resolvedAt: row.resolvedAt,
  }
}

function safeResolvedEpisode(row: Row): ResolvedNotificationEpisode {
  const episode = safeEpisode(row)
  const reason = row.resolutionReason as NotificationResolutionReason
  if (!episode.resolvedAt || !['condition_changed', 'condition_cleared', 'period_ended'].includes(reason)) {
    throw new Error('Invalid resolved notification episode')
  }
  return { ...episode, resolvedAt: episode.resolvedAt, resolutionReason: reason }
}

function validCursor(cursor: NotificationHistoryCursor): boolean {
  return !!cursor && typeof cursor.id === 'string' && cursor.id.length > 0 && cursor.id.length <= 256
    && typeof cursor.resolvedAt === 'string' && cursor.resolvedAt.length === 24
    && Number.isFinite(Date.parse(cursor.resolvedAt)) && new Date(cursor.resolvedAt).toISOString() === cursor.resolvedAt
}

function unread(active: NotificationEpisode | null) { return active && !active.readAt ? 1 : 0 }

export function createSqliteNotificationService(deps: Deps) {
  const { connection } = deps
  const db = drizzle(connection)

  async function requestAuthority(scope: NotificationScope, bootstrap = false) {
    if (!scope || typeof scope.userId !== 'string' || typeof scope.teamId !== 'string' || typeof scope.athleteProfileId !== 'string'
      || !scope.userId || !scope.teamId || !scope.athleteProfileId) return null
    const access = await deps.requireAccess()
    if (access.status !== 'authenticated' || access.userId !== scope.userId
      || (!bootstrap && access.sessionKey !== scope.sessionKey)) return null
    const team = await deps.resolveActiveTeam(access.userId)
    if (team.status !== 'resolved' || team.teamId !== scope.teamId) return null
    return { access, team }
  }

  function authorized(scope: NotificationScope, authority: NonNullable<Awaited<ReturnType<typeof requestAuthority>>>, at: string, capability: Capability): boolean {
    const { access, team } = authority
    if (!connection.inTransaction) throw new Error('Authority must be checked in the operation transaction')
    const user = db.select({ id: users.id }).from(users)
      .where(and(eq(users.id, access.userId), eq(users.isDeleted, false))).get()
    const activeTeam = db.select({ id: teams.id }).from(teams)
      .where(and(eq(teams.id, scope.teamId), eq(teams.isDeleted, false))).get()
    if (!user || !activeTeam) return false

    // Recheck the same verified H2 link under the transaction. Only the
    // production boundary supplies provider/subject; injected tests use H2 results.
    if (access.provider || access.subject || access.sessionKey) {
      if (!access.provider || !access.subject || !access.sessionKey) return false
      const links = db.select({ userId: externalIdentityLinks.userId }).from(externalIdentityLinks)
        .where(and(eq(externalIdentityLinks.provider, access.provider), eq(externalIdentityLinks.subject, access.subject), eq(externalIdentityLinks.isDeleted, false))).all()
      if (links.length !== 1 || links[0]?.userId !== access.userId) return false
    }
    const memberships = db.select().from(teamMemberships).where(eq(teamMemberships.userId, access.userId)).all()
    // The real server supplies the cookie snapshot, even when no Team was
    // selected. Re-run H4A against in-transaction membership facts.
    if (team.persistedTeamId !== undefined) {
      const resolved = resolveActiveTeamContext({ persistedTeamId: team.persistedTeamId, memberships, onDate: at })
      if (resolved.status !== 'resolved' || resolved.teamId !== scope.teamId) return false
    }
    const profiles = db.select().from(athleteProfiles)
      .where(and(eq(athleteProfiles.userId, access.userId), eq(athleteProfiles.teamId, scope.teamId), eq(athleteProfiles.isDeleted, false))).all()
    if (profiles.length !== 1 || profiles[0]?.id !== scope.athleteProfileId || !profiles[0].isActive) return false
    return authorizeEffectiveCapability({
      authenticatedUserId: access.userId, teamId: scope.teamId, capability,
      resource: { teamId: scope.teamId, athleteProfileId: scope.athleteProfileId },
      at, memberships: memberships.filter(membership => !membership.isDeleted),
      athleteProfiles: profiles, grants: [], requiredScope: 'self',
    }).allowed
  }

  const inScope = (scope: NotificationScope) => and(
    eq(notificationEpisodes.recipientUserId, scope.userId),
    eq(notificationEpisodes.teamId, scope.teamId),
    eq(notificationEpisodes.athleteProfileId, scope.athleteProfileId),
    eq(notificationEpisodes.sourceKey, 'membership'),
  )
  const activeScope = (scope: NotificationScope) => and(inScope(scope), isNull(notificationEpisodes.resolvedAt))

  function activeRow(scope: NotificationScope) {
    const rows = db.select().from(notificationEpisodes).where(activeScope(scope)).all()
    if (rows.length > 1) throw new Error('Ambiguous active notification')
    return rows[0] ?? null
  }

  return {
    /** Read-only SSR capability/scope bootstrap, never returns notification data. */
    async resolveScope(scope: NotificationScope): Promise<NotificationScope | null> {
      try {
        const authority = await requestAuthority(scope, true)
        if (!authority) return null
        return connection.transaction(() => {
          const at = deps.now().toISOString()
          if (!authorized(scope, authority, at, 'notifications.self.read')) return null
          return { userId: scope.userId, teamId: scope.teamId, athleteProfileId: scope.athleteProfileId,
            ...(authority.access.sessionKey ? { sessionKey: authority.access.sessionKey } : {}) }
        })()
      } catch { return null }
    },

    /** Persisted active row only; not a claim of verified current economic status. */
    async readActive(scope: NotificationScope): Promise<NotificationReadResult> {
      try {
        const authority = await requestAuthority(scope)
        if (!authority) return { status: 'denied', active: null, unreadCount: null }
        return connection.transaction((): NotificationReadResult => {
          if (!authorized(scope, authority, deps.now().toISOString(), 'notifications.self.read')) return { status: 'denied', active: null, unreadCount: null }
          const row = activeRow(scope)
          const active = row ? safeEpisode(row) : null
          return { status: 'loaded', active, unreadCount: unread(active) }
        })()
      } catch { return { status: 'error', active: null, unreadCount: null } }
    },

    /** Read-only, resolved episodes only. A cursor narrows order, never scope or authority. */
    async readHistory(scope: NotificationScope, cursor?: NotificationHistoryCursor | null): Promise<NotificationHistoryResult> {
      try {
        const authority = await requestAuthority(scope)
        if (!authority) return { status: 'denied', episodes: [], nextCursor: null }
        return connection.transaction((): NotificationHistoryResult => {
          if (!authorized(scope, authority, deps.now().toISOString(), 'notifications.self.read')) return { status: 'denied', episodes: [], nextCursor: null }
          if (cursor != null && !validCursor(cursor)) return { status: 'error', episodes: [], nextCursor: null }
          const page = db.select().from(notificationEpisodes)
            .where(and(inScope(scope), isNotNull(notificationEpisodes.resolvedAt), cursor == null ? undefined : or(
              lt(notificationEpisodes.resolvedAt, cursor.resolvedAt),
              and(eq(notificationEpisodes.resolvedAt, cursor.resolvedAt), lt(notificationEpisodes.id, cursor.id)),
            )))
            .orderBy(desc(notificationEpisodes.resolvedAt), desc(notificationEpisodes.id))
            .limit(NOTIFICATION_HISTORY_PAGE_SIZE + 1).all()
          const episodes = page.slice(0, NOTIFICATION_HISTORY_PAGE_SIZE).map(safeResolvedEpisode)
          const last = episodes.at(-1)
          return { status: 'loaded', episodes, nextCursor: page.length > NOTIFICATION_HISTORY_PAGE_SIZE && last
            ? { id: last.id, resolvedAt: last.resolvedAt } : null }
        })()
      } catch { return { status: 'error', episodes: [], nextCursor: null } }
    },

    async reconcile(scope: NotificationScope): Promise<NotificationCenterState> {
      try {
        const authority = await requestAuthority(scope)
        if (!authority) return unavailableNotifications('denied')
        // No network await or external observation inside this transaction.
        // IMMEDIATE serializes writers *before* authority, cutoff and economics.
        return connection.transaction((): NotificationCenterState => {
          const now = deps.now()
          const at = now.toISOString()
          if (!authorized(scope, authority, at, 'notifications.self.manage')) return unavailableNotifications('denied')
          const cutoff = getCurrentISODateInTimeZone(APPLICATION_REGIONAL_FALLBACKS.timeZone, now)
          // A clock regression must not reopen a condition after a later
          // resolution, even when the context currently has no active row.
          const future = db.select({ id: notificationEpisodes.id }).from(notificationEpisodes)
            .where(and(inScope(scope), or(
              gt(notificationEpisodes.observedOn, cutoff),
              gt(notificationEpisodes.createdAt, at),
              gt(notificationEpisodes.resolvedAt, at),
              gt(notificationEpisodes.readAt, at),
            ))).limit(1).get()
          if (future) throw new Error('Stale reconciliation clock')
          const projection = projectEconomicNotification(readSerializedEconomicAccount(connection, scope, cutoff), cutoff)
          const previous = activeRow(scope)
          if (!projection.available) return unavailableNotifications('unknown')

          const same = previous && previous.conditionCode === projection.conditionCode && previous.periodKey === projection.periodKey
          if (same) {
            const active = safeEpisode(previous)
            return { status: 'verified', active, unreadCount: unread(active), visual: projection.visual }
          }
          // Same-month missing data is not settlement. When the overall H4/H5
          // account is verified, a prior-debt condition can clear, and a past
          // current-period episode can expire without an assertion of payment.
          const canExpire = previous?.periodKey != null && previous.periodKey < projection.period
          const canClose = projection.verified || (previous?.conditionCode === 'prior_overdue_debt' && !projection.conditionCode) || canExpire
          if (previous && canClose) {
            const reason = projection.conditionCode ? 'condition_changed' : canExpire && !projection.verified ? 'period_ended' : 'condition_cleared'
            const updated = db.update(notificationEpisodes).set({ resolvedAt: at, resolutionReason: reason })
              .where(and(activeScope(scope), eq(notificationEpisodes.id, previous.id))).run()
            if (updated.changes !== 1) throw new Error('Notification transition conflict')
          }
          if (!projection.verified) return unavailableNotifications('unknown')
          if (!projection.conditionCode) return { status: 'verified', active: null, unreadCount: 0, visual: projection.visual }
          const episode: typeof notificationEpisodes.$inferInsert = {
            id: randomUUID(), recipientUserId: scope.userId, teamId: scope.teamId, athleteProfileId: scope.athleteProfileId,
            sourceKey: 'membership', type: 'membership_economic', conditionCode: projection.conditionCode,
            periodKey: projection.periodKey, destinationKey: 'membership_account', observedOn: cutoff, createdAt: at,
          }
          db.insert(notificationEpisodes).values(episode).run()
          const inserted = activeRow(scope)
          if (!inserted || inserted.id !== episode.id) throw new Error('Notification insertion conflict')
          return { status: 'verified', active: safeEpisode(inserted), unreadCount: 1, visual: projection.visual }
        }).immediate()
      } catch { return unavailableNotifications('error') }
    },

    async markRead(scope: NotificationScope, id: string): Promise<MarkNotificationReadResult> {
      if (typeof id !== 'string' || !id) return { status: 'denied' }
      try {
        const authority = await requestAuthority(scope)
        if (!authority) return { status: 'denied' }
        return connection.transaction((): MarkNotificationReadResult => {
          const at = deps.now().toISOString()
          if (!authorized(scope, authority, at, 'notifications.self.manage')) return { status: 'denied' }
          const row = db.select().from(notificationEpisodes)
            .where(and(inScope(scope), eq(notificationEpisodes.id, id))).get()
          if (!row) return { status: 'denied' }
          if (row.resolvedAt) safeResolvedEpisode(row)
          else safeEpisode(row)
          if (row.readAt) return { status: 'updated', id, readAt: row.readAt }
          if (at < row.createdAt || (row.resolvedAt && at < row.resolvedAt)) throw new Error('Stale read clock')
          const changed = db.update(notificationEpisodes).set({ readAt: at })
            .where(and(inScope(scope), eq(notificationEpisodes.id, id), isNull(notificationEpisodes.readAt))).run()
          if (changed.changes !== 1) throw new Error('Notification read conflict')
          return { status: 'updated', id, readAt: at }
        }).immediate()
      } catch { return { status: 'error' } }
    },
  }
}
