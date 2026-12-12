import { deduplicateRealizedTrainingRecords, hasAuthoritativeSessionLink } from '@/lib/readiness/realized-training'
import type { RealizedTrainingRecord } from '@/types/training/readiness.types'
import type { PlannedSessionComparisonInput } from '@/lib/realized-training/plan-real-comparison'
import type { PlanRealComparisonWindow, PlanRealPlanningResolutionLimitation, WeeklyPlanRealSummary, WeeklyPlanRealAmount } from '@/types/training/plan-real-comparison.types'

type Metric = 'distanceKm' | 'elevationGainM'

function amount(values: readonly (number | null)[], limited = false): WeeklyPlanRealAmount {
  const known = values.filter((value): value is number => value !== null && Number.isFinite(value) && value >= 0)
  if (!known.length) return { state: values.length || limited ? 'unknown' : 'empty', value: null }
  return { state: limited || known.length !== values.length ? 'incomplete' : 'known', value: known.reduce((sum, value) => sum + value, 0) }
}

export function buildWeeklyPlanRealSummary(input: {
  window: PlanRealComparisonWindow
  cutoff: string
  plannedSessions: readonly PlannedSessionComparisonInput[]
  records: readonly RealizedTrainingRecord[]
  eligibleSessionIds: ReadonlySet<string>
  planningLimitations: readonly PlanRealPlanningResolutionLimitation[]
}): WeeklyPlanRealSummary {
  const { window, cutoff } = input
  const through = (date: string) => date >= window.startDate && date <= cutoff
  const planned = input.plannedSessions.filter(s => through(s.date))
  const valid = input.records.filter(r => r.sessionId === null || (input.eligibleSessionIds.has(r.sessionId) && hasAuthoritativeSessionLink(r)))
  const dedup = deduplicateRealizedTrainingRecords(valid)
  const counts = new Map<string, number>()
  for (const r of dedup.records) if (r.sessionId !== null) counts.set(r.sessionId, (counts.get(r.sessionId) ?? 0) + 1)
  const observed = dedup.records.filter(r => through(r.date))
  const ambiguous = new Set(dedup.ambiguousRecordIds)
  const linked = observed.filter(r => r.sessionId !== null)
  const free = observed.filter(r => r.sessionId === null)
  const missing = planned.some(s => !linked.some(r => r.sessionId === s.sessionId && r.status === 'missed' || r.sessionId === s.sessionId && (r.status === 'completed' || r.status === 'partial')))
  const limited = input.planningLimitations.some(l => through(l.date))
  function metric(name: Metric) {
    const prescribed = (s: PlannedSessionComparisonInput) => {
      const op = s.metrics[name]
      return op.state === 'known' && typeof op.value === 'number' ? op.value : null
    }
    const values = (records: readonly RealizedTrainingRecord[]) => records.filter(r => r.status !== 'missed').map(r => {
      const metric = r.metrics[name]
      return (r.status === 'completed' || r.status === 'partial') && !ambiguous.has(r.id) && (r.sessionId === null || counts.get(r.sessionId) === 1) && metric.state === 'known' ? metric.value : null
    })
    const linkedValues = values(linked)
    const freeValues = values(free)
    return {
      plannedToCutoff: amount(planned.map(prescribed), limited),
      plannedFullWeek: amount(input.plannedSessions.map(prescribed), input.planningLimitations.some(l => l.date >= window.startDate && l.date <= window.endDate)),
      realizedToCutoff: amount([...linkedValues, ...freeValues], missing || limited),
      linkedRealized: amount(linkedValues, missing || limited),
      freeRealized: amount(freeValues),
    }
  }
  return { cutoffDate: cutoff, distanceKm: metric('distanceKm'), elevationGainM: metric('elevationGainM') }
}
