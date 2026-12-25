import {
  notificationScopeKey, unavailableHistory, unavailableNotifications,
  type MarkNotificationReadResult, type NotificationCenterState, type NotificationHistoryCursor,
  type NotificationHistoryResult, type NotificationHistoryState, type NotificationScope,
} from '@/lib/notifications/notification-contract'

type Ports = {
  reconcile(scope: NotificationScope): Promise<NotificationCenterState>
  readHistory(scope: NotificationScope, cursor?: NotificationHistoryCursor | null): Promise<NotificationHistoryResult>
  markRead(scope: NotificationScope, id: string): Promise<MarkNotificationReadResult>
}

export type NotificationCenterSnapshot = {
  key: string
  state: NotificationCenterState
  history: NotificationHistoryState
  open: boolean
  marking: boolean
  markError: boolean
  loadingMore: boolean
  hasChecked: boolean
}

export function initialNotificationCenterSnapshot(scope: NotificationScope | null): NotificationCenterSnapshot {
  return {
    key: notificationScopeKey(scope), state: unavailableNotifications(scope ? 'loading' : 'denied'),
    history: unavailableHistory(scope ? 'idle' : 'denied'),
    open: false, marking: false, markError: false, loadingMore: false, hasChecked: false,
  }
}

function run<T>(operation: () => Promise<T>, fallback: T): Promise<T> {
  try { return operation().catch(() => fallback) }
  catch { return Promise.resolve(fallback) }
}

/** Mount-local controller, with no browser/global cache or economic policy.
 * Every delivery belongs to both an exact scope/session key and an activation
 * generation. Only React's effect establishes an active mount. */
