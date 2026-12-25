import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { NotificationCenterState, NotificationEpisode, NotificationScope, MarkNotificationReadResult, NotificationHistoryResult } from '@/lib/notifications/notification-contract'

const a: NotificationScope = { userId: 'u1', teamId: 't1', athleteProfileId: 'a1', sessionKey: 'session-a' }
const b: NotificationScope = { userId: 'u1', teamId: 't2', athleteProfileId: 'a2', sessionKey: 'session-a' }
const newSession: NotificationScope = { ...a, sessionKey: 'session-b' }

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>(done => { resolve = done })
  return { promise, resolve }
}

function episode(id: string): NotificationEpisode {
  return { id, conditionCode: 'current_pending', periodKey: '2026-12', destinationKey: 'membership_account',
    observedOn: '2026-12-10', createdAt: '2026-12-10T15:00:00.000Z', readAt: null, resolvedAt: null }
}

function verified(id: string): NotificationCenterState {
  return { status: 'verified', active: episode(id), unreadCount: 1 }
}

function history(id: string) {
  return { status: 'loaded' as const, episodes: [{
    ...episode(id), resolvedAt: '2026-12-21T15:00:00.000Z', resolutionReason: 'condition_changed' as const,
  }], nextCursor: null }
}

function deniedHistory(): NotificationHistoryResult {
  return { status: 'denied' as const, episodes: [], nextCursor: null }
}

async function factory() {
  // I2 introduces a context-bound controller used by the React hook.
  return (await import('@/features/notifications/notification-center-controller')).createNotificationCenterController
}

test('KAN-899 Home entry and opening share one reconciliation; history is loaded only on demand', async () => {
  const create = await factory()
  const response = deferred<NotificationCenterState>()
  let reconciliations = 0
  let historyReads = 0
  const center = create({
    reconcile: async () => { reconciliations++; return response.promise },
    readHistory: async () => { historyReads++; return history('resolved-a') },
    markRead: async () => ({ status: 'denied' }),
  })
  const entry = center.activate(a)
  assert.equal(reconciliations, 1)
  assert.equal(historyReads, 0)
  const open = center.onOpenChange(true)
  const repeated = center.onOpenChange(true)
  assert.equal(reconciliations, 1)
  response.resolve(verified('active-a'))
  await Promise.all([entry, open, repeated])
  const view = center.getSnapshot()
  assert.equal(view.open, true)
  assert.equal(view.state.active?.id, 'active-a')
  assert.equal(view.state.unreadCount, 1)
  assert.equal(historyReads, 1)
  assert.equal(view.history.episodes[0]?.id, 'resolved-a')
})

test('KAN-899 Team A to B to A discards old requests and clears every visible state immediately', async () => {
  const create = await factory()
  const requests = [deferred<NotificationCenterState>(), deferred<NotificationCenterState>(), deferred<NotificationCenterState>()]
  let calls = 0
  const center = create({
    reconcile: async () => requests[calls++]!.promise,
    readHistory: async scope => history('history-' + scope.teamId),
    markRead: async () => ({ status: 'denied' }),
  })
  const oldA = center.activate(a)
  const oldOpenA = center.onOpenChange(true)
  const openB = center.activate(b)
  let view = center.getSnapshot()
  assert.equal(view.open, false)
  assert.equal(view.state.active, null)
  assert.deepEqual(view.history.episodes, [])
  const newA = center.activate(a)
  const newOpenA = center.onOpenChange(true)
  assert.equal(calls, 3, 'A-to-B-to-A requires a new A observation')
  requests[2]!.resolve(verified('new-a'))
  await Promise.all([newA, newOpenA])
  requests[0]!.resolve(verified('old-a'))
  requests[1]!.resolve(verified('old-b'))
  await Promise.all([oldA, oldOpenA, openB])
  view = center.getSnapshot()
  assert.equal(view.state.active?.id, 'new-a')
  assert.equal(view.history.episodes[0]?.id, 'history-t1')
  assert.equal(view.open, true)
  await center.activate(null)
  view = center.getSnapshot()
  assert.equal(view.open, false)
  assert.equal(view.state.status, 'denied')
  assert.equal(view.state.unreadCount, null)
  assert.deepEqual(view.history.episodes, [])
})

test('KAN-899 late read acknowledgement from an old session cannot alter new session counter or block its own mark-read', async () => {
  const create = await factory()
  const ack = deferred<MarkNotificationReadResult>()
  const center = create({
    reconcile: async scope => verified(scope.sessionKey === a.sessionKey ? 'old-session' : 'new-session'),
    readHistory: async scope => history('history-' + scope.sessionKey),
    markRead: async (scope, id) => scope.sessionKey === a.sessionKey
      ? ack.promise : { status: 'updated', id, readAt: '2026-12-23T15:00:00.000Z' },
  })
  await center.activate(a)
  await center.onOpenChange(true)
  const late = center.onRead('old-session')
  assert.equal(center.getSnapshot().marking, true)
  await center.activate(newSession)
  assert.equal(center.getSnapshot().marking, false)
  await center.onOpenChange(true)
  assert.equal(center.getSnapshot().state.active?.id, 'new-session')
  assert.equal(center.getSnapshot().state.unreadCount, 1)
  ack.resolve({ status: 'updated', id: 'old-session', readAt: '2026-12-22T15:00:00.000Z' })
  await late
  assert.equal(center.getSnapshot().state.unreadCount, 1)
  assert.equal(center.getSnapshot().history.episodes[0]?.id, 'history-session-b')
  await center.onRead('new-session')
  assert.equal(center.getSnapshot().state.unreadCount, 0)
  assert.equal(center.getSnapshot().state.active?.id, 'new-session')
})

