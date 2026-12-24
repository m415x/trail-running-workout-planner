'use client'

import { useId, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { useTranslations } from 'next-intl'

import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@ui/popover'

type FilterOption = { value: string; label: string }

interface AthleteListMultiFilterProps {
  name: 'group' | 'status'
  label: string
  options: FilterOption[]
  defaultValues: string[]
}

/** Multi-value filter only: portal controls are not submitted; repeated hidden inputs
 * preserve the existing GET contract and allow the form to reset its page on Apply. */
export function AthleteListMultiFilter({ name, label, options, defaultValues }: AthleteListMultiFilterProps) {
  const t = useTranslations('AthleteActions')
  const labelId = useId()
  const summaryId = useId()
  const [selected, setSelected] = useState(() =>
    options.filter(option => defaultValues.includes(option.value)).map(option => option.value),
  )
  const selectedOptions = options.filter(option => selected.includes(option.value))
  const summary = selectedOptions.length === 0
    ? t('filterAll')
    : selectedOptions.length === 1
      ? selectedOptions[0].label
      : t('filterSelectedCount', { count: selectedOptions.length })

  function toggle(value: string, checked: boolean) {
    setSelected(current => checked
      ? [...new Set([...current, value])]
      : current.filter(item => item !== value))
  }

  return (
    <div className='grid min-w-0 content-start gap-1 text-sm font-medium'>
      <span id={labelId}>{label}</span>
      {selectedOptions.map(option => (
        <input key={option.value} type='hidden' name={name} value={option.value} />
      ))}
      <Popover>
        <PopoverTrigger type='button' aria-labelledby={labelId + ' ' + summaryId}
          className='flex h-10 w-full min-w-0 items-center justify-between gap-2 rounded-md border border-input bg-background px-3 text-left text-sm font-normal focus-visible:outline-2 focus-visible:outline-ring'>
          <span id={summaryId} className='min-w-0 truncate' title={selectedOptions.map(option => option.label).join(', ') || summary}>
            {summary}
          </span>
          <ChevronDown aria-hidden='true' className='size-4 shrink-0 text-muted-foreground' />
        </PopoverTrigger>
        <PopoverContent align='start' className='w-(--anchor-width) max-w-[calc(100vw-2rem)] max-h-(--available-height) overflow-y-auto'>
          <PopoverTitle>{label}</PopoverTitle>
          <p className='text-xs font-normal text-muted-foreground'>{t('filterAllHint')}</p>
          <div className='grid gap-1'>
            {options.map(option => (
              <label key={option.value} className='flex min-h-9 cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 font-normal hover:bg-muted'>
                <input type='checkbox' checked={selected.includes(option.value)}
                  onChange={event => toggle(option.value, event.target.checked)}
                  className='size-4 shrink-0 accent-primary focus-visible:outline-2 focus-visible:outline-ring' />
                <span className='min-w-0 break-words'>{option.label}</span>
              </label>
            ))}
          </div>
          <button type='button' onClick={() => setSelected([])}
            disabled={selected.length === 0}
            className='self-start rounded-md px-2 py-1 text-sm font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50'>
            {t('filterClearSelection')}
          </button>
        </PopoverContent>
      </Popover>
    </div>
  )
}
