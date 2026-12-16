'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'

import type {
  AthletePlanRealComparison,
  PlanRealMetricOperand,
  PlanRealMetricUnit,
} from '@/types'
import type { WeeklyPlanRealAmount, WeeklyPlanRealSummary, WeeklyPlanRealSeriesWeek } from '@/types/training/plan-real-comparison.types'
import { cn } from '@/lib/utils'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@ui/accordion'
import { Badge } from '@ui/badge'
import { buttonVariants } from '@ui/button'
import { Card } from '@ui/card'

interface PlanRealComparisonProps {
  comparison: AthletePlanRealComparison
  locale: string
  weekHref: string
  monthHref: string
  seriesHref?: string
}

const stateStyles = {
  matched: 'border-emerald-500/40 text-emerald-700 dark:text-emerald-300',
  deviation: 'border-amber-500/40 text-amber-700 dark:text-amber-300',
  known_not_completed: 'border-destructive/40 text-destructive',
  unplanned_realized: 'border-violet-500/40 text-violet-700 dark:text-violet-300',
  unknown: 'text-muted-foreground',
} as const

function formatUnit(unit: PlanRealMetricUnit, locale: string) {
  const labels: Record<PlanRealMetricUnit, string> = locale === 'en'
    ? {
        km: 'km',
        min: 'min',
        m: 'm',
        bpm: 'bpm',
        rpe: 'RPE',
        hr_zone: 'HR zone',
        reference_percent: '% of reference',
      }
    : {
        km: 'km',
        min: 'min',
        m: 'm',
        bpm: 'ppm',
        rpe: 'RPE',
        hr_zone: 'Zona FC',
        reference_percent: '% de referencia',
      }

  return labels[unit]
}

function formatOperand(
  operand: PlanRealMetricOperand,
  locale: string,
  unknownLabel: string,
) {
  if (operand.state === 'unknown') return unknownLabel
  const value = typeof operand.value === 'number'
    ? new Intl.NumberFormat(locale === 'en' ? 'en-US' : 'es-AR', {
        maximumFractionDigits: 2,
      }).format(operand.value)
    : operand.value
  return `${value} ${formatUnit(operand.unit, locale)}`
}

function formatDelta(value: number | null, unit: PlanRealMetricUnit | null, locale: string) {
  if (value === null || unit === null) return '—'
  const formatted = new Intl.NumberFormat(locale === 'en' ? 'en-US' : 'es-AR', {
    maximumFractionDigits: 2,
    signDisplay: 'always',
  }).format(value)
  return `${formatted} ${formatUnit(unit, locale)}`
}

function WeeklySummary({ summary, locale }: { summary: WeeklyPlanRealSummary; locale: string }) {
  const en = locale === 'en'
  const t = useTranslations('PlanRealComparison.weekly')
  function format(amount: WeeklyPlanRealAmount) {
    if (amount.value === null) return amount.state === 'empty' ? t('empty') : t('unknown')
    const number = new Intl.NumberFormat(en ? 'en-US' : 'es-AR', { maximumFractionDigits: 2 }).format(amount.value)
    return amount.state === 'incomplete' ? number + ' · ' + t('incomplete') : number
  }
  const rows = [['plannedToCutoff', t('planned')], ['realizedToCutoff', t('realized')], ['plannedFullWeek', t('full')], ['linkedRealized', t('linked')], ['freeRealized', t('free')]] as const
  return (
    <section aria-label={t('title')} className='mb-4 space-y-3 rounded-lg border p-3'>
      <h4 className='font-semibold'>{t('title')}</h4>
      <p className='text-sm'>{t('cutoff')}: {summary.cutoffDate}</p>
      <table className='w-full table-fixed break-words text-sm'>
        <thead><tr><th scope='col' className='w-2/5'></th><th scope='col'>{t('distance')}</th><th scope='col'>{t('gain')}</th></tr></thead>
        <tbody>{rows.map(([key, label]) => <tr key={key} className='border-t'><th scope='row' className='py-2 text-left font-normal'>{label}</th><td className='p-1 text-center'>{format(summary.distanceKm[key])}</td><td className='p-1 text-center'>{format(summary.elevationGainM[key])}</td></tr>)}</tbody>
      </table>
      <p className='text-sm text-muted-foreground'>{t('note')}</p>
    </section>
  )
}