export function createNotificationCenterController(ports: Ports) {
  let scope: NotificationScope | null = null
  let view = initialNotificationCenterSnapshot(null)
  let generation = 0
  let live = false
  const listeners = new Set<() => void>()
  type Flight = {
    key: string
    promise: Promise<NotificationCenterState>
    delivery?: { epoch: number; task: Promise<void> }
  }
  type HistoryFlight = { task?: Promise<void> }
  type ReadFlight = { task?: Promise<void> }
  let flight: Flight | null = null
  let historyFlight: HistoryFlight | null = null
  let reading: ReadFlight | null = null

  function replace(next: NotificationCenterSnapshot) {
    view = next
    listeners.forEach(listener => listener())
  }

  function publish(patch: Partial<NotificationCenterSnapshot>) {
    replace({ ...view, ...patch })
  }

  function current(epoch: number, key: string) {
    return live && scope !== null && generation === epoch && view.key === key
  }

  function deny() {
    historyFlight = null
    publish({ state: unavailableNotifications('denied'), history: unavailableHistory('denied'),
      hasChecked: true, loadingMore: false, markError: false })
  }

  function loadHistory(cursor: NotificationHistoryCursor | null = null): Promise<void> {
    if (!scope || !live || !view.open || view.state.status === 'denied') return Promise.resolve()
    if (historyFlight?.task) return historyFlight.task
    const target = scope
    const epoch = generation
    const key = view.key
    const token: HistoryFlight = {}
    historyFlight = token
    if (cursor) publish({ loadingMore: true })
    else publish({ history: unavailableHistory('loading'), loadingMore: false })
    const task = (async () => {
      try {
        const result = await run<NotificationHistoryResult>(() => ports.readHistory(target, cursor),
          { status: 'error', episodes: [], nextCursor: null })
        if (!current(epoch, key) || historyFlight !== token) return
        if (result.status === 'denied') { deny(); return }
        if (result.status !== 'loaded') {
          publish({ history: unavailableHistory('error'), loadingMore: false })
          return
        }
        const previous = cursor && view.history.status === 'loaded' ? view.history.episodes : []
        const seen = new Set(previous.map(episode => episode.id))
        const episodes = [...previous, ...result.episodes.filter(episode => !seen.has(episode.id))]
        publish({ history: { ...result, episodes }, loadingMore: false })
      } finally {
        if (historyFlight === token) historyFlight = null
      }
    })()
    token.task = task
    return task
  }

  function refresh(): Promise<void> {
    if (!scope || !live) return Promise.resolve()
    const epoch = generation
    const key = view.key
    const target = scope
    if (reading?.task) {
      return reading.task.then(() => current(epoch, key) ? refresh() : undefined)
    }
    let request = flight
    if (!request || request.key !== key) {
      // A fresh economic observation invalidates any earlier history page
      // request before it starts (including a load-more for this same scope).
      historyFlight = null
      publish({ state: unavailableNotifications('loading'), history: unavailableHistory(view.open ? 'loading' : 'idle'),
        markError: false, loadingMore: false })
      request = { key, promise: run(() => ports.reconcile(target), unavailableNotifications('error')) }
      flight = request
    }
    if (request.delivery?.epoch === epoch) return request.delivery.task
    const token = request
    const task = (async () => {
      try {
        const result = await token.promise
        if (!current(epoch, key) || flight !== token) return
        if (result.status === 'denied') { deny(); return }
        publish({ state: result, hasChecked: true })
        // A history read is authorized independently, and occurs *after*
        // reconciliation so a just-resolved episode is in the first page.
        if (view.open) await loadHistory()
      } finally {
        if (flight === token && token.delivery?.epoch === epoch) flight = null
      }
    })()
    token.delivery = { epoch, task }
    return task
  }

  function activate(next: NotificationScope | null): Promise<void> {
    const nextKey = notificationScopeKey(next)
    if (!next || view.key !== nextKey) {
      generation++
      // Never adopt a request from a different key, including A → B → A.
      scope = next ? { ...next } : null
      live = true
      flight = null
      historyFlight = null
      reading = null
      replace(initialNotificationCenterSnapshot(scope))
      return scope ? refresh() : Promise.resolve()
    }
    if (live) return flight?.delivery?.task ?? Promise.resolve()
    // Development effect replay in the same mounted controller: adopt only
    // the still-pending reconciliation for the identical key, not its old
    // delivery generation. A real remount owns a new controller.
    generation++
    scope = { ...next }
    live = true
    return refresh()
  }

  function deactivate() {
    live = false
    generation++
    // The matching reconciliation may be adopted by immediate effect replay.
    // History and read acknowledgement are never adopted by a new generation.
    historyFlight = null
    reading = null
    replace(initialNotificationCenterSnapshot(scope))
  }

  function onOpenChange(open: boolean): Promise<void> {
    if (!live) return Promise.resolve()
    if (!scope) {
      publish({ open, markError: false })
      return Promise.resolve()
    }
    const changed = view.open !== open
    if (changed) publish({ open, markError: false })
    if (!open) return Promise.resolve()
    if (changed) return refresh()
    // Repeated open events share the current request but never create a new one.
    return flight?.delivery?.task ?? Promise.resolve()
  }

  function onRead(id: string): Promise<void> {
    if (!scope || !live || reading || flight || historyFlight) return Promise.resolve()
    const ownActive = view.state.status === 'verified' && view.state.active?.id === id
    const ownHistory = view.history.status === 'loaded' && view.history.episodes.some(episode => episode.id === id)
    if (!ownActive && !ownHistory) return Promise.resolve()
    const target = scope
    const epoch = generation
    const key = view.key
    const token: ReadFlight = {}
    reading = token
    publish({ marking: true, markError: false })
    const task = (async () => {
      try {
        const result = await run<MarkNotificationReadResult>(() => ports.markRead(target, id), { status: 'error' })
        if (!current(epoch, key) || reading !== token) return
        if (result.status === 'denied') { deny(); return }
        if (result.status !== 'updated' || result.id !== id) {
          publish({ markError: true })
          return
        }
        const readAt = result.readAt
        const state = view.state.status === 'verified' && view.state.active?.id === id
          ? { ...view.state, active: { ...view.state.active, readAt }, unreadCount: 0 }
          : view.state
        const history = view.history.status === 'loaded'
          ? { ...view.history, episodes: view.history.episodes.map(episode => episode.id === id ? { ...episode, readAt } : episode) }
          : view.history
        publish({ state, history })
      } finally {
        if (reading === token) {
          reading = null
          if (current(epoch, key)) publish({ marking: false })
        }
      }
    })()
    token.task = task
    return task
  }

  function loadMoreHistory() {
    if (flight || reading || historyFlight || view.history.status !== 'loaded' || !view.history.nextCursor) return Promise.resolve()
    return loadHistory(view.history.nextCursor)
  }

  function retryHistory() {
    if (flight || reading || view.state.status === 'denied') return Promise.resolve()
    return loadHistory()
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    getSnapshot: () => view,
    activate, deactivate, refresh, onOpenChange, onRead, loadMoreHistory, retryHistory,
  }
}
