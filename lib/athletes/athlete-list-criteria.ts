/** Shared, bounded criteria for the server list and its URL. Never accepts Team authority. */
export type AthleteListCriteria = {
  search: string
  groupIds: string[]
  includeUngrouped: boolean
  statuses: ('active' | 'inactive')[]
  sort: 'name_asc' | 'name_desc' | 'group_asc'
  page: number
  pageSize: number
}
export type AthleteListSearchParams = Record<string, string | string[] | undefined>
export const UNGROUPED = '__ungrouped__'

export function foldAthleteName(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

function positiveInteger(value: unknown, fallback: number) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !/^\d+$/.test(value))) return fallback
  const n = Number(value)
  return Number.isSafeInteger(n) && n > 0 ? n : fallback
}

function values(value: unknown): string[] {
  if (typeof value === 'string') return [value]
  return Array.isArray(value) ? value.slice(0, 50).filter((v): v is string => typeof v === 'string') : []
}

export function normalizeAthleteListCriteria(input: unknown): AthleteListCriteria {
  const raw = input && typeof input === 'object' ? input as Record<string, unknown> : {}
  const search = typeof raw.search === 'string' ? raw.search.slice(0, 120).trim().replace(/\s+/g, ' ') : ''
  const groupIds = [...new Set(values(raw.groupIds).filter(v => v !== UNGROUPED && /^[\w-]{1,128}$/.test(v)))].sort()
  const statuses = [...new Set(values(raw.statuses).filter((v): v is 'active' | 'inactive' => v === 'active' || v === 'inactive'))].sort()
  const pageSize = positiveInteger(raw.pageSize, 25)
  return {
    search,
    groupIds,
    includeUngrouped: raw.includeUngrouped === true,
    statuses,
    sort: raw.sort === 'name_desc' || raw.sort === 'group_asc' ? raw.sort : 'name_asc',
    page: Math.min(positiveInteger(raw.page, 1), 1_000_000),
    pageSize: [25, 50, 100].includes(pageSize) ? pageSize : 25,
  }
}

export function readAthleteListParams(params: AthleteListSearchParams): AthleteListCriteria {
  const groups = values(params.group)
  return normalizeAthleteListCriteria({
    search: params.q, groupIds: groups, includeUngrouped: groups.includes(UNGROUPED),
    statuses: params.status, sort: params.sort, page: params.page, pageSize: params.size,
  })
}

/** Only known criteria are serialized; no arbitrary return URL or Team is propagated. */
export function athleteListQuery(criteria: AthleteListCriteria, page = criteria.page): string {
  const params = new URLSearchParams()
  if (criteria.search) params.set('q', criteria.search)
  for (const id of criteria.groupIds) params.append('group', id)
  if (criteria.includeUngrouped) params.append('group', UNGROUPED)
  for (const status of criteria.statuses) params.append('status', status)
  if (criteria.sort !== 'name_asc') params.set('sort', criteria.sort)
  if (page !== 1) params.set('page', String(page))
  if (criteria.pageSize !== 25) params.set('size', String(criteria.pageSize))
  const query = params.toString()
  return query ? '?' + query : ''
}
