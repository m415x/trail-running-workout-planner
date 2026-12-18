import { z } from 'zod'
import { createExternalIdentityLookup } from '@/lib/auth/external-identity-lookup'
import { readEptSessionAccessState } from '@/lib/auth/ept-session-access'
import { requireAuthenticatedEptAction } from '@/lib/auth/require-authenticated-action'
import { createSupabaseServerClient } from '@/lib/auth/supabase-server'
import { createH5aSelfNextServerContext } from '@/lib/authorization/h5a-self-next-server'
import { createH5aEffectiveSessionNextServerBoundary } from '@/lib/athlete-planning/effective-self-session-next-server'
import { evaluateH6SelfDebtFromPersistence } from '@/lib/memberships/h6-self-debt-next-server'
import { createGpxSelfBoundary } from '@/lib/realized-training/gpx-self-boundary'
import { acceptRealizedGpx, getRealizedGpxRevision } from '@/lib/realized-training/gpx-acceptance-repository'
import { GPX_MAX_BYTES, GPX_METADATA_MAX_BYTES, isSameOriginGpxRequest, readBoundedGpxBody } from '@/lib/realized-training/gpx-upload-transport'

export const runtime = 'nodejs'
const metric = z.discriminatedUnion('state', [z.object({ state: z.literal('unknown') }), z.object({ state: z.literal('known'), value: z.number().finite().nonnegative() })])
const locator = z.string().min(1).max(256)
const saveMetadata = z.object({
  operationId: z.string().regex(/^[A-Za-z0-9_-]{1,128}$/),
  selected: z.array(z.enum(['distanceKm','durationMin','elevationGainM','avgHrBpm','peakHrBpm'])).min(1).max(5),
  target: z.discriminatedUnion('kind', [z.object({ kind: z.literal('create') }), z.object({ kind: z.literal('correct'), workoutLogId: locator, expectedRevision: z.string().regex(/^[a-f0-9]{64}$/) })]),
  capture: z.object({
    sessionId: locator.nullable(), workoutId: locator.nullable(), date: z.string().max(10), performedAt: z.string().max(40),
    status: z.enum(['completed','partial','missed']),
    metrics: z.object({ distanceKm: metric, durationMin: metric, elevationGainM: metric, avgHrBpm: metric, peakHrBpm: metric.optional(), rpe: metric }),
    feeling: z.string().max(256).nullable(), athleteNotes: z.string().max(16000).nullable(),
  }),
  reason: z.string().max(2000).nullable().optional(),
})
const respond = (value: unknown, status = 200) => Response.json(value, { status, headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } })
const fail = (error: string, status: number) => respond({ success: false, error }, status)

export async function POST(request: Request) {
  if (!isSameOriginGpxRequest(request)) return fail('denied', 403)
  try {
    const supabase = await createSupabaseServerClient()
    const access = await requireAuthenticatedEptAction({ readAccess: () => readEptSessionAccessState(supabase.auth, createExternalIdentityLookup()) })
    const self = createH5aSelfNextServerContext()
    const session = createH5aEffectiveSessionNextServerBoundary()
    const boundary = createGpxSelfBoundary({
      resolveSelf: (authenticated, input) => self.resolve(authenticated, input),
      resolveEffectiveSession: (authenticated, sessionId, at) => session.resolve(authenticated, { sessionId, at }),
      evaluateEconomicAccess: evaluateH6SelfDebtFromPersistence,
      persist: acceptRealizedGpx,
      readRevision: getRealizedGpxRevision,
    })
    const at = new Date().toISOString()
    const authorized = await boundary.authorize(access, at)
    if (!authorized.success) return respond(authorized, 403)
    const operation = new URL(request.url).searchParams.get('operation')
    if (operation === 'preview') {
      const xml = await readBoundedGpxBody(request)
      return respond(await boundary.preview(access, xml, at))
    }
    if (operation === 'save') {
      // One bounded raw body: a JSON metadata line followed by original GPX bytes.
      // No multipart buffering or JSON escaping of the XML.
      const body = await readBoundedGpxBody(request, GPX_MAX_BYTES + GPX_METADATA_MAX_BYTES + 1)
      const separator = body.indexOf('\n')
      if (separator < 0 || Buffer.byteLength(body.slice(0, separator)) > GPX_METADATA_MAX_BYTES) return fail('invalid_gpx', 400)
      const metadata = saveMetadata.safeParse(JSON.parse(body.slice(0, separator)))
      if (!metadata.success) return fail('invalid_capture', 400)
      const xml = body.slice(separator + 1)
      if (Buffer.byteLength(xml) > GPX_MAX_BYTES) return fail('limit_exceeded', 413)
      return respond(await boundary.save(access, { ...metadata.data, xml }, at))
    }
    return fail('invalid_operation', 400)
  } catch (error) {
    return error instanceof Error && error.message === 'limit_exceeded' ? fail('limit_exceeded', 413) : fail('invalid_gpx', 400)
  }
}
