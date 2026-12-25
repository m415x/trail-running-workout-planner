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
