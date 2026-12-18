'use client'

import { CheckCircle2, HeartPulse, MapPin, Mountain, Timer, MessageSquare } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { ScrollArea } from '@ui/scroll-area'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@ui/dialog'
import { PrimaryInput } from '@ui/custom/inputs'
import type { ManualRealizedTrainingClientInput, WorkoutProps } from '@/types'
import { PrimaryFilledButton, GlassOutlineButton } from '@ui/custom/buttons'
import { SelfAssessment } from '@workouts/components/SelfAssessment'
import { useAthleteTypography } from '@/components/layout/MobileShell'
import type { GpxDraft } from '@/lib/realized-training/gpx-client'
import type { GpxMetricProvenanceMap } from '@/lib/realized-training/gpx-metric-acceptance'
import { GPX_METRICS } from '@/lib/realized-training/gpx-dialog-selection'
import { useLogWorkoutDialog } from '@workouts/hooks/useLogWorkoutDialog'

export type LogWorkoutSaveOutcome = boolean | 'blocked_for_prior_debt' | 'economic_evidence_unavailable' | 'revision_conflict'

export interface LogWorkoutDialogProps {
  isOpen?: boolean
  onClose: () => void
  workout?: WorkoutProps | null
  dateStr?: string
  initialInput?: ManualRealizedTrainingClientInput | null
  metricProvenance?: GpxMetricProvenanceMap
  onSave?: (loggedData: ManualRealizedTrainingClientInput, gpx?: GpxDraft) => Promise<LogWorkoutSaveOutcome>
}

