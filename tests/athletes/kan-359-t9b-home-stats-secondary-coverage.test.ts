import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const homeHeader = readFileSync('features/workouts/components/HomeHeader.tsx', 'utf8')
const notificationCenter = readFileSync('features/notifications/components/AthleteNotificationCenter.tsx', 'utf8')
const stats = readFileSync('app/[locale]/(mobile)/stats/page.tsx', 'utf8')

test('KAN-822/T9b Home date follows Athlete caption preference without touching identity or actions', () => {
  assert.match(homeHeader, /<h1[^>]*text-\[length:var\(--athlete-text-heading\)\]/)
  assert.match(homeHeader, /<p className='[^']*text-\[length:var\(--athlete-text-caption\)\][^']*'>\{today\}<\/p>/)
  assert.match(homeHeader, /<ThemeToggleButton/)
  assert.match(homeHeader, /<AthleteNotificationBell\b[^>]*state=\{notifications\.state\}[^>]*onOpenChange=\{notifications\.onOpenChange\}/)
  assert.match(notificationCenter, /<SheetTrigger\b[\s\S]*?aria-label=\{count === null \? t\('bellUnavailable'\) : t\('bellCount', \{ count \}\)\}/)
})

test('KAN-822/T9b Stats summary supporting text adopts Athlete semantic roles', () => {
  assert.match(stats, /function DomainLink[\s\S]*?className='[^']*text-\[length:var\(--athlete-text-label\)\][^']*'/)
  assert.match(stats, /className='[^']*text-\[length:var\(--athlete-text-caption\)\][^']*'>\{t\('summary\.period'\)\}/)
  assert.match(stats, /className='[^']*text-\[length:var\(--athlete-text-caption\)\][^']*'>\{t\(\x60trainingDetail\.\$\{item\.key\}\x60\)\}/)
  // Preserve the previous text-lg (1.125rem) metric baseline at standard.\n  assert.match(stats, /className='[^']*text-\[length:var\(--athlete-text-title\)\][^']*'>\{item\.value === null/)
  assert.match(stats, /getCurrentAthleteStatsAction/)
  assert.match(stats, /getCurrentAthleteTrack1000mPerformanceAction/)
})
