import type { RequireAuthenticatedActionResult } from '@/lib/auth/require-authenticated-action'
import type { ManualRealizedTrainingClientInput } from '@/types/training/realized-training-capture.types'
import { analyzeRealizedGpx } from './gpx-activity-analysis'
import type { acceptRealizedGpx, getRealizedGpxRevision } from './gpx-acceptance-repository'

type Scope = { userId: string; teamId: string; athleteProfileId: string }
type Self = { status: 'denied' } | ({ status: 'resolved' } & Scope)
type Session = { status: 'denied' } | { status: 'resolved'; athleteProfileId: string; sessionId: string }
type Request = Parameters<typeof acceptRealizedGpx>[0]
export type GpxSelfSaveInput = Omit<Request, 'scope' | 'capture'> & { capture: ManualRealizedTrainingClientInput }
type Failure = { success: false; error: string }
type Outcome<T> = Failure | { success: true; data: T }
const denied = (): Failure => ({ success: false, error: 'denied' })

export function createGpxSelfBoundary(deps: {
  resolveSelf(access: RequireAuthenticatedActionResult, request: { at: string; capability: 'workout_log.self.manage' }): Promise<Self>
  evaluateEconomicAccess(subject: { teamId: string; athleteProfileId: string }): Promise<{ status: 'allowed' | 'blocked' | 'unavailable' }>
  resolveEffectiveSession(access: RequireAuthenticatedActionResult, sessionId: string, at: string): Promise<Session>
  persist: typeof acceptRealizedGpx
  readRevision: typeof getRealizedGpxRevision
}) {
  async function authorize(access: RequireAuthenticatedActionResult, at: string): Promise<Outcome<Scope>> {
    if (access.status !== 'authenticated') return denied()
    const self = await deps.resolveSelf(access, { at, capability: 'workout_log.self.manage' })
    if (self.status !== 'resolved' || self.userId !== access.userId) return denied()
    const scope = { userId: self.userId, teamId: self.teamId, athleteProfileId: self.athleteProfileId }
    const economic = await deps.evaluateEconomicAccess(scope)
    if (economic.status !== 'allowed') return { success: false, error: economic.status === 'blocked' ? 'blocked_for_prior_debt' : 'economic_evidence_unavailable' }
    return { success: true, data: scope }
  }

  return {
    authorize,
    async preview(access: RequireAuthenticatedActionResult, xml: string, at: string) {
      try {
        const auth = await authorize(access, at)
        if (!auth.success) return auth
        if (typeof xml !== 'string') return { success: false as const, error: 'invalid_gpx' }
        const analysis = analyzeRealizedGpx(xml)
        return analysis.ok ? { success: true as const, data: analysis } : { success: false as const, error: analysis.reason }
      } catch { return denied() }
    },
    async revision(access: RequireAuthenticatedActionResult, id: string, at: string): Promise<Outcome<string>> {
      try {
        const auth = await authorize(access, at)
        if (!auth.success) return auth
        const revision = deps.readRevision(auth.data, id)
        return revision ? { success: true, data: revision } : denied()
      } catch { return denied() }
    },
    async save(access: RequireAuthenticatedActionResult, input: GpxSelfSaveInput, at: string) {
      try {
        const auth = await authorize(access, at)
        if (!auth.success) return auth
        const scope = auth.data
        const capture = input.capture
        if (capture.sessionId === null) {
          if (capture.workoutId !== null) return { success: false as const, error: 'invalid_workout_locator' }
        } else {
          const session = await deps.resolveEffectiveSession(access, capture.sessionId, at)
          if (session.status !== 'resolved' || session.athleteProfileId !== scope.athleteProfileId || session.sessionId !== capture.sessionId) return denied()
        }
        if (input.target.kind !== 'create' && input.target.kind !== 'correct') return denied()
        const result = deps.persist({
          scope, capture: { ...capture, athleteId: scope.athleteProfileId },
          xml: input.xml, selected: input.selected, operationId: input.operationId,
          target: input.target, reason: input.reason,
        })
        return result.ok ? { success: true as const, data: result.record } : { success: false as const, error: result.reason }
      } catch { return { success: false as const, error: 'gpx_persistence_failed' } }
    },
  }
}
