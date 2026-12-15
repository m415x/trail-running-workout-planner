import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import * as stats from '@/lib/athlete-stats/athlete-stats-read-service'
import { createH5bSelfContextBoundary } from '@/lib/authorization/h5b-self-context'
import type { WeeklyPlanRealMetric, WeeklyPlanRealSeriesWeek, AthletePlanRealComparison } from '@/types/training/plan-real-comparison.types'

const at = '2026-12-15T12:00:00.000Z'
const cutoff = '2026-12-15'
const scope = { athleteId: 'own-athlete', teamId: 'own-team' }
const metric: WeeklyPlanRealMetric = {
  plannedToCutoff: { state: 'known', value: 14 },
  realizedToCutoff: { state: 'incomplete', value: 8.5 },
  plannedFullWeek: { state: 'known', value: 101 },
  linkedRealized: { state: 'unknown', value: null },
  freeRealized: { state: 'known', value: 8.5 },
}
const gain: WeeklyPlanRealMetric = {
  plannedToCutoff: { state: 'known', value: 810 },
  realizedToCutoff: { state: 'incomplete', value: 0 },
  plannedFullWeek: { state: 'known', value: 2970 },
  linkedRealized: { state: 'unknown', value: null },
  freeRealized: { state: 'known', value: 0 },
}
const empty: WeeklyPlanRealMetric = {
  plannedToCutoff: { state: 'empty', value: null },
  realizedToCutoff: { state: 'empty', value: null },
  plannedFullWeek: { state: 'empty', value: null },
  linkedRealized: { state: 'empty', value: null },
  freeRealized: { state: 'empty', value: null },
}
const weeks: WeeklyPlanRealSeriesWeek[] = [
  { startDate: '2026-11-23', endDate: '2026-11-29', cutoffDate: '2026-11-29', distanceKm: empty, elevationGainM: empty },
  { startDate: '2026-11-30', endDate: '2026-12-06', cutoffDate: '2026-12-06', distanceKm: empty, elevationGainM: empty },
  { startDate: '2026-12-07', endDate: '2026-12-13', cutoffDate: '2026-12-13', distanceKm: empty, elevationGainM: empty },
  { startDate: '2026-12-14', endDate: '2026-12-20', cutoffDate: cutoff, distanceKm: metric, elevationGainM: gain },
]
const neutral: AthletePlanRealComparison = {
  ...scope, window: { kind: 'week', startDate: '2026-12-14', endDate: '2026-12-20' },
  items: [], planningLimitations: [{ date: cutoff, status: 'conflict', reason: 'group-history', conflictingIds: ['PRIVATE-CONFLICT'] }],
  weeklySummary: { cutoffDate: cutoff, distanceKm: metric, elevationGainM: gain },
  weeklySeries: weeks,
}
type Request = { period: 'week' | 'four-weeks' }
type Dependencies = {
  resolveCurrentAthlete: () => Promise<typeof scope | null>
  today: () => string
  loadComparison: (subject: typeof scope, window: AthletePlanRealComparison['window'], cutoff: string, includeSeries: boolean) => Promise<{success: boolean; data: AthletePlanRealComparison | null}>
}
type Result = { status: string; data?: { weeks: readonly WeeklyPlanRealSeriesWeek[] } }
function reader() {
  const read = (stats as unknown as { readCurrentAthletePlanRealStats?: (request: Request, deps: Dependencies) => Promise<Result> }).readCurrentAthletePlanRealStats
  assert.equal(typeof read, 'function', 'KAN-890 requires a dedicated Athlete Stats read boundary for neutral plan-real')
  return read!
}
function authorized(profiles: { id: string; teamId: string; userId: string }[]) {
  const boundary = createH5bSelfContextBoundary({
    resolveActiveTeam: async () => ({ status: 'resolved', teamId: scope.teamId }),
    loadMemberships: async () => [{ userId: 'user-a', teamId: scope.teamId, preset: 'athlete', effectiveFrom: '2026-01-01T00:00:00.000Z', effectiveUntil: null, isActive: true }],
    loadAthleteProfiles: async () => profiles,
  })
  return async () => {
    const result = await boundary.resolve({ status: 'authenticated', userId: 'user-a' }, { at, capability: 'stats.self.read' })
    return result.status === 'resolved' ? { athleteId: result.athleteProfileId, teamId: result.teamId } : null
  }
}
const own = { id: scope.athleteId, teamId: scope.teamId, userId: 'user-a' }

