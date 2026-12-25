'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { markAthleteNotificationRead, reconcileAthleteNotifications } from '@/app/actions/notification-actions'
import { notificationScopeKey, unavailableNotifications, type NotificationCenterState, type NotificationScope } from '@/lib/notifications/notification-contract'

/** Parent is keyed by verified context/session. Guard each response as well;
 * dedupe Home entry, repeated opens and development effect replay. */
export function useAthleteNotificationCenter(input: NotificationScope | null) {
  const { userId, teamId, athleteProfileId, sessionKey } = input ?? {}
  const scope = useMemo(() => userId && teamId && athleteProfileId
    ? { userId, teamId, athleteProfileId, sessionKey } : null, [userId, teamId, athleteProfileId, sessionKey])
  const key = notificationScopeKey(scope)
  const [value, setValue] = useState<{ key: string; state: NotificationCenterState }>(() => ({
    key, state: unavailableNotifications(scope ? 'loading' : 'denied'),
  }))
  const [open, setOpen] = useState(false)
  const [marking, setMarking] = useState(false)
  const [markError, setMarkError] = useState(false)
  const generation = useRef(0)
  const alive = useRef(false)
  const flight = useRef<{ key: string; promise: Promise<NotificationCenterState> } | null>(null)
  const reading = useRef<{ key: string; id: string } | null>(null)

  const refresh = useCallback(async () => {
    if (!scope || !alive.current || reading.current) return
    const epoch = generation.current
    const publish = (state: NotificationCenterState) => {
      if (alive.current && generation.current === epoch) setValue({ key, state })
    }
    let request = flight.current
    if (request?.key !== key) {
      publish(unavailableNotifications('loading'))
      request = { key, promise: reconcileAthleteNotifications(scope).catch(() => unavailableNotifications('error')) }
      flight.current = request
    }
    try {
      const result = await request.promise
      publish(result)
    } finally {
      if (flight.current === request) flight.current = null
    }
  }, [key, scope])

  useEffect(() => {
    alive.current = true
    void refresh()
    return () => {
      alive.current = false
      generation.current++
    }
  }, [refresh])

  const onOpenChange = useCallback((next: boolean) => {
    setOpen(next)
    if (next) {
      setMarkError(false)
      void refresh()
    }
  }, [refresh])

  const onRead = useCallback(async (id: string) => {
    if (!scope || !alive.current || reading.current || flight.current) return
    const epoch = generation.current
    const request = { key, id }
    reading.current = request
    setMarking(true)
    setMarkError(false)
    try {
      const result = await markAthleteNotificationRead(scope, id)
      if (!alive.current || generation.current !== epoch) return
      if (result.status === 'denied') {
        // A context revocation or concurrent semantic transition is not a
        // reason to keep showing a previously verified debt.
        setValue({ key, state: unavailableNotifications('denied') })
      } else if (result.status === 'updated' && result.id === id) {
        const { readAt } = result
        setValue(current => current.key === key && current.state.status === 'verified' && current.state.active?.id === id
          ? { key, state: { ...current.state, active: { ...current.state.active, readAt }, unreadCount: 0 } }
          : current)
      } else {
        setMarkError(true)
      }
    } catch {
      if (alive.current && generation.current === epoch) setMarkError(true)
    } finally {
      if (reading.current === request) {
        reading.current = null
        if (alive.current && generation.current === epoch) setMarking(false)
      }
    }
  }, [key, scope])

  return {
    state: value.key === key ? value.state : unavailableNotifications(scope ? 'loading' : 'denied'),
    open, onOpenChange, onRead, onRetry: refresh, marking, markError,
  }
}
