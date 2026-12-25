'use client'

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { markAthleteNotificationRead, readAthleteNotificationHistory, reconcileAthleteNotifications } from '@/app/actions/notification-actions'
import { notificationScopeKey, type NotificationScope } from '@/lib/notifications/notification-contract'
import { createNotificationCenterController, initialNotificationCenterSnapshot } from '@/features/notifications/notification-center-controller'

export function useAthleteNotificationCenter(input: NotificationScope | null) {
  const { userId, teamId, athleteProfileId, sessionKey } = input ?? {}
  const scope = useMemo(() => userId && teamId && athleteProfileId
    ? { userId, teamId, athleteProfileId, sessionKey } : null, [userId, teamId, athleteProfileId, sessionKey])
  const key = notificationScopeKey(scope)
  const [controller] = useState(() => createNotificationCenterController({
    reconcile: reconcileAthleteNotifications,
    readHistory: readAthleteNotificationHistory,
    markRead: markAthleteNotificationRead,
  }))
  const snapshot = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot)

  useEffect(() => {
    void controller.activate(scope)
    return () => controller.deactivate()
  }, [controller, scope])

  // Mask the previous identity synchronously, even before the new effect
  // runs. No command or state mutation is performed during render.
  const visible = snapshot.key === key ? snapshot : initialNotificationCenterSnapshot(scope)
  return {
    ...visible,
    onOpenChange: (open: boolean) => controller.getSnapshot().key === key ? controller.onOpenChange(open) : Promise.resolve(),
    onRead: (id: string) => controller.getSnapshot().key === key ? controller.onRead(id) : Promise.resolve(),
    onRetry: () => controller.getSnapshot().key === key ? controller.refresh() : Promise.resolve(),
    onLoadMore: () => controller.getSnapshot().key === key ? controller.loadMoreHistory() : Promise.resolve(),
    onRetryHistory: () => controller.getSnapshot().key === key ? controller.retryHistory() : Promise.resolve(),
  }
}
