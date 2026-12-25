'use server'

import { createNextServerNotificationService } from '@/lib/notifications/notification-next-server'
import { unavailableNotifications, type MarkNotificationReadResult, type NotificationCenterState, type NotificationScope } from '@/lib/notifications/notification-contract'

export async function reconcileAthleteNotifications(scope: NotificationScope): Promise<NotificationCenterState> {
  try {
    const service = createNextServerNotificationService()
    return service ? await service.reconcile(scope) : unavailableNotifications('denied')
  } catch { return unavailableNotifications('error') }
}

export async function markAthleteNotificationRead(scope: NotificationScope, id: string): Promise<MarkNotificationReadResult> {
  try {
    const service = createNextServerNotificationService()
    return service ? await service.markRead(scope, id) : { status: 'denied' }
  } catch { return { status: 'error' } }
}
