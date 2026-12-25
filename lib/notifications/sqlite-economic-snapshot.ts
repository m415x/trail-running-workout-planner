import type Database from 'better-sqlite3'
import { and, eq, inArray } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { athleteBillingTerms, athleteProfiles, monthlyCharges, paymentRevisions } from '@/db/schema'
import { projectAthleteHomeEconomicAccount } from '@/lib/memberships/athlete-home-economic-account-adapter'
import type { MonthlyChargeCandidate } from '@/lib/memberships/billing'
import type { NotificationScope } from './notification-contract'

/** Caller has authorized SELF and holds the SQLite write transaction. No awaits. */
export function readSerializedEconomicAccount(connection: Database.Database, scope: NotificationScope, cutoffDate: string) {
  if (!connection.inTransaction) throw new Error('Serialized economic snapshot requires a transaction')
  const db = drizzle(connection)
  const profileScope = and(
    eq(athleteProfiles.id, scope.athleteProfileId),
    eq(athleteProfiles.teamId, scope.teamId),
    eq(athleteProfiles.userId, scope.userId),
    eq(athleteProfiles.isActive, true),
    eq(athleteProfiles.isDeleted, false),
  )
  const terms = db.select({ id: athleteBillingTerms.id })
    .from(athleteBillingTerms)
    .innerJoin(athleteProfiles, eq(athleteProfiles.id, athleteBillingTerms.athleteId))
    .where(and(profileScope, eq(athleteBillingTerms.isDeleted, false))).all()
  const charges = db.select({ charge: monthlyCharges })
    .from(monthlyCharges)
    .innerJoin(athleteProfiles, eq(athleteProfiles.id, monthlyCharges.athleteId))
    .where(and(profileScope, eq(monthlyCharges.isDeleted, false))).all()
    .map(({ charge }) => ({ ...charge, currency: charge.currency as MonthlyChargeCandidate['currency'] }))
  const termIds = new Set(terms.map(term => term.id))
  if (charges.some(charge => !termIds.has(charge.billingTermsId)) && terms.length) {
    throw new Error('Charge is outside scoped billing terms')
  }
  const batched = terms.length && charges.length
    ? db.select().from(paymentRevisions)
      .where(and(inArray(paymentRevisions.monthlyChargeId, charges.map(charge => charge.id)), eq(paymentRevisions.isDeleted, false))).all()
      .map(revision => ({
        revisionId: revision.id, paymentId: revision.paymentId, monthlyChargeId: revision.monthlyChargeId,
        amountMinor: revision.amountMinor, paymentMethod: revision.paymentMethod, paidAt: revision.paidAt,
        voided: revision.voided, isCurrent: revision.isCurrent, createdByUserId: revision.createdByUserId,
      }))
    : []
  return projectAthleteHomeEconomicAccount({ athleteId: scope.athleteProfileId, cutoffDate, terms, charges, batched })
}
