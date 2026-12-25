'use client'

import { createContext, useContext } from 'react'
import type { AthleteTypographyPreference } from '@/lib/athlete-typography/preference'

type AthleteTypographyState = {
  preference: AthleteTypographyPreference
  setPreference: (rawPreference: unknown) => void
}

export const AthleteTypographyContext = createContext<AthleteTypographyState | null>(null)

/** Future Settings controls may consume this without changing the auth boundary. */
export function useOptionalAthleteTypography() {
  return useContext(AthleteTypographyContext)
}

export function useAthleteTypography() {
  const state = useContext(AthleteTypographyContext)
  if (!state) throw new Error('useAthleteTypography requires MobileShell')
  return state
}

