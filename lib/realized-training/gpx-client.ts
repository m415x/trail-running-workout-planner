import type { GpxAnalysis } from './gpx-activity-analysis'
import type { GpxMetricName } from './gpx-metric-acceptance'
import type { GpxSelfSaveInput } from './gpx-self-boundary'
import type { RealizedTrainingRecord } from '@/types/training/readiness.types'
export type GpxDraft = { file: File; selected: readonly GpxMetricName[]; operationId: string }
type Outcome<T> = { success: true; data: T } | { success: false; error: string }
async function send<T>(operation: string, body: Blob): Promise<Outcome<T>> {
  const response = await fetch('/api/realized-training/gpx?operation=' + operation, { method: 'POST', body, credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/octet-stream' } })
  return response.json()
}
export function previewRealizedGpx(file: File) {
  return send<Extract<GpxAnalysis, { ok: true }>>('preview', file)
}
export function saveRealizedGpx(draft: GpxDraft, input: Omit<GpxSelfSaveInput, 'xml' | 'selected' | 'operationId'>) {
  const metadata = JSON.stringify({ ...input, selected: draft.selected, operationId: draft.operationId })
  return send<RealizedTrainingRecord>('save', new Blob([metadata, '\n', draft.file]))
}
