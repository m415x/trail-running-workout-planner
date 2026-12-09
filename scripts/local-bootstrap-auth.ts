import { createClient } from '@supabase/supabase-js'
import { assertKan791VerifiedSupabaseIdentity } from '@/lib/auth/kan-791-supabase-identity-verification'
import type { LocalIdentity } from './local-bootstrap-identities'

export async function verifySupabase(env: NodeJS.ProcessEnv): Promise<LocalIdentity[]> {
  const url = env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  const key = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim()
  if (!url || !key || new URL(url).protocol !== 'https:') throw new Error('Local bootstrap: invalid Supabase configuration')
  const identities: LocalIdentity[] = []
  for (const preset of ['coach', 'athlete'] as const) {
    const prefix = 'TRWP_LOCAL_' + preset.toUpperCase()
    const email = env[prefix + '_EMAIL']?.trim().toLowerCase()
    const password = env[prefix + '_PASSWORD']
    if (!email || !password) throw new Error('Local bootstrap: missing explicit ' + preset + ' credentials')
    const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } })
    const login = await client.auth.signInWithPassword({ email, password })
    if (login.error || !login.data.session || !login.data.user) {
      throw new Error('Local bootstrap: ' + preset + ' Supabase sign-in failed; HTTP ' + (login.error?.status ?? 'unknown'))
    }
    try {
      const verified = await client.auth.getUser(login.data.session.access_token)
      if (verified.error || !verified.data.user) throw new Error('Local bootstrap: Supabase getUser failed')
      const subject = verified.data.user.id.toLowerCase()
      assertKan791VerifiedSupabaseIdentity({ email, subject }, verified.data.user, login.data.user.id)
      identities.push({ preset, email, subject })
    } finally {
      await client.auth.signOut({ scope: 'local' }).catch(() => undefined)
    }
  }
  if (identities[0]?.subject === identities[1]?.subject) throw new Error('Local bootstrap: roles require distinct accounts')
  return identities
}
