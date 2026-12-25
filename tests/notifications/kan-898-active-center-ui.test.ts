import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { NextIntlClientProvider } from 'next-intl'
import { loadMessages } from '@/i18n/messages'

const episode = {
  id: 'fixture-episode',
  conditionCode: 'current_pending' as const,
  periodKey: '2026-12',
  destinationKey: 'membership_account' as const,
  observedOn: '2026-12-10',
  createdAt: '2026-12-10T15:00:00.000Z',
  readAt: null,
  resolvedAt: null,
}

test('KAN-898 existing HomeHeader bell is wired to the notification center and the immediate KAN-581 signal remains in HomeTabClient', () => {
  const header = readFileSync('features/workouts/components/HomeHeader.tsx', 'utf8')
  const home = readFileSync('app/[locale]/(mobile)/HomeTabClient.tsx', 'utf8')
  assert.match(header, /<AthleteNotificationBell\b/)
  assert.doesNotMatch(header, /<span[^>]+bg-primary[^>]*\/>/, 'remove the decorative unconditional unread dot')
  assert.match(home, /<AthleteHomeEconomicNotice\b/)
  assert.match(home, /resolveAthleteEconomicShellBackground/)
})

test('KAN-898 bell and active center distinguish one unread, read/zero, unknown and failure in ES and EN without exposing stale debt', async () => {
  const { AthleteNotificationBell, AthleteNotificationCenterContent } = await import('@/features/notifications/components/AthleteNotificationCenter')
  for (const locale of ['es', 'en'] as const) {
    const messages = await loadMessages(locale)
    const wrap = (child: React.ReactNode) => renderToStaticMarkup(React.createElement(NextIntlClientProvider, {
      locale, messages, timeZone: 'America/Argentina/Buenos_Aires',
    }, child))
    const verified = { status: 'verified' as const, active: episode, unreadCount: 1 }
    const bell = (state: Parameters<typeof AthleteNotificationBell>[0]['state']) => wrap(React.createElement(AthleteNotificationBell, { state, open: false, onOpenChange: () => {} }))
    const center = (state: Parameters<typeof AthleteNotificationCenterContent>[0]['state']) => wrap(React.createElement(AthleteNotificationCenterContent, { state, locale, onRead: () => {}, onRetry: () => {} }))
    const bellHtml = bell(verified)
    assert.match(bellHtml, /<button\b/)
    assert.match(bellHtml, locale === 'es' ? /aria-label="Notificaciones, 1 aviso no leído"/ : /aria-label="Notifications, 1 unread notice"/)
    assert.match(bellHtml, /aria-expanded="false"/)
    assert.match(bellHtml, />1</)
    const active = center(verified)
    assert.match(active, locale === 'es' ? /pendiente/i : /pending/i)
    assert.match(active, /href="[^"]*\/profile"/)
    assert.match(active, locale === 'es' ? /marcar como le[ií]d[ao]/i : /mark as read/i)
    const read = { ...verified, active: { ...episode, readAt: '2026-12-10T16:00:00.000Z' }, unreadCount: 0 }
    assert.doesNotMatch(bell(read), />1</)
    assert.match(bell(read), locale === 'es' ? /aria-label="Notificaciones, sin avisos no leídos"/ : /aria-label="Notifications, no unread notices"/)
    assert.match(center(read), locale === 'es' ? /pendiente/i : /pending/i, 'reading is not settlement')
    const empty = { status: 'verified' as const, active: null, unreadCount: 0 }
    assert.match(center(empty), locale === 'es' ? /sin (?:avisos|notificaciones)|no (?:hay|ten[eé]s)/i : /no (?:active |new )?(?:notices|notifications)/i)
    const unknown = { status: 'unknown' as const, active: null, unreadCount: null }
    const error = { status: 'error' as const, active: null, unreadCount: null }
    for (const state of [unknown, error]) {
      assert.doesNotMatch(bell(state), />[01]</)
      assert.match(bell(state), locale === 'es' ? /aria-label="Notificaciones; estado sin verificar"/ : /aria-label="Notifications; status not verified"/)
      assert.doesNotMatch(center(state), locale === 'es' ? /cuota pendiente|vencida/i : /payment pending|overdue/i)
    }
    assert.notEqual(center(unknown), center(error))
    assert.match(center(error), locale === 'es' ? /reintentar/i : /retry|try again/i)
  }
})


test('KAN-899 history is visibly separated from current debt, includes resolution not settlement, and retains localized safe actions', async () => {
  const { AthleteNotificationCenterContent } = await import('@/features/notifications/components/AthleteNotificationCenter')
  const closed = {
    ...episode, resolvedAt: '2027-01-10T15:00:00.000Z',
    resolutionReason: 'period_ended' as const,
  }
  for (const locale of ['es', 'en'] as const) {
    const messages = await loadMessages(locale)
    const render = (
      historical: Parameters<typeof AthleteNotificationCenterContent>[0]['history'],
      state: Parameters<typeof AthleteNotificationCenterContent>[0]['state'] = { status: 'unknown', active: null, unreadCount: null },
    ) => renderToStaticMarkup(React.createElement(NextIntlClientProvider, {
      locale, messages, timeZone: 'America/Argentina/Buenos_Aires',
    }, React.createElement(AthleteNotificationCenterContent, {
      locale, state, history: historical, onRead: () => {}, onRetry: () => {}, onLoadMore: () => {}, onRetryHistory: () => {},
    })))
    const loaded = { status: 'loaded' as const, episodes: [closed], nextCursor: { resolvedAt: closed.resolvedAt, id: closed.id } }
    const html = render(loaded)
    assert.match(html, locale === 'es' ? /historial/i : /history/i)
    assert.match(html, locale === 'es' ? /finaliz[oó] el per[ií]odo|per[ií]odo finalizado/i : /period ended/i)
    assert.match(html, locale === 'es' ? /no indica deuda vigente/i : /does not indicate current debt/i)
    assert.doesNotMatch(html, locale === 'es' ? /cuota (?:pagada|al d[ií]a)/i : /payment (?:settled|up to date)/i)
    assert.match(html, /href="[^"]*\/profile"/)
    assert.match(html, locale === 'es' ? /cargar m[aá]s/i : /load more/i)
    assert.match(html, locale === 'es' ? /marcar como le[ií]d[ao]/i : /mark as read/i)
    assert.match(html, /<time\b[^>]+datetime="2027-01-10T15:00:00.000Z"/i)
    const noMore = render({ ...loaded, nextCursor: null })
    assert.doesNotMatch(noMore, locale === 'es' ? /cargar m[aá]s/i : /load more/i)
    const empty = render({ status: 'loaded', episodes: [], nextCursor: null })
    assert.match(empty, locale === 'es' ? /sin (?:avisos|notificaciones) hist[oó]ric[ao]s/i : /no (?:historical|resolved) (?:notices|notifications)/i)
    const error = render({ status: 'error', episodes: [], nextCursor: null }, { status: 'verified', active: episode, unreadCount: 1 })
    assert.match(error, locale === 'es' ? /pendiente/i : /pending/i)
    assert.match(error, locale === 'es' ? /no se pudo cargar el historial/i : /unable to load history/i)
    assert.match(error, /role="alert"/)
  }
})