/** Two independent metric scales, with a textual equivalent for every bar. */
function FourWeekSeries({ weeks, locale }: { weeks: readonly WeeklyPlanRealSeriesWeek[]; locale: string }) {
  const t = useTranslations('PlanRealComparison')
  const number = new Intl.NumberFormat(locale === 'en' ? 'en-US' : 'es-AR', { maximumFractionDigits: 2 })
  const format = (amount: WeeklyPlanRealAmount) => amount.value === null
    ? t(amount.state === 'empty' ? 'weekly.empty' : 'weekly.unknown')
    : number.format(amount.value) + (amount.state === 'incomplete' ? ' · ' + t('weekly.incomplete') : '')
  const keys = ['plannedToCutoff', 'realizedToCutoff', 'plannedFullWeek', 'linkedRealized', 'freeRealized'] as const
  const labels = ['planned', 'realized', 'full', 'linked', 'free'] as const
  return (
    <section aria-label={t('series.title')} className='mb-4 space-y-6 rounded-lg border p-3'>
      <h4 className='font-semibold'>{t('series.title')}</h4>
      {(['distanceKm', 'elevationGainM'] as const).map(metric => {
        const label = t(metric === 'distanceKm' ? 'weekly.distance' : 'weekly.gain')
        const max = Math.max(1, ...weeks.flatMap(w => [w[metric].plannedToCutoff.value ?? 0, w[metric].realizedToCutoff.value ?? 0]))
        return (
          <div key={metric} className='space-y-3'>
            <h5 className='font-medium'>{label}</h5>
            <svg viewBox='0 0 320 126' className='w-full max-w-2xl text-foreground' aria-hidden='true'>
              <line x1='8' x2='312' y1='100' y2='100' stroke='currentColor' strokeOpacity='.4' />
              {weeks.map((week, i) => (
                <g key={week.startDate}>
                  {(['plannedToCutoff', 'realizedToCutoff'] as const).map((key, j) => {
                    const amount = week[metric][key]
                    if (amount.value === null) return null
                    const height = amount.value / max * 80
                    const x = 16 + i * 76 + j * 25
                    return <g key={key}>
                      {amount.value === 0 ? <circle cx={x + 10} cy='100' r='2' fill='currentColor' /> : <rect x={x} y={100 - height} width='20' height={height} fill={j === 0 ? 'currentColor' : 'none'} stroke='currentColor' strokeDasharray={amount.state === 'incomplete' ? '3 2' : undefined} />}
                      {amount.state === 'incomplete' && <text x={x + 10} y={Math.max(10, 96 - height)} textAnchor='middle' fontSize='10' fill='currentColor'>*</text>}
                    </g>
                  })}
                  <text x={39 + i * 76} y='116' textAnchor='middle' fontSize='9' fill='currentColor'>{week.startDate.slice(5)}</text>
                </g>
              ))}
            </svg>
            <p className='text-xs text-muted-foreground'>{t('series.legend')}</p>
            <div className='space-y-2'>
              {weeks.map(week => (
                <table key={week.startDate} className='w-full table-fixed break-words text-sm'>
                  <caption className='text-left font-medium'>{week.startDate} – {week.endDate}{week.cutoffDate !== week.endDate && <> · {t('series.partial')} · {t('weekly.cutoff')}: {week.cutoffDate}</>}</caption>
                  <tbody>{keys.map((key, i) => <tr key={key} className='border-b'><th scope='row' className='w-1/2 py-1 text-left font-normal'>{t(`weekly.${labels[i]}`)}</th><td className='p-1 text-right'>{format(week[metric][key])}</td></tr>)}</tbody>
                </table>
              ))}
            </div>
          </div>
        )
      })}
      <p className='text-sm text-muted-foreground'>{t('weekly.note')}</p>
    </section>
  )
}