test('KAN-890 authorized Athlete receives exact neutral week and longitudinal operands, explicitly allowlisted', async () => {
  const read = reader()
  const calls: unknown[] = []
  const contaminated = {
    ...neutral, privateCoachNote: 'PRIVATE-NOTE', readiness: 'PRIVATE-READINESS',
    weeklySeries: weeks.map(w => ({ ...w, internalId: 'PRIVATE-WEEK', distanceKm: { ...w.distanceKm, privateScore: 'PRIVATE-SCORE', plannedToCutoff: { ...w.distanceKm.plannedToCutoff, reason: 'PRIVATE-REASON' } } })),
  }
  const deps: Dependencies = {
    resolveCurrentAthlete: authorized([own]), today: () => cutoff,
    loadComparison: async (subject, window, end, includeSeries) => {
      calls.push({ subject, window, end, includeSeries })
      return { success: true, data: contaminated }
    },
  }
  const weekly = await read({ period: 'week' }, deps)
  const longitudinal = await read({ period: 'four-weeks' }, deps)
  assert.equal(weekly.status, 'loaded')
  assert.equal(longitudinal.status, 'loaded')
  assert.deepEqual(weekly.data?.weeks, [weeks[3]])
  assert.deepEqual(longitudinal.data?.weeks, weeks)
  assert.doesNotMatch(JSON.stringify([weekly, longitudinal]), /PRIVATE-|own-athlete|own-team/)
  assert.deepEqual(calls, [false, true].map(includeSeries => ({ subject: scope, window: neutral.window, end: cutoff, includeSeries })))
})

test('KAN-890 cross-Athlete and cross-Team requests deny without loading or disclosing evidence', async () => {
  const read = reader()
  let loads = 0
  const deps: Dependencies = { resolveCurrentAthlete: authorized([own]), today: () => cutoff, loadComparison: async () => { loads++; return { success: true, data: neutral } } }
  for (const request of [{ period: 'week', athleteId: 'other-athlete' }, { period: 'four-weeks', teamId: 'other-team' }] as const) {
    assert.deepEqual(await read(request, deps), { status: 'denied' })
  }
  for (const profile of [{ ...own, teamId: 'other-team' }, { ...own, userId: 'other-user' }]) {
    assert.deepEqual(await read({ period: 'week' }, { ...deps, resolveCurrentAthlete: authorized([profile]) }), { status: 'denied' })
  }
  assert.equal(loads, 0)
})

test('KAN-890 technical failure is distinct from loaded empty or unknown evidence', async () => {
  const read = reader()
  const deps: Dependencies = { resolveCurrentAthlete: authorized([own]), today: () => cutoff, loadComparison: async () => ({ success: false, data: null }) }
  const result = await read({ period: 'week' }, deps)
  assert.equal(result.status, 'error')
  assert.equal(result.data, undefined)
  assert.equal((await read({ period: 'week' }, { ...deps, loadComparison: async () => { throw new Error('private database failure') } })).status, 'error')
})

test('KAN-890 existing Athlete Training route consumes authorized Athlete Stats action, not Coach model', () => {
  const action = readFileSync('app/actions/athlete-stats-actions.ts', 'utf8')
  const route = readFileSync('app/[locale]/(mobile)/stats/training/page.tsx', 'utf8')
  const self = readFileSync('lib/athlete-stats/athlete-stats-self-comparison.ts', 'utf8')
  assert.match(action, /stats\.self\.read/)
  assert.match(action, /getCurrentAthletePlanRealStatsAction/)
  assert.match(route, /getCurrentAthletePlanRealStatsAction/)
  assert.doesNotMatch(route, /getAthletePlanRealComparisonAction|AthletePlanRealComparison/)
  assert.match(self, /readEffectivePlanRealComparison/)
  assert.match(self, /weeklyCutoffDate/)
  assert.match(self, /includeFourWeekSeries/)
})
