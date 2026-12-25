'use client'

import type { ReactNode } from 'react'
import { Bell, X } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { useOptionalAthleteTypography } from '@/context/AthleteTypographyContext'
import type { NotificationCenterState } from '@/lib/notifications/notification-contract'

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

export function AthleteNotificationCenterContent({ state, locale, onRead, onRetry, marking = false, markError = false }: {
  state: NotificationCenterState
  locale: 'es' | 'en'
  onRead(id: string): void
  onRetry(): void
  marking?: boolean
  markError?: boolean
}) {
  const t = useTranslations('Notifications')
  const retry = <button type='button' onClick={onRetry} className='mt-3 min-h-11 rounded-md border px-3 font-medium focus-visible:outline-2'>{t('retry')}</button>
  return (
    <section className='min-w-0 space-y-3 px-4 pb-6 text-[length:var(--athlete-text-body-compact)]' aria-label={t('activeTitle')}>
      {state.status === 'loading' && <p role='status'>{t('loading')}</p>}
      {state.status === 'unknown' && <div role='status'><p>{t('unknown')}</p>{retry}</div>}
      {state.status === 'error' && <div role='alert'><p>{t('error')}</p>{retry}</div>}
      {state.status === 'denied' && <div role='status'><p>{t('denied')}</p>{retry}</div>}
      {state.status === 'verified' && (
        !state.active ? <p role='status'>{t('empty')}</p> :
          <article className='min-w-0 space-y-2 rounded-lg border p-3'>
            <div className='flex flex-wrap items-baseline justify-between gap-2'>
              <h3 className='font-semibold'>{t(state.active.conditionCode)}</h3>
              <span className='text-muted-foreground'>{t(state.active.readAt ? 'read' : 'unread')}</span>
            </div>
            <p className='text-muted-foreground'><time dateTime={state.active.observedOn}>{state.active.observedOn}</time></p>
            <div className='flex flex-wrap items-center gap-x-4 gap-y-2'>
              <a href={locale === 'en' ? '/en/profile' : '/profile'} className='inline-flex min-h-11 items-center underline underline-offset-4 focus-visible:outline-2'>{t('account')}</a>
              {!state.active.readAt && <button type='button' disabled={marking} onClick={() => onRead(state.active!.id)}
                className='min-h-11 rounded-md border px-3 focus-visible:outline-2 disabled:opacity-60'>{t('markRead')}</button>}
            </div>
            {markError && <p role='alert'>{t('markError')}</p>}
          </article>
      )}
    </section>
  )
}
