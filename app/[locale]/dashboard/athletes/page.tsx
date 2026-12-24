import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Plus } from 'lucide-react'
import { getTranslations } from 'next-intl/server'

import { getAthletesByTeam } from '@/app/actions/athlete-actions'
import { AthletesEmptyState } from '@/features/athletes/components/AthletesEmptyState'
import { AthletesTable } from '@/features/athletes/components/AthletesTable'
import { athleteListQuery, readAthleteListParams, UNGROUPED, type AthleteListSearchParams } from '@/lib/athletes/athlete-list-criteria'
import { buttonVariants } from '@ui/button'

interface AthletesPageProps {
  params: Promise<{ locale: string }>
  searchParams: Promise<AthleteListSearchParams>
}

export default async function AthletesPage({ params, searchParams }: AthletesPageProps) {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'AthleteActions' })
  const requested = readAthleteListParams(await searchParams)
  const result = await getAthletesByTeam(requested)
  const listPath = locale === 'es' ? '/dashboard/athletes' : `/${locale}/dashboard/athletes`
  if (result.success && requested.page !== result.criteria.page) redirect(listPath + athleteListQuery(result.criteria))
  const fieldClass = 'w-full min-w-0 rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-ring'

  return (
    <div className='min-w-0 space-y-6'>
      <div className='flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between'>
        <div>
          <h2 className='text-3xl font-bold tracking-tight'>{t('listTitle')}</h2>
          <p className='text-muted-foreground'>{t('listDescription')}</p>
        </div>
        {result.success && (
          <Link href={listPath + '/new'} className={buttonVariants()}>
            <Plus />{t('newAthlete')}
          </Link>
        )}
      </div>

      {!result.success ? (
        <div role='alert' className='rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive'>
          {t(result.status === 'denied' ? 'listDenied' : result.status === 'error' ? 'listError' : 'listInvalidContext')}
        </div>
      ) : (
        <>
          {/* GET navigation is intentional: one server request per submission, history owns criteria. */}
          <form key={athleteListQuery(result.criteria)} action={listPath} method='get'
            className='grid min-w-0 gap-3 rounded-lg border bg-card p-4 sm:grid-cols-2 xl:grid-cols-5'
            aria-label={t('listFilters')}>
            <label className='grid content-start gap-1 text-sm font-medium'>
              {t('searchName')}
              <input name='q' type='search' maxLength={120} defaultValue={result.criteria.search} className={fieldClass} />
            </label>
            <label className='grid content-start gap-1 text-sm font-medium'>
              {t('filterGroup')}
              <select name='group' multiple size={3}
                defaultValue={[...result.criteria.groupIds, ...(result.criteria.includeUngrouped ? [UNGROUPED] : [])]}
                className={fieldClass}>
                <option value={UNGROUPED}>{t('noGroup')}</option>
                {result.groups.map(group => <option key={group.id} value={group.id}>{group.categoryCode}{group.levelCode}</option>)}
              </select>
              <span className='text-xs font-normal text-muted-foreground'>{t('filterAllHint')}</span>
            </label>
            <label className='grid content-start gap-1 text-sm font-medium'>
              {t('statusColumn')}
              <select name='status' multiple size={2} defaultValue={result.criteria.statuses} className={fieldClass}>
                <option value='active'>{t('active')}</option>
                <option value='inactive'>{t('inactive')}</option>
              </select>
              <span className='text-xs font-normal text-muted-foreground'>{t('filterAllHint')}</span>
            </label>
            <label className='grid content-start gap-1 text-sm font-medium'>
              {t('listSort')}
              <select name='sort' defaultValue={result.criteria.sort} className={fieldClass}>
                <option value='name_asc'>{t('sortNameAsc')}</option>
                <option value='name_desc'>{t('sortNameDesc')}</option>
                <option value='group_asc'>{t('sortGroupAsc')}</option>
              </select>
            </label>
            <label className='grid content-start gap-1 text-sm font-medium'>
              {t('pageSize')}
              <select name='size' defaultValue={result.criteria.pageSize} className={fieldClass}>
                {[25, 50, 100].map(size => <option key={size} value={size}>{size}</option>)}
              </select>
            </label>
            <div className='flex flex-wrap gap-2 sm:col-span-2 xl:col-span-5'>
              <button type='submit' className={buttonVariants()}>{t('applyFilters')}</button>
              <Link href={listPath} className={buttonVariants({ variant: 'outline' })}>{t('clearFilters')}</Link>
            </div>
          </form>
          <p role='status' className='text-sm text-muted-foreground'>{t('resultCount', { count: result.total })}</p>
          {result.data.length === 0 ? (
            result.teamTotal === 0 ? <AthletesEmptyState /> : (
              <div className='rounded-lg border border-dashed p-6 text-sm' role='status'>
                <p>{t('noMatches')}</p>
                <Link href={listPath} className='mt-2 inline-block underline'>{t('clearFilters')}</Link>
              </div>
            )
          ) : (
            <AthletesTable athletes={result.data} locale={locale} listQuery={athleteListQuery(result.criteria)} />
          )}
          {result.total > 0 && (
            <nav aria-label={t('listPagination')} className='flex flex-wrap items-center justify-between gap-3'>
              {result.criteria.page > 1
                ? <Link href={listPath + athleteListQuery(result.criteria, result.criteria.page - 1)} className={buttonVariants({ variant: 'outline' })}>{t('previousPage')}</Link>
                : <button disabled className={buttonVariants({ variant: 'outline' })}>{t('previousPage')}</button>}
              <span className='text-sm' aria-current='page'>{t('listPage', { page: result.criteria.page, pages: Math.ceil(result.total / result.criteria.pageSize) })}</span>
              {result.criteria.page < Math.ceil(result.total / result.criteria.pageSize)
                ? <Link href={listPath + athleteListQuery(result.criteria, result.criteria.page + 1)} className={buttonVariants({ variant: 'outline' })}>{t('nextPage')}</Link>
                : <button disabled className={buttonVariants({ variant: 'outline' })}>{t('nextPage')}</button>}
            </nav>
          )}
        </>
      )}
    </div>
  )
}