test('KAN-899 late history from Team A cannot leak into Team B; history denial clears previously verified active data', async () => {
  const create = await factory()
  const oldHistory = deferred<ReturnType<typeof history>>()
  const readStarted = deferred<void>()
  let revoked = false
  const center = create({
    reconcile: async scope => verified('active-' + scope.teamId),
    readHistory: async scope => {
      if (scope.teamId === a.teamId) { readStarted.resolve(); return oldHistory.promise }
      return revoked ? deniedHistory() : history('resolved-b')
    },
    markRead: async () => ({ status: 'denied' }),
  })
  await center.activate(a)
  const old = center.onOpenChange(true)
  await readStarted.promise
  await center.activate(b)
  await center.onOpenChange(true)
  oldHistory.resolve(history('resolved-a'))
  await old
  assert.equal(center.getSnapshot().history.episodes[0]?.id, 'resolved-b')
  assert.equal(center.getSnapshot().state.active?.id, 'active-t2')
  revoked = true
  await center.refresh()
  assert.equal(center.getSnapshot().state.status, 'denied')
  assert.equal(center.getSnapshot().state.active, null)
  assert.equal(center.getSnapshot().state.unreadCount, null)
  assert.deepEqual(center.getSnapshot().history.episodes, [])
})

test('KAN-899 unavailable economic observation does not present historical debt as active, and history read failure is separate', async () => {
  const create = await factory()
  let economy: NotificationCenterState = { status: 'unknown', active: null, unreadCount: null }
  let historyFailed = false
  const center = create({
    reconcile: async () => economy,
    readHistory: async () => historyFailed ? { status: 'error', episodes: [], nextCursor: null } : history('resolved-a'),
    markRead: async () => ({ status: 'denied' }),
  })
  await center.activate(a)
  await center.onOpenChange(true)
  assert.equal(center.getSnapshot().state.status, 'unknown')
  assert.equal(center.getSnapshot().state.unreadCount, null)
  assert.equal(center.getSnapshot().history.episodes[0]?.id, 'resolved-a')
  economy = verified('active-a')
  historyFailed = true
  await center.refresh()
  assert.equal(center.getSnapshot().state.active?.id, 'active-a')
  assert.equal(center.getSnapshot().history.status, 'error')
  assert.deepEqual(center.getSnapshot().history.episodes, [])
})

test('KAN-899 effect replay reuses one in-flight command, but deactivation suppresses all pending updates', async () => {
  const create = await factory()
  const response = deferred<NotificationCenterState>()
  let calls = 0
  const center = create({
    reconcile: async () => { calls++; return response.promise },
    readHistory: async () => history('resolved-a'),
    markRead: async () => ({ status: 'denied' }),
  })
  const first = center.activate(a)
  center.deactivate()
  const replay = center.activate(a)
  assert.equal(calls, 1)
  response.resolve(verified('active-a'))
  await Promise.all([first, replay])
  assert.equal(center.getSnapshot().state.active?.id, 'active-a')
  const pending = deferred<NotificationCenterState>()
  const second = create({
    reconcile: async () => pending.promise,
    readHistory: async () => history('resolved-a'),
    markRead: async () => ({ status: 'denied' }),
  })
  const firstMount = second.activate(a)
  second.deactivate()
  pending.resolve(verified('never-visible'))
  await firstMount
  assert.equal(second.getSnapshot().state.active, null)
  assert.deepEqual(second.getSnapshot().history.episodes, [])
})


test('KAN-899 loading more history and marking a resolved episode never change the active unread count', async () => {
  const create = await factory()
  const firstPage = { ...history('resolved-a'), nextCursor: { id: 'resolved-a', resolvedAt: '2026-12-21T15:00:00.000Z' } }
  const center = create({
    reconcile: async () => verified('active-a'),
    readHistory: async (_scope, cursor) => cursor ? history('resolved-older') : firstPage,
    markRead: async (_scope, id) => ({ status: 'updated', id, readAt: '2026-12-23T15:00:00.000Z' }),
  })
  await center.activate(a)
  await center.onOpenChange(true)
  await center.loadMoreHistory()
  assert.deepEqual(center.getSnapshot().history.episodes.map(episode => episode.id), ['resolved-a', 'resolved-older'])
  assert.equal(center.getSnapshot().history.nextCursor, null)
  await center.onRead('resolved-older')
  assert.ok(center.getSnapshot().history.episodes[1]?.readAt)
  assert.equal(center.getSnapshot().state.unreadCount, 1)
  assert.equal(center.getSnapshot().state.active?.id, 'active-a')
})
