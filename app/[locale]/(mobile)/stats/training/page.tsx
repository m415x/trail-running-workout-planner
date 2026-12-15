import { ArrowLeft, Route } from 'lucide-react'
import { getLocale, getTranslations } from 'next-intl/server'

import { getCurrentAthletePlanRealStatsAction, getCurrentAthleteStatsAction } from '@/app/actions/athlete-stats-actions'
import { Link } from '@/i18n/routing'
import type { AthletePlanRealAmount, AthletePlanRealWeek, AthleteStatsDetails } from '@/lib/athlete-stats/athlete-stats-projections'
import { athleteStatsSummaryPeriod } from '@/lib/athlete-stats/athlete-stats-summary-period'

async function PlanRealStats({ weeks, period }: { weeks: readonly AthletePlanRealWeek[]; period: 'week' | 'four-weeks' }) {
  const t = await getTranslations('stats.planReal')
  const locale = await getLocale()
  const number = new Intl.NumberFormat(locale === 'en' ? 'en-US' : 'es-AR', { maximumFractionDigits: 2 })
  const format = (amount: AthletePlanRealAmount) => amount.value === null
    ? t(amount.state === 'empty' ? 'empty' : 'unknown')
    : number.format(amount.value) + (amount.state === 'incomplete' ? ' · ' + t('incomplete') : '')
  const rows = [
    ['plannedToCutoff', 'planned'], ['realizedToCutoff', 'realized'],
    ['plannedFullWeek', 'full'], ['linkedRealized', 'linked'], ['freeRealized', 'free'],
  ] as const
  return <section className='mt-4 min-w-0 space-y-4 rounded-2xl border bg-card p-4'>
    <h2 className='font-heading text-lg font-bold'>{t('title')}</h2>
    <nav aria-label={t('title')} className='flex flex-wrap gap-2 text-sm'>
      {(['week', 'four-weeks'] as const).map(p => <Link key={p} href={`/stats/training?comparison=${p}`} aria-current={period === p ? 'page' : undefined} className={`rounded-lg border px-3 py-2 focus-visible:outline-2 focus-visible:outline-offset-2 ${period === p ? 'bg-primary text-primary-foreground font-semibold' : ''}`}>{t(p === 'week' ? 'week' : 'fourWeeks')}</Link>)}
    </nav>
    <p className='text-sm'>{t('cutoff')}: {weeks[weeks.length - 1].cutoffDate}</p>
    {(['distanceKm', 'elevationGainM'] as const).map(metric => {
      const title = t(metric === 'distanceKm' ? 'distance' : 'gain')
      const max = Math.max(1, ...weeks.flatMap(w => [w[metric].plannedToCutoff.value ?? 0, w[metric].realizedToCutoff.value ?? 0]))
      return <div key={metric} className='min-w-0 space-y-3'>
        <h3 className='font-semibold'>{title}</h3>
        {period === 'four-weeks' && <>
          <svg viewBox='0 0 320 132' className='w-full max-w-lg text-foreground' aria-hidden='true'>
            {[0, 0.5, 1].map(f => <g key={f}><line x1='45' x2='315' y1={105 - f * 88} y2={105 - f * 88} stroke='currentColor' strokeOpacity='.2'/><text x='40' y={108 - f * 88} fontSize='9' textAnchor='end' fill='currentColor'>{number.format(max * f)}</text></g>)}
            {weeks.map((w, i) => <g key={w.startDate}>
              {(['plannedToCutoff', 'realizedToCutoff'] as const).map((key, j) => {
                const a = w[metric][key]
                if (a.value === null) return null
                const height = a.value / max * 88
                const x = 49 + i * 67 + j * 23
                return <g key={key}>
                  {a.value === 0 ? <circle cx={x + 9} cy='105' r='2' fill='currentColor'/> : <rect x={x} y={105 - height} width='18' height={height} fill={j === 0 ? 'currentColor' : 'none'} stroke='currentColor' strokeDasharray={a.state === 'incomplete' ? '3 2' : undefined}/>}
                  {a.state === 'incomplete' && <text x={x + 9} y={Math.max(9, 101 - height)} textAnchor='middle' fontSize='10' fill='currentColor'>*</text>}
                </g>
              })}
              <text x={69 + i * 67} y='122' textAnchor='middle' fontSize='10' fill='currentColor'>{w.startDate.slice(5)}</text>
            </g>)}
          </svg>
          <p className='text-xs text-muted-foreground'>{t('chartNote')}</p>
        </>}
        {weeks.map(w => <table key={w.startDate} className='w-full table-fixed break-words text-sm'>
          <caption className='text-left font-medium'>{title} · {w.startDate} – {w.endDate}{w.cutoffDate !== w.endDate && <> · {t('partial')} ({w.cutoffDate})</>}</caption>
          <tbody>{rows.map(([key, label]) => <tr key={key} className='border-b'><th scope='row' className='w-1/2 py-1 text-left font-normal'>{t(label)}</th><td className='py-1 pl-2 text-right'>{format(w[metric][key])}</td></tr>)}</tbody>
        </table>)}
      </div>
    })}
    <p className='text-sm text-muted-foreground'>{t('note')}</p>
  </section>
}

