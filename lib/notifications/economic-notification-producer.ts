import type { AthleteHomeEconomicAccount } from '@/lib/memberships/athlete-home-economic-reader'
import { projectAthleteEconomicVisualState } from '@/lib/memberships/athlete-home-economic-visual'
import type { EconomicCondition } from './notification-contract'

/** Pure consumer of canonical H4/H5 facts; no database, clock or authorization. */
export function projectEconomicNotification(account: AthleteHomeEconomicAccount, cutoffDate: string) {
  const period = cutoffDate.slice(0, 7)
  const [year, month] = period.split('-').map(Number)
  const currentCharge = account.charges.find(charge => charge.year === year && charge.month === month) ?? null
  const visual = projectAthleteEconomicVisualState({
    available: account.available,
    blockedForPriorDebt: account.available && account.blockedForPriorDebt,
    currentCharge,
  })
  const conditionCode: EconomicCondition | null =
    visual.message === 'prior_overdue_debt' || visual.message === 'current_pending' || visual.message === 'current_overdue'
      ? visual.message : null
  return {
    available: account.available,
    period,
    visual,
    conditionCode,
    periodKey: conditionCode && conditionCode !== 'prior_overdue_debt' ? period : null,
    verified: visual.message !== 'account_unknown',
  }
}
