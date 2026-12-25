'use client'

import type { CurrentAthleteData } from '@/app/actions/dashboard-actions'
import { useLocale, useTranslations } from 'next-intl'
import { resolveApplicationRegionalContext } from '@/lib/regionalization/application-regional-context'
import { Avatar, AvatarFallback, AvatarImage } from '@ui/avatar'
import { AthleteNotificationBell, AthleteNotificationCenterContent } from '@/features/notifications/components/AthleteNotificationCenter'
import type { useAthleteNotificationCenter } from '@/features/notifications/hooks/useAthleteNotificationCenter'
import { useHomeHeader } from '@workouts/hooks/useHomeHeader'
import { cn } from '@/lib/utils'
import { ThemeToggleButton } from '@/components/ui/custom/buttons'
import { buildAthleteGroupCode } from '@/lib/athlete-group-helpers'

export function HomeHeader({
  team,
  athlete,
  notifications,
}: {
  team: NonNullable<CurrentAthleteData['athleteProfile']['team']>
  athlete: CurrentAthleteData['athleteProfile']
  notifications?: ReturnType<typeof useAthleteNotificationCenter>
}) {
  const locale = useLocale()
  const t = useTranslations('Workouts.home')
  const language = locale === 'en' ? 'en' : 'es'
  const { presentationLocale } = resolveApplicationRegionalContext({ language })
  const { today } = useHomeHeader(presentationLocale)
  const fullName = [athlete.firstName, athlete.lastName].filter(Boolean).join(' ').trim()
  const displayName = athlete.nickName?.trim() || fullName || '—'
  const initials = [athlete.firstName?.charAt(0), athlete.lastName?.charAt(0)].filter(Boolean).join('').toUpperCase() || '—'
  const groupCode = athlete.group ? buildAthleteGroupCode(athlete.group) : '--'

  return (
    <div className='flex items-center justify-between'>
      <div className='flex min-w-0 items-center gap-3 text-left outline-none'>
        {/* Avatar con borde activo primario */}
        <div className='relative'>
          <Avatar className='size-14 rounded-full border-3 border-primary shadow-lg'>
            {/* Imagen para modo claro */}
            <AvatarImage
              src={team.avatarLight ?? undefined}
              alt={team.name}
              className='border-image-light object-cover dark:hidden'
            />

            {/* Imagen para modo oscuro */}
            <AvatarImage
              src={team.avatarDark ?? undefined}
              alt={team.name}
              className='border-image-dark object-cover hidden dark:block'
            />
            <AvatarFallback className='font-semibold text-foreground text-xs'>{initials}</AvatarFallback>
          </Avatar>
          <button
            type='button'
            className={cn(
              'font-mono text-[10px] font-bold absolute bottom-0 right-0 size-5 flex items-center',
              'justify-center rounded-full bg-background text-foreground hover:bg-primary/90 transition-transform',
              'hover:text-background active:scale-95 shadow-md cursor-pointer border border-background',
            )}
            title={t('viewTeam')}
          >
            {groupCode}
          </button>
        </div>

        <div className='flex min-w-0 flex-col justify-center break-words'>
          {/* Info del Atleta */}
          <h1 className='font-heading text-[length:var(--athlete-text-heading)] font-bold leading-tight tracking-tight text-foreground'>
            {t('greeting', { name: displayName })}
          </h1>

          {/* Fecha de hoy en formato largo */}
          <p className='text-muted-foreground text-[length:var(--athlete-text-caption)] font-normal font-sans'>{today}</p>
        </div>
      </div>

      {/* Controles del lado derecho */}
      <div className='flex shrink-0 items-center gap-2'>
        <ThemeToggleButton aria-label={t('toggleTheme')} className='text-muted-foreground' />

        {notifications && (
          <AthleteNotificationBell state={notifications.state} open={notifications.open} onOpenChange={notifications.onOpenChange}>
            <AthleteNotificationCenterContent state={notifications.state} locale={language}
              history={notifications.history} onRead={notifications.onRead} onRetry={notifications.onRetry}
              onLoadMore={notifications.onLoadMore} onRetryHistory={notifications.onRetryHistory}
              marking={notifications.marking} markError={notifications.markError} loadingMore={notifications.loadingMore} />
          </AthleteNotificationBell>
        )}
      </div>
    </div>
  )
}
