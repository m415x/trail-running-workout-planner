import {
  projectAthletePlanRealStats,
  type AthletePlanRealStats,
  projectAthleteStatsDetails,
  projectAthleteStatsSummary,
  type AthleteStatsDetails,
  type AthleteStatsProjectionInput,
  type AthleteStatsSummary,
} from '@/lib/athlete-stats/athlete-stats-projections'

export interface AthleteStatsSubject {
  readonly athleteId: string
  readonly teamId: string
}

export type AthleteStatsReadRequest = {
  readonly startDate: string
  readonly endDate: string
  readonly view: 'summary' | 'details'
}

export interface AthleteStatsReadDependencies {
  readonly resolveCurrentAthlete: () => Promise<AthleteStatsSubject | null>
  readonly loadProjectionInput: (
    subject: AthleteStatsSubject,
    period: { readonly startDate: string; readonly endDate: string },
  ) => Promise<AthleteStatsProjectionInput>
}

export type AthleteStatsReadResult =
  | { readonly status: 'loaded'; readonly data: AthleteStatsSummary | AthleteStatsDetails }
  | { readonly status: 'denied' }
  | { readonly status: 'error'; readonly code: 'invalid_period' | 'stats_read_failed' }

/**
 * Application read boundary for Athlete Stats. The caller supplies only a
 * period/view; athlete and team scope are resolved server-side.
 */
export async function readCurrentAthleteStats(
  request: AthleteStatsReadRequest,
  dependencies: AthleteStatsReadDependencies,
): Promise<AthleteStatsReadResult> {
  if (request.startDate > request.endDate) {
    return { status: 'error', code: 'invalid_period' }
  }

  try {
    const subject = await dependencies.resolveCurrentAthlete()
    if (!subject) return { status: 'denied' }

    const input = await dependencies.loadProjectionInput(subject, {
      startDate: request.startDate,
      endDate: request.endDate,
    })

    return {
      status: 'loaded',
      data: request.view === 'summary'
        ? projectAthleteStatsSummary(input)
        : projectAthleteStatsDetails(input),
    }
  } catch {
    return { status: 'error', code: 'stats_read_failed' }
  }
}

export type AthletePlanRealStatsRequest = { readonly period: 'week' | 'four-weeks' }
export interface AthletePlanRealStatsDependencies {
  readonly resolveCurrentAthlete: () => Promise<AthleteStatsSubject | null>
  readonly today: () => string
  readonly loadComparison: (
    subject: AthleteStatsSubject,
    window: import('@/types/training/plan-real-comparison.types').PlanRealComparisonWindow,
    cutoff: string,
    includeSeries: boolean,
  ) => Promise<{ success: boolean; data: import('@/types/training/plan-real-comparison.types').AthletePlanRealComparison | null }>
}
export type AthletePlanRealStatsResult =
  | { readonly status: 'loaded'; readonly data: AthletePlanRealStats }
  | { readonly status: 'denied' }
  | { readonly status: 'error'; readonly code: 'stats_read_failed' }

/** Server-owned subject and date; only a bounded presentation period is accepted. */
export async function readCurrentAthletePlanRealStats(
  request: AthletePlanRealStatsRequest,
  dependencies: AthletePlanRealStatsDependencies,
): Promise<AthletePlanRealStatsResult> {
  try {
    if (!request || typeof request !== 'object') return { status: 'error', code: 'stats_read_failed' }
    // Reject arbitrary subject selection even when a caller bypasses static typing.
    if ('athleteId' in request || 'teamId' in request) return { status: 'denied' }
    if (request.period !== 'week' && request.period !== 'four-weeks') return { status: 'error', code: 'stats_read_failed' }
    const subject = await dependencies.resolveCurrentAthlete()
    if (!subject) return { status: 'denied' }
    const cutoff = dependencies.today()
    const monday = new Date(cutoff + 'T00:00:00Z')
    if (!Number.isFinite(monday.getTime()) || monday.toISOString().slice(0, 10) !== cutoff) return { status: 'error', code: 'stats_read_failed' }
    monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7)
    const sunday = new Date(monday)
    sunday.setUTCDate(sunday.getUTCDate() + 6)
    const window = { kind: 'week' as const, startDate: monday.toISOString().slice(0, 10), endDate: sunday.toISOString().slice(0, 10) }
    const includeSeries = request.period === 'four-weeks'
    const result = await dependencies.loadComparison(subject, window, cutoff, includeSeries)
    if (!result.success || !result.data) return { status: 'error', code: 'stats_read_failed' }
    const data = result.data
    if (data.athleteId !== subject.athleteId || data.teamId !== subject.teamId) return { status: 'denied' }
    if (!data.weeklySummary || data.weeklySummary.cutoffDate !== cutoff
      || data.window.kind !== window.kind || data.window.startDate !== window.startDate || data.window.endDate !== window.endDate) {
      return { status: 'error', code: 'stats_read_failed' }
    }
    const weeks = includeSeries ? data.weeklySeries : [{
      startDate: window.startDate, endDate: window.endDate, ...data.weeklySummary,
    }]
    if (!weeks || weeks.length !== (includeSeries ? 4 : 1)) return { status: 'error', code: 'stats_read_failed' }
    for (const [index, week] of weeks.entries()) {
      const start = new Date(monday)
      start.setUTCDate(start.getUTCDate() - 7 * (weeks.length - 1 - index))
      const end = new Date(start)
      end.setUTCDate(end.getUTCDate() + 6)
      if (week.startDate !== start.toISOString().slice(0, 10)
        || week.endDate !== end.toISOString().slice(0, 10)
        || week.cutoffDate !== (index === weeks.length - 1 ? cutoff : week.endDate)) {
        return { status: 'error', code: 'stats_read_failed' }
      }
    }
    return { status: 'loaded', data: projectAthletePlanRealStats(weeks) }
  } catch {
    return { status: 'error', code: 'stats_read_failed' }
  }
}
