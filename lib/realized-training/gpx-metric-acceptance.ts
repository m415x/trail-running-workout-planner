import { createHash } from 'node:crypto'
import { analyzeRealizedGpx, GPX_ALGORITHM_VERSION } from './gpx-activity-analysis'
import { validateManualRealizedTrainingCapture } from './capture-contract'
import type { ManualRealizedTrainingCaptureInput, RealizedTrainingCaptureMetrics } from '@/types/training/realized-training-capture.types'

const metricNames = ['distanceKm', 'elevationGainM', 'durationMin', 'avgHrBpm', 'peakHrBpm'] as const
export type GpxMetricName = typeof metricNames[number]
export interface GpxMetricProvenance {
  readonly source: 'gpx_derived'
  readonly algorithmVersion: typeof GPX_ALGORITHM_VERSION
  readonly operationId: string
  readonly coverage: 'complete' | 'partial'
}
export type GpxMetricProvenanceMap = Partial<Record<GpxMetricName, GpxMetricProvenance>>
export type GpxMetricAcceptance =
  | { ok: false; reason: 'invalid_selection' | 'invalid_operation' | 'invalid_gpx' | 'unavailable_metric' | 'invalid_capture' }
  | { ok: true; capture: ManualRealizedTrainingCaptureInput; provenance: GpxMetricProvenanceMap; fileDigest: string | null }

function isMetricName(value: string): value is GpxMetricName {
  return metricNames.some(name => name === value)
}

/** Server-side preparation only: never trusts client-provided derived values.
 * Ownership, H6, revision checks and transactional acceptance belong to the
 * durable writer. Unselected fields are preserved without attribution.
 */
export function prepareGpxMetricAcceptance(input: {
  capture: ManualRealizedTrainingCaptureInput
  xml: string
  selected: readonly string[]
  operationId: string
}): GpxMetricAcceptance {
  if (!Array.isArray(input.selected) || input.selected.some(name => !isMetricName(name)) ||
    new Set(input.selected).size !== input.selected.length) return { ok: false, reason: 'invalid_selection' }
  if (!input.selected.length) {
    return validateManualRealizedTrainingCapture(input.capture).ok
      ? { ok: true, capture: input.capture, provenance: {}, fileDigest: null }
      : { ok: false, reason: 'invalid_capture' }
  }
  if (typeof input.operationId !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(input.operationId)) {
    return { ok: false, reason: 'invalid_operation' }
  }
  if (typeof input.xml !== 'string') return { ok: false, reason: 'invalid_gpx' }
  const analysis = analyzeRealizedGpx(input.xml)
  if (!analysis.ok) return { ok: false, reason: 'invalid_gpx' }
  const metrics: { -readonly [K in keyof RealizedTrainingCaptureMetrics]: RealizedTrainingCaptureMetrics[K] } = { ...input.capture.metrics }
  const provenance: GpxMetricProvenanceMap = {}
  for (const name of input.selected) {
    if (!isMetricName(name)) return { ok: false, reason: 'invalid_selection' }
    const candidate = analysis.metrics[name]
    if (candidate.state !== 'available') return { ok: false, reason: 'unavailable_metric' }
    metrics[name] = { state: 'known', value: candidate.value }
    provenance[name] = {
      source: 'gpx_derived', algorithmVersion: analysis.algorithmVersion,
      operationId: input.operationId, coverage: candidate.coverage,
    }
  }
  const capture = { ...input.capture, metrics }
  if (!validateManualRealizedTrainingCapture(capture).ok) return { ok: false, reason: 'invalid_capture' }
  return { ok: true, capture, provenance, fileDigest: createHash('sha256').update(input.xml, 'utf8').digest('hex') }
}