export default async function TrainingStatsPage({ searchParams }: { searchParams: Promise<{ comparison?: string }> }) {
  const t = await getTranslations('stats')
  const period = athleteStatsSummaryPeriod()
  const result = await getCurrentAthleteStatsAction({ ...period, view: 'details' })
  if (result.status === 'denied') return <p role='alert' className='mx-auto max-w-5xl p-6 text-sm text-muted-foreground'>{t('summary.denied')}</p>
  if (result.status !== 'loaded' || !('series' in result.data.training)) return <p className='mx-auto max-w-5xl p-6 text-sm text-muted-foreground'>{t('trainingError')}</p>

  const comparisonPeriod = (await searchParams).comparison === 'four-weeks' ? 'four-weeks' : 'week'
  const comparison = await getCurrentAthletePlanRealStatsAction({ period: comparisonPeriod })
  const { training } = result.data
  const comparisonText = (comparison: AthleteStatsDetails['training']['distance']['comparison']) => {
    if (comparison.state !== 'available') return t('trainingDetail.noComparison')
    const sign = comparison.absoluteDelta > 0 ? '+' : ''
    return t('trainingDetail.previousDelta', { delta: `${sign}${comparison.absoluteDelta}` })
  }
  const metrics = [
    [t('trainingDetail.distance'), training.distance, 'km'],
    [t('trainingDetail.duration'), training.duration, 'min'],
    [t('trainingDetail.elevation'), training.elevation, 'm'],
    [t('trainingDetail.sessions'), training.frequency, t('trainingDetail.sessionsUnit')],
  ] as const

  return <section className='mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 lg:py-8'>
    <Link href='/stats' className='mb-5 inline-flex items-center gap-2 text-sm font-semibold text-primary'><ArrowLeft className='size-4' />{t('backToStats')}</Link>
    <header className='mb-6'><Route className='mb-2 size-5' /><h1 className='font-heading text-2xl font-bold sm:text-3xl'>{t('training')}</h1><p className='mt-1 text-sm text-muted-foreground'>{result.data.period.startDate} — {result.data.period.endDate}</p></header>
    <div className='grid grid-cols-2 gap-3 sm:grid-cols-4'>{metrics.map(([label, metric, unit]) => <article key={label} className='rounded-2xl border bg-card p-4'><p className='text-xs text-muted-foreground'>{label}</p><p className='mt-1 text-xl font-bold'>{metric.value === null ? t('noData') : `${metric.value} ${metric.value === 1 && unit === t('trainingDetail.sessionsUnit') ? t('trainingDetail.session') : unit}`}</p><p className='mt-2 text-xs text-muted-foreground'>{comparisonText(metric.comparison)}</p></article>)}</div>
    {comparison.status === 'loaded' ? <PlanRealStats weeks={comparison.data.weeks} period={comparisonPeriod} /> : <p role='alert' className='mt-4 text-sm text-muted-foreground'>{comparison.status === 'denied' ? t('summary.denied') : t('planReal.error')}</p>}
    <article className='mt-4 rounded-2xl border bg-card p-5'><h2 className='font-heading text-lg font-bold'>{t('trainingDetail.activityRecorded')}</h2>{training.series.length === 0 ? <p className='mt-3 text-sm text-muted-foreground'>{t('trainingDetail.noActivity')}</p> : <div className='mt-4 space-y-3'>{training.series.map(point => <div key={point.date} className='grid grid-cols-2 gap-2 rounded-xl bg-muted/50 p-3 text-sm sm:grid-cols-5'><strong>{point.date}</strong><span>{point.sessions} {point.sessions === 1 ? t('trainingDetail.session') : t('trainingDetail.sessionsUnit')}</span><span>{point.distanceKm === null ? `${t('trainingDetail.distance')} —` : `${point.distanceKm} km`}</span><span>{point.durationMin === null ? `${t('trainingDetail.duration')} —` : `${point.durationMin} min`}</span><span>{point.elevationGainM === null ? `${t('trainingDetail.elevation')} —` : `${point.elevationGainM} m`}</span></div>)}</div>}</article>
  </section>
}
