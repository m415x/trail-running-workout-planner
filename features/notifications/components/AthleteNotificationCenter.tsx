'use client'

import type { ReactNode } from 'react'
import { Bell, X } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { useOptionalAthleteTypography } from '@/context/AthleteTypographyContext'
import { formatDateTime24Hour } from '@/lib/date-time/format-date-time-24-hour'
import { resolveApplicationRegionalContext } from '@/lib/regionalization/application-regional-context'
import type { NotificationCenterState, NotificationHistoryState, NotificationEpisode } from '@/lib/notifications/notification-contract'

export function AthleteNotificationBell({ state, open, onOpenChange, children }: {
  state: NotificationCenterState
  open: boolean
  onOpenChange(open: boolean): void
  children?: ReactNode
}) {
  const t = useTranslations('Notifications')
  const typography = useOptionalAthleteTypography()
  const count = state.status === 'verified' ? state.unreadCount : null
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetTrigger
        type='button'
        aria-label={count === null ? t('bellUnavailable') : t('bellCount', { count })}
        aria-expanded={open}
        aria-haspopup='dialog'
        className='relative inline-flex size-11 shrink-0 items-center justify-center rounded-2xl border border-border/80 bg-card/60 hover:bg-card focus-visible:outline-2 focus-visible:outline-offset-2'
      >
        <Bell size={18} aria-hidden='true' className='text-muted-foreground' />
        {count !== null && count > 0 && (
          <span aria-hidden='true' className='absolute -right-1 -top-1 min-w-5 rounded-full bg-primary px-1 text-center text-xs font-semibold text-primary-foreground'>{count}</span>
        )}
      </SheetTrigger>
      <SheetContent side='right' showCloseButton={false} data-athlete-typography={typography?.preference ?? 'standard'}
        className='athlete-typography h-dvh w-full max-w-full overflow-y-auto overscroll-contain sm:max-w-md'>
        <SheetHeader className='relative pr-16'>
          <SheetTitle className='text-[length:var(--athlete-text-title)]'>{t('title')}</SheetTitle>
          <SheetDescription className='text-[length:var(--athlete-text-caption)]'>{t('description')}</SheetDescription>
          <SheetClose className='absolute right-3 top-3 inline-flex size-11 items-center justify-center rounded-md focus-visible:outline-2' aria-label={t('close')}>
            <X size={20} aria-hidden='true' />
          </SheetClose>
        </SheetHeader>
        {children}
      </SheetContent>
    </Sheet>
  )
}

