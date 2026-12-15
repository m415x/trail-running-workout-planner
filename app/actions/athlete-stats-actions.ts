'use server'

import { createH5bSelfNextServerContext } from '@/lib/authorization/h5b-self-next-server'
import { createExternalIdentityLookup } from '@/lib/auth/external-identity-lookup'
import { readEptSessionAccessState } from '@/lib/auth/ept-session-access'
import { requireAuthenticatedEptAction } from '@/lib/auth/require-authenticated-action'
import { createSupabaseServerClient } from '@/lib/auth/supabase-server'
import { loadAthleteRaceRegistrations } from '@/lib/athlete-stats/athlete-race-registration-source'
import { createAthleteStatsAction } from '@/lib/athlete-stats/athlete-stats-action'
import { createAthleteStatsProductionSources } from '@/lib/athlete-stats/athlete-stats-production-wiring'
import { loadAthleteStatsProjectionInput } from '@/lib/athlete-stats/athlete-stats-source-adapter'
import { readCurrentAthletePlanRealStats, type AthletePlanRealStatsRequest, type AthleteStatsReadRequest } from '@/lib/athlete-stats/athlete-stats-read-service'
import { getSelfAthletePlanRealComparison } from '@/lib/athlete-stats/athlete-stats-self-comparison'
import { resolveApplicationRegionalContext } from '@/lib/regionalization/application-regional-context'

const productionSources = createAthleteStatsProductionSources()

async function resolveCurrentAthleteStatsSubject() {
  const supabase = await createSupabaseServerClient()
  const lookup = createExternalIdentityLookup()
  const access = await requireAuthenticatedEptAction({
    readAccess: () => readEptSessionAccessState(supabase.auth, lookup),
  })
  const self = await createH5bSelfNextServerContext().resolve(access, {
    at: new Date().toISOString(),
    capability: 'stats.self.read',
  })
  return self.status === 'resolved'
    ? { athleteId: self.athleteProfileId, teamId: self.teamId }
    : null
}

const readStats = createAthleteStatsAction({
  resolveCurrentAthlete: resolveCurrentAthleteStatsSubject,
  loadProjectionInput: (subject, period) => (
    loadAthleteStatsProjectionInput(subject, period, productionSources)
  ),
})

/** Athlete-facing Stats boundary. Subject identity is always resolved server-side. */
export async function getCurrentAthleteStatsAction(request: AthleteStatsReadRequest) {
  return readStats(request)
}

/** Athlete-facing race registration/history boundary. Identity stays server-owned. */
export async function getCurrentAthleteRaceRegistrationsAction({
  today,
}: {
  today: string
}) {
  try {
    const subject = await resolveCurrentAthleteStatsSubject()
    if (!subject) return { status: 'denied' as const }
    const data = loadAthleteRaceRegistrations(subject, today)
    return { status: 'loaded' as const, data }
  } catch {
    return { status: 'error' as const }
  }
}

/** Read-only Athlete Stats comparison. H5B resolves the subject on every request. */
export async function getCurrentAthletePlanRealStatsAction(request: AthletePlanRealStatsRequest) {
  return readCurrentAthletePlanRealStats(request, {
    resolveCurrentAthlete: resolveCurrentAthleteStatsSubject,
    today: () => new Intl.DateTimeFormat('en-CA', {
      timeZone: resolveApplicationRegionalContext({ language: 'es' }).timeZone,
      year: 'numeric', month: '2-digit', day: '2-digit',
    }).format(new Date()),
    loadComparison: (subject, window, cutoff, includeSeries) =>
      getSelfAthletePlanRealComparison(subject.athleteId, subject.teamId, window, cutoff, includeSeries),
  })
}
