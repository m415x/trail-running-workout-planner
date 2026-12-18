'use client'

import { useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { CheckCircleIcon, CoffeeIcon, PlusCircleIcon } from '@phosphor-icons/react'
import type { ManualRealizedTrainingClientInput, RealizedTrainingRecord, WorkoutCardProps } from '@/types'
import { saveRealizedGpx, type GpxDraft } from '@/lib/realized-training/gpx-client'
import { correctManualRealizedTrainingAction, createManualRealizedTrainingAction, getManualFreeRealizedStateAction } from '@/app/actions/realized-training-actions'
import { getCurrentISODateInTimeZone } from '@/lib/date-time/current-calendar-date'
import { APPLICATION_REGIONAL_FALLBACKS } from '@/lib/regionalization/application-regional-context'
import { CustomCard, CustomCardInside } from '@ui/custom/card-containers'
import { CardHeader } from '@ui/custom/section-header'
import { StatPill, ZonePill } from '@ui/custom/pills'
import { PrimaryFilledButton, GlassFilledButton } from '@ui/custom/buttons'
import { LogWorkoutDialog, type LogWorkoutSaveOutcome } from '@workouts/components/LogWorkoutDialog'
import { WeatherPillStrip } from '@workouts/components/WeatherPillStrip'
import { AthleteVerticalPrescription } from '@/features/athlete-planning/components/AthleteVerticalPrescription'
import { useWorkoutCard } from '@workouts/hooks/useWorkoutCard'

interface BaseWorkoutCardProps extends WorkoutCardProps {
  cardClassName?: string
  showSubtitle?: boolean
  actionButtonLabel?: string
  onRealizedTrainingSaved?: (record: RealizedTrainingRecord) => void
}

export function BaseWorkoutCard({
  workout,
  date,
  TrackData,
  cardClassName,
  showSubtitle = true,
  actionButtonLabel,
  onRealizedTrainingSaved,
}: BaseWorkoutCardProps) {
  const t = useTranslations('Workouts')
  const common = useTranslations('Common')
  const shouldPrioritizeTerrainEffort = workout.type === 'Trail' || workout.type === 'Hills' || (TrackData?.maxGradePct ?? 0) > 0
  const {
    WorkoutIcon,
    headerTitle,
    dateLabel,
    isLogOpen,
    weather,
    isLoadingWeather,
    isPast,
    isFuture,
    isLogged,
    isCaptureReady,
    captureUiState,
    canEditLoggedWorkout,
    editableCaptureInput,
    metricProvenance,
    stats,
    zoneInfo,
    bpmRange,
    executionGuidance,
    openLogDialog,
    closeLogDialog,
    handleSaveSession,
  } = useWorkoutCard({ workout, date, TrackData, onRealizedTrainingSaved })

  const visibleStats = shouldPrioritizeTerrainEffort
    ? stats.filter((stat) => stat.kind !== 'pace' && stat.kind !== 'speed')
    : stats

  return (
    <>
      <CustomCard className={cardClassName}>
        <CardHeader title={headerTitle} icon={WorkoutIcon}>
          <span className='font-mono text-muted-foreground text-[length:var(--athlete-text-caption)]'>{dateLabel}</span>
        </CardHeader>

        <CustomCardInside className='flex items-center'>
          <div className='flex-1'>
            <div className='flex items-baseline gap-1.5'>
              <span className='font-heading font-black text-foreground leading-none text-[length:var(--athlete-text-display)] tracking-tight'>
                {workout.distance}
              </span>
              <span className='font-heading text-[length:var(--athlete-text-title)] font-semibold text-muted-foreground'>km</span>
            </div>
            {showSubtitle && workout.title && <p className='text-muted-foreground text-[length:var(--athlete-text-caption)] mt-1'>{workout.title}</p>}
          </div>

          <ZonePill zoneInfo={zoneInfo} bpmRange={bpmRange} />
        </CustomCardInside>

        {!isPast && <WeatherPillStrip weather={weather} isLoading={isLoadingWeather} />}

        <div className='grid grid-cols-3 gap-2'>
          {visibleStats.map(({ icon: Icon, label, value, unit }) => (
            <StatPill key={label} icon={Icon} label={label} value={value} unit={unit} />
          ))}
        </div>

        {executionGuidance.quality?.status === 'available' && !shouldPrioritizeTerrainEffort && (
          <CustomCardInside className='space-y-1 text-[length:var(--athlete-text-body-compact)]'>
            <p className='font-medium text-foreground'>{executionGuidance.quality.intensityPercentage}% · {executionGuidance.quality.paceLabel}</p>
            <p className='text-muted-foreground'>{executionGuidance.quality.averageSpeedKmh} km/h</p>
          </CustomCardInside>
        )}

        {workout.vertical && <AthleteVerticalPrescription vertical={workout.vertical} />}

        {workout.notes && (
          <CustomCardInside className='bg-linear-to-t from-secondary/10 to-secondary/1 border-secondary/20'>
            <p className='font-bold uppercase tracking-wider mb-1.5 text-[length:var(--athlete-text-caption)] text-secondary'>{t('card.coachNote')}</p>
            <p className='text-foreground/80 text-[length:var(--athlete-text-body-compact)] leading-relaxed'>{workout.notes}</p>
          </CustomCardInside>
        )}

        {(captureUiState.status === 'loading' || captureUiState.status === 'denied' || captureUiState.status === 'error') && (
          <p
            role={captureUiState.status === 'loading' ? 'status' : 'alert'}
            className='text-[length:var(--athlete-text-body-compact)] text-muted-foreground'
          >
            {t(`captureState.${captureUiState.status}`)}
          </p>
        )}

        {!isFuture && (
          <>
            {isLogged ? (
              <GlassFilledButton
                disabled={!canEditLoggedWorkout}
                onClick={canEditLoggedWorkout ? openLogDialog : undefined}
                className='rounded-xl text-[length:var(--athlete-text-body-compact)] active:scale-98'
              >
                <CheckCircleIcon />
                <span>{canEditLoggedWorkout ? common('edit') : t('card.logged')}</span>
              </GlassFilledButton>
            ) : (
              <PrimaryFilledButton disabled={!isCaptureReady} onClick={openLogDialog} className='rounded-xl text-[length:var(--athlete-text-body-compact)] active:scale-98'>
                <CheckCircleIcon />
                <span>{actionButtonLabel ?? t('card.logWorkoutButton')}</span>
              </PrimaryFilledButton>
            )}
          </>
        )}
      </CustomCard>

      <LogWorkoutDialog
        key={workout?.id ?? date}
        isOpen={isLogOpen}
        onClose={closeLogDialog}
        workout={workout}
        dateStr={date}
        initialInput={editableCaptureInput}
        metricProvenance={metricProvenance}
        onSave={handleSaveSession}
      />
    </>
  )
}

export function TodayWorkoutCard(props: BaseWorkoutCardProps) {
  return <BaseWorkoutCard {...props} />
}

export function RaceCard(props: BaseWorkoutCardProps) {
  return (
    <BaseWorkoutCard
      {...props}
      cardClassName='bg-emerald-500/10 border-emerald-500/20'
      showSubtitle={false}
    />
  )
}

interface RestCardProps {
  date?: string
  isPlannedDay?: boolean
  hasFreeWorkouts?: boolean
  onRealizedTrainingSaved?: (record: RealizedTrainingRecord) => void
}

/**
 * Rest days can still contain realized training. A free capture is persisted with
 * no Session/Workout link, so it contributes to athlete load/readiness without
 * being misrepresented as compliance with an official session.
 */
export function RestCard({ date, isPlannedDay = false, hasFreeWorkouts = false, onRealizedTrainingSaved }: RestCardProps = {}) {
  const t = useTranslations('Workouts')
  const [isLogOpen, setIsLogOpen] = useState(false)
  const today = getCurrentISODateInTimeZone(APPLICATION_REGIONAL_FALLBACKS.timeZone)
  const isFuture = Boolean(date && date > today)

  const handleSaveFreeWorkout = async (input: ManualRealizedTrainingClientInput, gpx?: GpxDraft) => {
    const result = gpx ? await saveRealizedGpx(gpx, { capture: { ...input, sessionId: null, workoutId: null }, target: { kind: 'create' } }) : await createManualRealizedTrainingAction({
      ...input,
      sessionId: null,
      workoutId: null,
    })
    if (!result.success) {
      if (result.error === 'blocked_for_prior_debt') return 'blocked_for_prior_debt' as const
      if (result.error === 'economic_evidence_unavailable') return 'economic_evidence_unavailable' as const
      return false
    }
    onRealizedTrainingSaved?.(result.data)
    return true
  }

  if (isPlannedDay && (!date || isFuture)) return null

  return (
    <>
      <CustomCard className='items-center py-6'>
        {!isPlannedDay && <>
          <CoffeeIcon className='text-muted-foreground' size={22} />
          <p className='font-heading font-semibold text-foreground text-[length:var(--athlete-text-title)] mt-1'>{t('types.Rest')}</p>
          <p className='text-[length:var(--athlete-text-body-compact)] text-muted-foreground mt-0.5 font-sans'>{t('card.restMessage')}</p>
        </>}
        {date && !isFuture && (
          <PrimaryFilledButton onClick={() => setIsLogOpen(true)} className='rounded-xl text-[length:var(--athlete-text-body-compact)] mt-3 active:scale-98'>
            <PlusCircleIcon />
            <span>{t(hasFreeWorkouts || isPlannedDay ? 'card.logAnotherWorkout' : 'card.logWorkoutButton')}</span>
          </PrimaryFilledButton>
        )}
      </CustomCard>

      <LogWorkoutDialog
        key={`free-${date ?? 'undated'}`}
        isOpen={isLogOpen}
        onClose={() => setIsLogOpen(false)}
        workout={null}
        dateStr={date}
        onSave={handleSaveFreeWorkout}
      />
    </>
  )
}

// One independent record card per WorkoutLog identity; never infer a Session
// from its day, GPX values, or the presence of another record.
type FreeEditState = Extract<Awaited<ReturnType<typeof getManualFreeRealizedStateAction>>, { success: true }>['data']

export function FreeRealizedWorkoutCard({ record, onRealizedTrainingSaved }: {
  record: RealizedTrainingRecord
  onRealizedTrainingSaved?: (record: RealizedTrainingRecord) => void
}) {
  const t = useTranslations('Workouts')
  const common = useTranslations('Common')
  const locale = useLocale()
  const [edit, setEdit] = useState<FreeEditState | null>(null)
  const [loading, setLoading] = useState(false)
  const [readError, setReadError] = useState<'denied' | 'error' | null>(null)
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })
  const performed = record.performedAt ? new Date(record.performedAt) : null
  const timeLabel = performed && Number.isFinite(performed.getTime()) ? new Intl.DateTimeFormat(locale, { timeStyle: 'medium' }).format(performed) : '—'
  const summary = [
    { label: t('gpx.metrics.distanceKm'), metric: record.metrics.distanceKm },
    { label: t('gpx.metrics.durationMin'), metric: record.metrics.durationMin },
    { label: t('gpx.metrics.elevationGainM'), metric: record.metrics.elevationGainM },
    { label: t('gpx.metrics.avgHrBpm'), metric: record.metrics.avgHrBpm },
    { label: t('gpx.metrics.peakHrBpm'), metric: record.metrics.peakHrBpm },
  ]
  const open = async () => {
    setLoading(true)
    setReadError(null)
    try {
      const result = await getManualFreeRealizedStateAction(record.id)
      if (result.success) setEdit(result.data)
      else setReadError(result.status)
    } catch {
      setReadError('error')
    } finally {
      setLoading(false)
    }
  }
  const save = async (input: ManualRealizedTrainingClientInput, gpx?: GpxDraft): Promise<LogWorkoutSaveOutcome> => {
    if (!edit) return false
    const capture = { ...input, sessionId: null, workoutId: null }
    const result = gpx
      ? await saveRealizedGpx(gpx, { capture, target: { kind: 'correct', workoutLogId: record.id, expectedRevision: edit.revision } })
      : await correctManualRealizedTrainingAction({ workoutLogId: record.id, expectedRevision: edit.revision, reason: null, replacement: capture })
    if (!result.success) {
      if (result.error === 'blocked_for_prior_debt' || result.error === 'economic_evidence_unavailable' || result.error === 'revision_conflict') return result.error
      return false
    }
    onRealizedTrainingSaved?.(result.data)
    return true
  }
  return (
    <>
      <CustomCard>
        <CardHeader title={t('card.freeWorkout')} icon={CheckCircleIcon}>
          <span className='font-mono text-muted-foreground text-xs'>
            {timeLabel}
          </span>
        </CardHeader>
        <dl className='grid grid-cols-2 gap-2 sm:grid-cols-3'>
          {summary.map(({ label, metric }) => (
            <div key={label} className='min-w-0 rounded-lg bg-background p-2'>
              <dt className='text-muted-foreground text-xs'>{label}</dt>
              <dd className='font-semibold break-words'>{metric?.state === 'known' ? number.format(metric.value) : '—'}</dd>
            </div>
          ))}
        </dl>
        {record.provenance.source === 'manual' && (
          <GlassFilledButton disabled={loading} onClick={() => void open()} className='rounded-xl'>
            {loading ? t('captureState.loading') : common('edit')}
          </GlassFilledButton>
        )}
        {readError && <p role='alert' className='text-sm text-muted-foreground'>{t(readError === 'denied' ? 'card.freeReadDenied' : 'captureState.error')}</p>}
      </CustomCard>
      {edit && <LogWorkoutDialog
        key={record.id}
        isOpen
        onClose={() => setEdit(null)}
        workout={null}
        dateStr={record.date}
        initialInput={edit.editableInput}
        metricProvenance={edit.metricProvenance}
        onSave={save}
      />}
    </>
  )
}
