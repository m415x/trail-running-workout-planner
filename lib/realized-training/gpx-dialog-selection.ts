import type { GpxMetricName } from './gpx-metric-acceptance'
export const GPX_METRICS = ['distanceKm', 'durationMin', 'elevationGainM', 'avgHrBpm', 'peakHrBpm'] as const
export function toggleGpxSelection(current: readonly GpxMetricName[], name: GpxMetricName, candidate: { state: string }, checked: boolean): GpxMetricName[] {
  const remaining = current.filter(value => value !== name)
  return checked && candidate.state === 'available' ? [...remaining, name] : remaining
}