export function LogWorkoutDialog({
  isOpen,
  onClose,
  workout,
  dateStr,
  initialInput,
  onSave,
  metricProvenance,
}: LogWorkoutDialogProps) {
  const { preference } = useAthleteTypography()
  const t = useTranslations('Workouts')
  const {
    distance,
    timeMin,
    timeHr,
    timeSec,
    gain,
    avgHr,
    peakHr,
    assessment,
    athleteNotes,
    isSaving,
    setDistance,
    setTimeHr,
    handleMinutesChange,
    setTimeSec,
    setGain,
    setAvgHr,
    setPeakHr,
    setAssessment,
    setAthleteNotes,
    handleSave,
    performedLocal,
    setPerformedLocal,
    saveError,
    resetForm,
    gpx, selected, gpxBusy, gpxError, loadGpx, selectGpx, clearGpx,
  } = useLogWorkoutDialog({ isOpen, onClose, workout, dateStr, initialInput, onSave })

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open && !isSaving) onClose() }}>
      <DialogContent data-athlete-typography={preference} data-athlete-log-dialog className='athlete-typography w-[calc(100vw-2rem)] max-w-[calc(100vw-2rem)] sm:w-[min(40rem,calc(100vw-3rem))] sm:max-w-[min(40rem,calc(100vw-3rem))] min-w-0 rounded-3xl p-4 bg-card border-border/80 h-[min(75dvh,40rem)] max-h-[calc(100dvh-2rem)] flex flex-col overflow-hidden gap-0'>

        <DialogHeader className='text-left pb-3 border-b border-border/40 shrink-0'>
          <DialogTitle className='font-heading font-bold text-[length:var(--athlete-text-title)] text-foreground flex items-center gap-2'>
            <CheckCircle2 size={20} className='text-primary' />
            {t('dialog.title')}
          </DialogTitle>
          <p className='text-[length:var(--athlete-text-caption)] text-muted-foreground p-0'>
            {dateStr ?? '—'}{workout?.title ? <> &bull; {workout.title}</> : null}
          </p>
        </DialogHeader>

        <ScrollArea className='flex-1 min-h-0 w-full'>
          <div className='min-w-0 space-y-4 pt-4 pb-1 px-0.5'>
            <label htmlFor='performedAt' className='block space-y-1 text-[length:var(--athlete-text-body-compact)]'>
              <span>{t('dialog.performedAt')}</span>
              <PrimaryInput className='text-[length:var(--athlete-text-body-compact)]' id='performedAt' type='datetime-local' step='1' required value={performedLocal}
                disabled={isSaving} onChange={(event) => setPerformedLocal(event.target.value)} />
              <span className='text-muted-foreground'>{t('dialog.localTimeHint')}</span>
            </label>
            {saveError && <p role='alert' className='text-[length:var(--athlete-text-body-compact)] text-destructive'>{t(`dialog.${saveError}`)}</p>}
            <section className='space-y-2 rounded-xl border p-3' aria-label={t('gpx.title')}>
              <label className='block text-sm font-semibold' htmlFor='activityGpx'>{t('gpx.title')}</label>
              <input id='activityGpx' type='file' accept='.gpx,application/gpx+xml' disabled={isSaving || gpxBusy}
                onChange={event => { void loadGpx(event.target.files?.[0]); event.target.value = '' }} className='block w-full text-sm' />
              <p className='text-xs text-muted-foreground'>{t('gpx.hint')}</p>
              {gpxBusy && <p role='status'>{t('gpx.loading')}</p>}
              {gpxError && <p role='alert' className='text-destructive'>{t('gpx.error')}</p>}
              {gpx && <>
                <p className='text-xs'>{t('gpx.select')}</p>
                {GPX_METRICS.map(name => {
                  const candidate = gpx.analysis.metrics[name]
                  return <label key={name} className='flex items-start gap-2 text-sm'>
                    <input type='checkbox' checked={selected.includes(name)} disabled={isSaving || candidate.state !== 'available'} onChange={event => selectGpx(name, event.target.checked)} />
                    <span>{t('gpx.metrics.' + name)}: {candidate.state === 'available' ? new Intl.NumberFormat(undefined, { maximumFractionDigits: 4 }).format(candidate.value) + (candidate.coverage === 'partial' ? ' · ' + t('gpx.partial') : '') : t('gpx.states.' + candidate.state)}</span>
                  </label>
                })}
                <p className='text-xs text-muted-foreground'>{t('gpx.elevationWarning')}</p>
                <button type='button' disabled={isSaving} onClick={clearGpx} className='text-sm underline'>{t('gpx.remove')}</button>
              </>}
              {metricProvenance && GPX_METRICS.some(name => metricProvenance[name]) && <div className='text-xs text-muted-foreground'>
                {GPX_METRICS.filter(name => metricProvenance[name]).map(name => <p key={name}>{t('gpx.metrics.' + name)}: {t('gpx.source')} · {metricProvenance[name]?.algorithmVersion}{metricProvenance[name]?.coverage === 'partial' ? ' · ' + t('gpx.partial') : ''}</p>)}
              </div>}
            </section>
            <div className='grid min-w-0 grid-cols-1 gap-2.5 sm:grid-cols-2'>
              <div className='space-y-1'>
                <label htmlFor='distance' className='text-[length:var(--athlete-text-caption)] font-sans font-semibold text-muted-foreground uppercase flex items-center gap-1'>
                  <MapPin size={11} /> {t('dialog.distance')}
                </label>
                <PrimaryInput className='text-[length:var(--athlete-text-body-compact)]' id='distance'
                  type='text'
                  inputMode='decimal'
                  placeholder={workout?.distance != null ? String(workout.distance) : '0.00'}
                  value={distance}
                  onChange={(e) => setDistance(e.target.value)}
                />
              </div>

              <div className='space-y-1'>
                <label className='text-[length:var(--athlete-text-caption)] font-sans font-semibold text-muted-foreground uppercase flex items-center gap-1 pl-1'>
                  <Timer size={11} /> {t('dialog.time')}
                </label>

                <div className='grid min-w-0 grid-cols-3 gap-1.5'>
                  <label htmlFor='durationHours' className='sr-only'>{t('dialog.durationHours')}</label>
                  <PrimaryInput className='text-[length:var(--athlete-text-body-compact)]' id='durationHours' type='number' min='0' placeholder='0' value={timeHr} onChange={(e) => setTimeHr(e.target.value)} />
                  <label htmlFor='durationMinutes' className='sr-only'>{t('dialog.durationMinutes')}</label>
                  <PrimaryInput className='text-[length:var(--athlete-text-body-compact)]' id='durationMinutes' type='number' min='0' placeholder='0' value={timeMin} onChange={(e) => handleMinutesChange(e.target.value)} />
                  <label htmlFor='durationSeconds' className='sr-only'>{t('dialog.durationSeconds')}</label>
                  <PrimaryInput
                    id='durationSeconds'
                    type='number'
                    min='0'
                    max='59'
                    placeholder='0'
                    value={timeSec}
                    onChange={(e) => setTimeSec(e.target.value)}
                  />
                </div>
              </div>

              <div className='space-y-1'>
                <label htmlFor='elevationGain' className='text-[length:var(--athlete-text-caption)] font-sans font-semibold text-muted-foreground uppercase flex items-center gap-1'>
                  <Mountain size={11} /> {t('dialog.elevation')}
                </label>
                <PrimaryInput className='text-[length:var(--athlete-text-body-compact)]' id='elevationGain'
                  type='text'
                  inputMode='numeric'
                  placeholder={workout?.gain != null ? String(workout.gain) : '0'}
                  value={gain}
                  onChange={(e) => setGain(e.target.value)}
                />
              </div>

              <div className='space-y-1'>
                <label htmlFor='averageHeartRate' className='text-[length:var(--athlete-text-caption)] font-sans font-semibold text-muted-foreground uppercase flex items-center gap-1'>
                  <HeartPulse size={11} /> {t('dialog.heartRate')}
                </label>
                <PrimaryInput className='text-[length:var(--athlete-text-body-compact)]' id='averageHeartRate'
                  type='text'
                  inputMode='numeric'
                  placeholder='—'
                  value={avgHr}
                  onChange={(e) => setAvgHr(e.target.value)}
                />
              </div>
              <div className='space-y-1'>
                <label htmlFor='peakHeartRate' className='text-[length:var(--athlete-text-caption)] font-sans font-semibold text-muted-foreground uppercase flex items-center gap-1'>
                  <HeartPulse size={11} /> {t('dialog.peakHeartRate')}
                </label>
                <PrimaryInput className='text-[length:var(--athlete-text-body-compact)]' id='peakHeartRate' type='text' inputMode='numeric' placeholder='—' value={peakHr} onChange={(e) => setPeakHr(e.target.value)} />
                <p className='text-muted-foreground text-xs'>{t('dialog.peakHeartRateHint')}</p>
              </div>
            </div>

            <SelfAssessment value={assessment} onChange={setAssessment} />

            <div className='space-y-1'>
              <label className='text-[length:var(--athlete-text-caption)] font-sans font-semibold text-muted-foreground uppercase flex items-center gap-1'>
                <MessageSquare size={11} /> {t('dialog.notes')}
              </label>
              <textarea
                rows={3}
                placeholder={t('dialog.notesPlaceholder')}
                value={athleteNotes}
                onChange={(e) => setAthleteNotes(e.target.value)}
                className='bg-background rounded-xl p-3 border border-border w-full text-[length:var(--athlete-text-body-compact)] text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-primary transition-all resize-none'
              />
            </div>
          </div>
        </ScrollArea>

        <DialogFooter className='grid min-w-0 grid-cols-1 sm:grid-cols-3 gap-2 py-3.5 border-t border-border/40 bg-card shrink-0 mt-0'>
          <GlassOutlineButton className='min-w-0 w-full whitespace-normal text-center text-[length:var(--athlete-text-body-compact)]' onClick={resetForm} disabled={isSaving}>{t('dialog.clear')}</GlassOutlineButton>
          <GlassOutlineButton onClick={onClose} className='min-w-0 w-full whitespace-normal text-center text-[length:var(--athlete-text-body-compact)]' disabled={isSaving}>
            {t('dialog.cancel')}
          </GlassOutlineButton>
          <PrimaryFilledButton onClick={() => void handleSave()} className='min-w-0 w-full whitespace-normal text-center text-[length:var(--athlete-text-body-compact)]' disabled={isSaving || gpxBusy}>
            {t('dialog.save')}
          </PrimaryFilledButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
