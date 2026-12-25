import type { AthleteEconomicVisualState } from '@/lib/memberships/athlete-home-economic-visual'

/** Caller context is a narrowing precondition, never authority. */
export type NotificationScope = {
  userId: string
  teamId: string
  athleteProfileId: string
  sessionKey?: string
}

export type EconomicCondition = 'current_pending' | 'current_overdue' | 'prior_overdue_debt'

export type NotificationEpisode = {
  id: string
  conditionCode: EconomicCondition
  periodKey: string | null
  destinationKey: 'membership_account'
  observedOn: string
  createdAt: string
  readAt: string | null
  resolvedAt: string | null
}

export type NotificationResolutionReason = 'condition_changed' | 'condition_cleared' | 'period_ended'

export type ResolvedNotificationEpisode = NotificationEpisode & {
  resolvedAt: string
  resolutionReason: NotificationResolutionReason
}

export type NotificationHistoryCursor = { resolvedAt: string; id: string }

export const NOTIFICATION_HISTORY_PAGE_SIZE = 20

export type NotificationHistoryResult =
  | { status: 'loaded'; episodes: ResolvedNotificationEpisode[]; nextCursor: NotificationHistoryCursor | null }
  | { status: 'denied' | 'error'; episodes: []; nextCursor: null }

export type NotificationHistoryState =
  | NotificationHistoryResult
  | { status: 'idle' | 'loading'; episodes: []; nextCursor: null }

export function unavailableHistory(status: 'idle' | 'loading' | 'denied' | 'error'): NotificationHistoryState {
  return { status, episodes: [], nextCursor: null }
}

export type NotificationCenterState =
  | { status: 'verified'; active: NotificationEpisode | null; unreadCount: number; visual?: AthleteEconomicVisualState }
  | { status: 'loading' | 'unknown' | 'error' | 'denied'; active: null; unreadCount: null; visual?: AthleteEconomicVisualState }

export type NotificationReadResult =
  | { status: 'loaded'; active: NotificationEpisode | null; unreadCount: number }
  | { status: 'denied' | 'error'; active: null; unreadCount: null }

export type MarkNotificationReadResult =
  | { status: 'updated'; id: string; readAt: string }
  | { status: 'denied' | 'error' }

export function unavailableNotifications(status: 'loading' | 'unknown' | 'error' | 'denied'): NotificationCenterState {
  return { status, active: null, unreadCount: null }
}

export function notificationScopeKey(scope: NotificationScope | null): string {
  return scope ? JSON.stringify([scope.userId, scope.teamId, scope.athleteProfileId, scope.sessionKey ?? null]) : 'denied'
}