export function PlanRealComparison({
  comparison,
  locale,
  weekHref,
  monthHref,
  seriesHref,
}: PlanRealComparisonProps) {
  const t = useTranslations('PlanRealComparison')
  const plannedItems = comparison.items.filter(item => item.kind === 'planned_session')
  const unplannedItems = comparison.items.filter(item => item.kind === 'unplanned_realized')
  const stateCounts = {
    matched: plannedItems.filter(item => item.state === 'matched').length,
    deviation: plannedItems.filter(item => item.state === 'deviation').length,
    known_not_completed: plannedItems.filter(item => item.state === 'known_not_completed').length,
    unknown: plannedItems.filter(item => item.state === 'unknown').length,
  }

  return (
    <Card className='py-0'>
      <Accordion className='w-full'>
        <AccordionItem value='plan-real-comparison' className='border-none'>
          <AccordionTrigger className='px-6 py-5 hover:no-underline'>
            <div className='min-w-0 space-y-3 pr-4'>
              <div>
                <h3 className='text-base font-semibold'>{t('title')}</h3>
                <p className='mt-1 text-sm font-normal text-muted-foreground'>{t('description')}</p>
              </div>
              <div className='flex flex-wrap gap-1.5'>
                {(['matched', 'deviation', 'known_not_completed', 'unknown'] as const).map(state => (
                  stateCounts[state] > 0 && (
                    <Badge key={state} variant='outline' className={cn('font-normal', stateStyles[state])}>
                      {stateCounts[state]} · {t(`state.${state}`)}
                    </Badge>
                  )
                ))}
                {unplannedItems.length > 0 && (
                  <Badge variant='outline' className={cn('font-normal', stateStyles.unplanned_realized)}>
                    {unplannedItems.length} · {t('state.unplanned_realized')}
                  </Badge>
                )}
              </div>
            </div>
          </AccordionTrigger>

          <AccordionContent className='px-6 pb-6 [&_a]:no-underline'>
            <div className='mb-4 flex flex-wrap justify-end gap-2'>
              <Link
                href={weekHref}
                className={buttonVariants({
                  variant: comparison.window.kind === 'week' && !comparison.weeklySeries ? 'default' : 'outline',
                  size: 'sm',
                })}
              >
                {t('window.week')}
              </Link>
              <Link
                href={monthHref}
                className={buttonVariants({
                  variant: comparison.window.kind === 'month' ? 'default' : 'outline',
                  size: 'sm',
                })}
              >
                {t('window.month')}
              </Link>
              {seriesHref && <Link href={seriesHref} aria-current={comparison.weeklySeries ? 'page' : undefined} className={buttonVariants({ variant: comparison.weeklySeries ? 'default' : 'outline', size: 'sm' })}>{t('window.fourWeeks')}</Link>}
            </div>

            {comparison.weeklySeries && <FourWeekSeries weeks={comparison.weeklySeries} locale={locale} />}
            {comparison.weeklySeries && <h4 className='mb-2 font-medium'>{t('series.detail')}</h4>}
            {comparison.weeklySummary && !comparison.weeklySeries && <WeeklySummary summary={comparison.weeklySummary} locale={locale} />}
            <div className='space-y-4'>
              {comparison.planningLimitations.length > 0 && (
                <div role='alert' className='rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm'>
                  {t('planningLimitations', { count: comparison.planningLimitations.length })}
                </div>
              )}

              {plannedItems.length === 0 && unplannedItems.length === 0 ? (
                <p className='rounded-lg border border-dashed p-4 text-sm text-muted-foreground'>
                  {t('empty')}
                </p>
              ) : (
                <div className='space-y-3'>
                  {plannedItems.map(item => (
                    <article key={item.sessionId} className='rounded-lg border p-4'>
                      <div className='flex flex-wrap items-start justify-between gap-3'>
                        <div>
                          <p className='font-medium'>{item.sessionTitle}</p>
                          <p className='text-sm text-muted-foreground'>{item.date}</p>
                        </div>
                        <Badge variant='outline' className={stateStyles[item.state]}>
                          {t(`state.${item.state}`)}
                        </Badge>
                      </div>

                      <div className='mt-4 grid gap-2 md:grid-cols-2'>
                        {item.metrics.map(metric => {
                          const evaluation = metric.evaluation
                          const unit = evaluation.planned.unit ?? evaluation.realized.unit
                          return (
                            <div key={metric.name} className='rounded-md bg-muted/40 p-3 text-sm'>
                              <div className='flex items-center justify-between gap-2'>
                                <p className='font-medium'>{t(`metric.${metric.name}`)}</p>
                                <span className={cn(
                                  'text-xs',
                                  evaluation.state === 'deviation' && 'text-amber-700 dark:text-amber-300',
                                  evaluation.state === 'not_evaluated' && 'text-muted-foreground',
                                )}>
                                  {t(`evaluation.${evaluation.state}`)}
                                </span>
                              </div>
                              <dl className='mt-2 grid grid-cols-3 gap-2 text-xs'>
                                <div>
                                  <dt className='text-muted-foreground'>{t('planned')}</dt>
                                  <dd className='mt-0.5 font-medium'>
                                    {formatOperand(evaluation.planned, locale, t('unknown'))}
                                  </dd>
                                </div>
                                <div>
                                  <dt className='text-muted-foreground'>{t('realized')}</dt>
                                  <dd className='mt-0.5 font-medium'>
                                    {formatOperand(evaluation.realized, locale, t('unknown'))}
                                  </dd>
                                </div>
                                <div>
                                  <dt className='text-muted-foreground'>{t('difference')}</dt>
                                  <dd className='mt-0.5 font-medium'>
                                    {formatDelta(evaluation.absoluteDelta, unit, locale)}
                                  </dd>
                                </div>
                              </dl>
                            </div>
                          )
                        })}
                      </div>
                    </article>
                  ))}

                  {unplannedItems.map(item => (
                    <article key={item.realized.recordId} className='rounded-lg border border-violet-500/30 p-4'>
                      <div className='flex flex-wrap items-center justify-between gap-3'>
                        <div>
                          <p className='font-medium'>{t('unplannedTitle')}</p>
                          <p className='text-sm text-muted-foreground'>{item.date}</p>
                        </div>
                        <Badge variant='outline' className={stateStyles.unplanned_realized}>
                          {t('state.unplanned_realized')}
                        </Badge>
                      </div>
                      <p className='mt-2 text-sm text-muted-foreground'>{t('unplannedDescription')}</p>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </Card>
  )
}