export function AthleteNotificationCenterContent({ state, locale, history, onRead, onRetry, onLoadMore, onRetryHistory, marking = false, markError = false, loadingMore = false }: {
  state: NotificationCenterState
  locale: 'es' | 'en'
  history?: NotificationHistoryState
  onRead(id: string): void
  onRetry(): void
  onLoadMore?(): void
  onRetryHistory?(): void
  marking?: boolean
  markError?: boolean
  loadingMore?: boolean
}) {
  const t = useTranslations('Notifications')
  const regional = resolveApplicationRegionalContext({ language: locale })
  const readDisabled = marking || loadingMore || state.status === 'loading' || history?.status === 'loading'
  const buttonClass = 'min-h-11 rounded-md border px-3 font-medium focus-visible:outline-2 disabled:opacity-60'
  const retry = <button type='button' onClick={onRetry} className={`mt-3 ${buttonClass}`}>{t('retry')}</button>
  const account = (episode: NotificationEpisode) => episode.destinationKey === 'membership_account'
    ? <a href={locale === 'en' ? '/en/profile' : '/profile'} className='inline-flex min-h-11 items-center underline underline-offset-4 focus-visible:outline-2'>{t('account')}</a>
    : null
  const mark = (episode: NotificationEpisode) => !episode.readAt && (
    <button type='button' disabled={readDisabled} onClick={() => onRead(episode.id)}
      aria-label={`${t('markRead')} — ${t(episode.conditionCode)}, ${formatDateTime24Hour(episode.resolvedAt ?? episode.createdAt, regional)}`}
      className={buttonClass}>{t('markRead')}</button>
  )
  const readLabel = (episode: NotificationEpisode) => <span className='text-muted-foreground'>{t(episode.readAt ? 'read' : 'unread')}</span>
  return (
    <div className='min-w-0 space-y-5 px-4 pb-6 text-[length:var(--athlete-text-body-compact)]'>
      <section className='space-y-3' aria-label={t('activeTitle')} aria-busy={state.status === 'loading'}>
        <h3 className='font-semibold text-[length:var(--athlete-text-label)]'>{t('activeTitle')}</h3>
        {state.status === 'loading' && <p role='status'>{t('loading')}</p>}
        {state.status === 'unknown' && <div><p role='status'>{t('unknown')}</p>{retry}</div>}
        {state.status === 'error' && <div><p role='alert'>{t('error')}</p>{retry}</div>}
        {state.status === 'denied' && <p role='status'>{t('denied')}</p>}
        {state.status === 'verified' && (
          !state.active ? <p role='status'>{t('empty')}</p> :
            <article className='min-w-0 space-y-2 rounded-lg border p-3'>
              <div className='flex flex-wrap items-baseline justify-between gap-2'>
                <h4 className='font-semibold'>{t(state.active.conditionCode)}</h4>
                {readLabel(state.active)}
              </div>
              <p className='text-muted-foreground'><time dateTime={state.active.observedOn}>{state.active.observedOn}</time></p>
              <div className='flex flex-wrap items-center gap-x-4 gap-y-2'>
                {account(state.active)}
                {mark(state.active)}
              </div>
            </article>
        )}
      </section>
      {history && state.status !== 'denied' && (
        <section aria-label={t('historyTitle')} aria-busy={history.status === 'loading' || loadingMore} className='space-y-3 border-t pt-4'>
          <h3 className='font-semibold text-[length:var(--athlete-text-label)]'>{t('historyTitle')}</h3>
          <p className='text-muted-foreground'>{t('historyExplanation')}</p>
          {(history.status === 'loading' || history.status === 'idle') && <p role='status'>{t('historyLoading')}</p>}
          {history.status === 'denied' && <p role='status'>{t('denied')}</p>}
          {history.status === 'error' && (
            <div>
              <p role='alert'>{t('historyError')}</p>
              {onRetryHistory && <button type='button' disabled={marking} onClick={onRetryHistory} className={`mt-3 ${buttonClass}`}>{t('retry')}</button>}
            </div>
          )}
          {history.status === 'loaded' && (
            <>
              {history.episodes.length === 0 ? <p role='status'>{t('historyEmpty')}</p> : (
                <ul className='space-y-2'>
                  {history.episodes.map(episode => (
                    <li key={episode.id} className='min-w-0 space-y-2 rounded-lg border p-3'>
                      <div className='flex flex-wrap items-baseline justify-between gap-2'>
                        <h4 className='font-semibold'>{t('historicalCondition', { condition: t(episode.conditionCode) })}</h4>
                        {readLabel(episode)}
                      </div>
                      <p className='text-muted-foreground'>{t(episode.resolutionReason)}</p>
                      <p className='text-muted-foreground'>
                        <time dateTime={episode.resolvedAt}>{formatDateTime24Hour(episode.resolvedAt, regional)}</time>
                      </p>
                      <div className='flex flex-wrap items-center gap-x-4 gap-y-2'>
                        {account(episode)}
                        {mark(episode)}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {history.nextCursor && onLoadMore && (
                <button type='button' disabled={loadingMore || marking} onClick={onLoadMore} className={buttonClass}>{t('loadMore')}</button>
              )}
              {loadingMore && <p role='status'>{t('historyLoading')}</p>}
            </>
          )}
        </section>
      )}
      {markError && <p role='alert'>{t('markError')}</p>}
      {state.status === 'verified' && <span className='sr-only' role='status'>{t('bellCount', { count: state.unreadCount })}</span>}
    </div>
  )
}
