import { and, asc, count, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm'
import type { db } from '@/db'
import { athleteGroups, athleteProfiles, users } from '@/db/schema'
import { projectAthleteAdministrativeRead } from './administrative-read-model'
import { foldAthleteName, normalizeAthleteListCriteria, type AthleteListCriteria } from './athlete-list-criteria'

/**
 * Bounded SQLite administrative read. Team must come from H4A, never URL.
 * The SQL name expression mirrors canonical profile-vs-legacy precedence;
 * projection itself remains owned by projectAthleteAdministrativeRead.
 */
export function createAthleteAdministrativeListQuery(database: typeof db) {
  database.$client.function('trwp_athlete_name_fold', { deterministic: true }, (value) =>
    typeof value === 'string' ? foldAthleteName(value) : null)

  return ({ teamId, criteria: raw }: { teamId: string; criteria: AthleteListCriteria }) => {
    const criteria = normalizeAthleteListCriteria(raw)
    const scope = and(eq(athleteProfiles.teamId, teamId), eq(athleteProfiles.isDeleted, false))
    const groupScope = and(eq(athleteGroups.teamId, teamId), eq(athleteGroups.isDeleted, false))
    const groupJoin = and(eq(athleteProfiles.groupId, athleteGroups.id), groupScope)
    const first = sql<string | null>`case when ${athleteProfiles.firstName} is not null and ${athleteProfiles.lastName} is not null then ${athleteProfiles.firstName} else ${users.firstName} end`
    const last = sql<string | null>`case when ${athleteProfiles.firstName} is not null and ${athleteProfiles.lastName} is not null then ${athleteProfiles.lastName} else ${users.lastName} end`
    const firstKey = sql<string | null>`trwp_athlete_name_fold(${first})`
    const lastKey = sql<string | null>`trwp_athlete_name_fold(${last})`
    const nameKey = sql<string | null>`trwp_athlete_name_fold(${first} || ' ' || ${last})`
    const terms = foldAthleteName(criteria.search).split(/\s+/).filter(Boolean)
    const groupFilter = criteria.groupIds.length || criteria.includeUngrouped
      ? or(
        criteria.groupIds.length ? inArray(athleteGroups.id, criteria.groupIds) : undefined,
        criteria.includeUngrouped ? isNull(athleteProfiles.groupId) : undefined,
      ) : undefined
    const stateFilter = criteria.statuses.length === 1
      ? eq(athleteProfiles.isActive, criteria.statuses[0] === 'active') : undefined
    const where = and(scope, groupFilter, stateFilter, ...terms.map(term => sql`instr(${nameKey}, ${term}) > 0`))
    const nameOrder = criteria.sort === 'name_desc' ? desc : asc
    const nameOrdering = [asc(sql`${lastKey} is null`), nameOrder(lastKey), nameOrder(firstKey)]
    const ordering = criteria.sort === 'group_asc'
      ? [asc(sql`${athleteGroups.id} is null`), asc(athleteGroups.categoryCode), asc(athleteGroups.levelCode), ...nameOrdering, asc(athleteProfiles.id)]
      : [...nameOrdering, asc(athleteProfiles.id)]

    return database.transaction(tx => {
      const total = tx.select({ total: count() }).from(athleteProfiles)
        .leftJoin(users, eq(athleteProfiles.userId, users.id))
        .leftJoin(athleteGroups, groupJoin).where(where).get()?.total ?? 0
      const teamTotal = terms.length || groupFilter || stateFilter
        ? tx.select({ total: count() }).from(athleteProfiles).where(scope).get()?.total ?? 0
        : total
      const page = Math.min(criteria.page, Math.max(1, Math.ceil(total / criteria.pageSize)))
      const records = total === 0 ? [] : tx.select({
        id: athleteProfiles.id, teamId: athleteProfiles.teamId, userId: athleteProfiles.userId,
        groupId: athleteProfiles.groupId, isActive: athleteProfiles.isActive,
        firstName: athleteProfiles.firstName, lastName: athleteProfiles.lastName,
        contactEmail: athleteProfiles.contactEmail, phone: athleteProfiles.phone,
        user: { id: users.id, firstName: users.firstName, lastName: users.lastName, email: users.email, avatar: users.avatar },
        group: { id: athleteGroups.id, categoryCode: athleteGroups.categoryCode, levelCode: athleteGroups.levelCode },
      }).from(athleteProfiles).leftJoin(users, eq(athleteProfiles.userId, users.id))
        .leftJoin(athleteGroups, groupJoin).where(where).orderBy(...ordering)
        .limit(criteria.pageSize).offset((page - 1) * criteria.pageSize).all()
      const groups = tx.select({ id: athleteGroups.id, categoryCode: athleteGroups.categoryCode, levelCode: athleteGroups.levelCode })
        .from(athleteGroups).where(groupScope)
        .orderBy(asc(athleteGroups.categoryCode), asc(athleteGroups.levelCode), asc(athleteGroups.id)).all()
      return {
        rows: records.map(athlete => ({
          id: athlete.id, teamId: athlete.teamId, userId: athlete.userId, groupId: athlete.groupId,
          isActive: athlete.isActive, phone: athlete.phone, user: athlete.user, group: athlete.group,
          administrative: projectAthleteAdministrativeRead(athlete),
        })),
        total, teamTotal, page, pageSize: criteria.pageSize, groups,
      }
    })
  }
}
