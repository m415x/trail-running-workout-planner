import assert from 'node:assert/strict'
import { after, test, type TestContext } from 'node:test'
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { getCapabilityDefinition, type CapabilityKey } from '@/lib/authorization/capability-catalog'
import { authorizeEffectiveCapability, type EffectiveTeamMembership } from '@/lib/authorization/effective-authorization'
import type { RequireAuthenticatedActionResult } from '@/lib/auth/require-authenticated-action'
import { users, teams, teamMemberships, athleteProfiles, athleteBillingTerms, monthlyCharges, paymentRevisions, externalIdentityLinks } from '@/db/schema'

const require = createRequire(import.meta.url)
const at = '2026-12-10T15:00:00.000Z'
const a = { userId: 'u1', teamId: 't1', athleteProfileId: 'a1' }
const b = { userId: 'u1', teamId: 't2', athleteProfileId: 'a2' }
const other = { userId: 'u2', teamId: 't1', athleteProfileId: 'a3' }

test('KAN-898 H3 has explicit nondelegable ATHLETE-only SELF read and manage, not a legacy role or TEAM capability', () => {
  for (const key of ['notifications.self.read', 'notifications.self.manage'] as CapabilityKey[]) {
    const definition = getCapabilityDefinition(key)
    assert.deepEqual(definition.basePresets, ['athlete'])
    assert.equal(definition.delegable, false)
    assert.equal(definition.requiredScope, 'self')
    const membership: EffectiveTeamMembership = { userId: a.userId, teamId: a.teamId, preset: 'athlete', effectiveFrom: '2026-01-01', effectiveUntil: null, isActive: true }
    const input = {
      authenticatedUserId: a.userId, teamId: a.teamId, capability: key,
      resource: { teamId: a.teamId, athleteProfileId: a.athleteProfileId },
      at, memberships: [membership], athleteProfiles: [{ id: a.athleteProfileId, userId: a.userId, teamId: a.teamId }],
      grants: [], requiredScope: 'self' as const,
    }
    assert.equal(authorizeEffectiveCapability(input).allowed, true)
    for (const preset of ['assistant', 'coach', 'admin'] as const) {
      assert.equal(authorizeEffectiveCapability({ ...input, memberships: [{ ...membership, preset }] }).allowed, false)
    }
    assert.equal(authorizeEffectiveCapability({ ...input, requiredScope: 'team' }).allowed, false)
    assert.equal(authorizeEffectiveCapability({ ...input, memberships: [], legacyUserRole: 'athlete' }).allowed, false)
    assert.equal(authorizeEffectiveCapability({ ...input, memberships: [membership, membership] }).allowed, false)
    assert.equal(authorizeEffectiveCapability({ ...input, resource: { teamId: a.teamId, athleteProfileId: other.athleteProfileId } }).allowed, false)
  }
})

// All database tests use the supported isolated SQLite lifecycle. No import of
// the runtime singleton and no use of root sqlite.db or real identities.
let baseDir: string | undefined
let basePath: string | undefined
function canonicalFixture(): string {
  if (basePath) return basePath
  baseDir = mkdtempSync(join(tmpdir(), 'kan-898-schema-'))
  const path = join(baseDir, 'fixture.sqlite')
  const result = spawnSync(process.execPath, [require.resolve('tsx/cli'), resolve('scripts/upgrade-sqlite.ts')], {
    cwd: process.cwd(), encoding: 'utf8', env: { ...process.env, SQLITE_SCENARIO_MODE: '1', SQLITE_DATABASE_PATH: path },
  })
  assert.equal(result.status, 0, (result.stdout ?? '') + (result.stderr ?? ''))
  basePath = path
  return path
}
after(() => { if (baseDir) rmSync(baseDir, { recursive: true, force: true }) })

function fixture(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'kan-898-'))
  const path = join(dir, 'isolated.sqlite')
  copyFileSync(canonicalFixture(), path)
  const connection = new Database(path, { fileMustExist: true })
  const rival = new Database(path, { fileMustExist: true, timeout: 0 })
  connection.pragma('foreign_keys = ON')
  rival.pragma('foreign_keys = ON')
  t.after(() => { rival.close(); connection.close(); rmSync(dir, { recursive: true, force: true }) })
  const db = drizzle(connection)
  for (const id of ['u1', 'u2']) db.insert(users).values({ id, userName: id, email: id + '@example.invalid', firstName: id, lastName: 'Fixture' }).run()
  for (const id of ['t1', 't2']) db.insert(teams).values({ id, name: id }).run()
  for (const [index, context] of [a, b, other].entries()) {
    const id = context.athleteProfileId
    db.insert(teamMemberships).values({ id: 'm' + id, userId: context.userId, teamId: context.teamId, preset: 'athlete', effectiveFrom: '2026-01-01' }).run()
    db.insert(athleteProfiles).values({ id, userId: context.userId, teamId: context.teamId, firstName: id, dni: String(index + 100) }).run()
    db.insert(athleteBillingTerms).values({ id: 'terms-' + id, athleteId: id, monthlyAmountMinor: 10000, currency: 'ARS', effectiveFrom: '2026-01-01' }).run()
    db.insert(monthlyCharges).values({ id: 'charge-' + id, athleteId: id, billingTermsId: 'terms-' + id, year: 2026, month: 12, baseAmountMinor: 10000, amountDueMinor: 10000, currency: 'ARS', baseDueDate: '2026-12-20', effectiveDueDate: '2026-12-20' }).run()
  }
  let access: RequireAuthenticatedActionResult = { status: 'authenticated', userId: a.userId }
  let teamId = a.teamId
  let time = at
  const deps = {
    connection,
    requireAccess: async () => access,
    resolveActiveTeam: async () => ({ status: 'resolved' as const, teamId }),
    now: () => new Date(time),
  }
  const all = () => connection.prepare('SELECT * FROM notification_episodes ORDER BY created_at, id').all()
  function pay(context = a) {
    db.insert(paymentRevisions).values({ id: 'revision-' + context.athleteProfileId, paymentId: 'payment-' + context.athleteProfileId, monthlyChargeId: 'charge-' + context.athleteProfileId, amountMinor: 10000, paymentMethod: 'cash', paidAt: '2026-12-10' }).run()
  }
  return { connection, rival, deps, all, pay, setAccess: (v: RequireAuthenticatedActionResult) => { access = v }, setTeam: (v: string) => { teamId = v }, setTime: (v: string) => { time = v } }
}

async function serviceFactory() {
  // Intentionally absent on dev: I1 must provide the real SQLite service.
  return (await import('@/lib/notifications/sqlite-notifications')).createSqliteNotificationService
}

test('KAN-898 explicit reconciliation creates one active episode, reading is pure, marking read does not resolve, and identical observation preserves identity', async t => {
  const create = await serviceFactory()
  const f = fixture(t)
  const service = create(f.deps)
  const initial = await service.readActive(a)
  assert.equal(initial.status, 'loaded')
  assert.equal(initial.active, null)
  assert.deepEqual(f.all(), [])
  const first = await service.reconcile(a)
  assert.equal(first.status, 'verified')
  assert.equal(first.active?.conditionCode, 'current_pending')
  assert.equal(first.active?.periodKey, '2026-12')
  assert.equal(first.active?.destinationKey, 'membership_account')
  assert.equal(first.unreadCount, 1)
  assert.ok(first.active?.id)
  const id = first.active!.id
  const beforeRead = f.all()
  await service.readActive(a)
  assert.deepEqual(f.all(), beforeRead)
  assert.equal((await service.markRead(a, id)).status, 'updated')
  const read = await service.reconcile(a)
  assert.equal(read.active?.id, id)
  assert.ok(read.active?.readAt)
  assert.equal(read.active?.resolvedAt, null)
  assert.equal(read.unreadCount, 0)
  const snapshot = f.all()
  await service.markRead(a, id)
  await service.reconcile(a)
  assert.deepEqual(f.all(), snapshot)
})

test('KAN-898 semantic transition creates a new unread episode; failed insert rolls back closing the old episode; verified settlement resolves', async t => {
  const create = await serviceFactory()
  const f = fixture(t)
  const service = create(f.deps)
  const pending = await service.reconcile(a)
  assert.equal(pending.active?.conditionCode, 'current_pending')
  const before = f.all()
  f.setTime('2026-12-21T15:00:00.000Z')
  f.connection.exec("CREATE TRIGGER fixture_reject_episode BEFORE INSERT ON notification_episodes BEGIN SELECT RAISE(ABORT, 'fixture transition failure'); END")
  const failed = await service.reconcile(a)
  assert.equal(failed.status, 'error')
  assert.equal(failed.active, null)
  assert.equal(failed.unreadCount, null)
  assert.deepEqual(f.all(), before)
  f.connection.exec('DROP TRIGGER fixture_reject_episode')
  const overdue = await service.reconcile(a)
  assert.equal(overdue.active?.conditionCode, 'current_overdue')
  assert.notEqual(overdue.active?.id, pending.active?.id)
  assert.equal(overdue.unreadCount, 1)
  assert.equal(f.all().length, 2)
  f.pay()
  const settled = await service.reconcile(a)
  assert.equal(settled.status, 'verified')
  assert.equal(settled.active, null)
  assert.equal(settled.unreadCount, 0)
  assert.equal((f.connection.prepare('SELECT count(*) AS n FROM notification_episodes WHERE resolved_at IS NULL').get() as { n: number }).n, 0)
})

test('KAN-898 unknown and read failure preserve durable episode but cannot claim current debt or a verified count', async t => {
  const create = await serviceFactory()
  const f = fixture(t)
  const service = create(f.deps)
  const first = await service.reconcile(a)
  assert.equal(first.active?.conditionCode, 'current_pending')
  const before = f.all()
  f.connection.prepare("UPDATE monthly_charges SET is_deleted = 1 WHERE id = 'charge-a1'").run()
  const unknown = await service.reconcile(a)
  assert.equal(unknown.status, 'unknown')
  assert.equal(unknown.active, null)
  assert.equal(unknown.unreadCount, null)
  assert.deepEqual(f.all(), before)
  f.connection.prepare("UPDATE monthly_charges SET is_deleted = 0 WHERE id = 'charge-a1'").run()
  f.connection.exec('ALTER TABLE payment_revisions RENAME TO fixture_unavailable_payment_revisions')
  const error = await service.reconcile(a)
  assert.equal(error.status, 'error')
  assert.equal(error.active, null)
  assert.equal(error.unreadCount, null)
  assert.deepEqual(f.all(), before)
})

test('KAN-898 every read and write revalidates session, Team and SELF; no other user/team mutation or disclosure', async t => {
  const create = await serviceFactory()
  const f = fixture(t)
  const service = create(f.deps)
  const first = await service.reconcile(a)
  assert.ok(first.active?.id)
  const before = f.all()
  const deny = async (scope = a) => {
    assert.equal((await service.readActive(scope)).status, 'denied')
    assert.equal((await service.reconcile(scope)).status, 'denied')
    assert.equal((await service.markRead(scope, first.active!.id)).status, 'denied')
    assert.deepEqual(f.all(), before)
  }
  await deny(b)
  await deny(other)
  for (const reason of ['anonymous', 'unlinked', 'invalid'] as const) {
    f.setAccess({ status: 'forbidden', reason })
    await deny()
  }
  f.setAccess({ status: 'authenticated', userId: a.userId })
  for (const preset of ['coach', 'assistant', 'admin']) {
    f.connection.prepare("UPDATE team_memberships SET preset = ? WHERE id = 'ma1'").run(preset)
    await deny()
  }
  f.connection.prepare("UPDATE team_memberships SET preset = 'athlete', is_active = 0 WHERE id = 'ma1'").run()
  await deny()
  f.connection.prepare("UPDATE team_memberships SET is_active = 1 WHERE id = 'ma1'").run()
  for (const column of ['is_active', 'is_deleted']) {
    f.connection.exec("UPDATE athlete_profiles SET " + column + " = " + (column === 'is_active' ? 0 : 1) + " WHERE id = 'a1'")
    await deny()
    f.connection.exec("UPDATE athlete_profiles SET " + column + " = " + (column === 'is_active' ? 1 : 0) + " WHERE id = 'a1'")
  }
  f.setTeam(b.teamId)
  await deny()
  assert.equal((await service.markRead(b, first.active!.id)).status, 'denied')
  assert.deepEqual(f.all(), before)
  const ownB = await service.reconcile(b)
  assert.equal(ownB.status, 'verified')
  assert.notEqual(ownB.active?.id, first.active?.id)
})

test('KAN-898 overlapping reconciliations on separate connections converge; SQLite itself rejects a second active episode', async t => {
  const create = await serviceFactory()
  const f = fixture(t)
  const services = [create(f.deps), create({ ...f.deps, connection: f.rival })]
  const [left, right] = await Promise.all(services.map(service => service.reconcile(a)))
  assert.equal(left.status, 'verified')
  assert.equal(right.status, 'verified')
  assert.ok(left.active?.id)
  assert.equal(left.active?.id, right.active?.id)
  assert.equal(f.all().length, 1)
  const columns = (f.connection.pragma('table_info(notification_episodes)') as { name: string }[]).map(column => column.name)
  assert.ok(columns.includes('id'))
  const quoted = columns.map(column => '"' + column.replaceAll('"', '""') + '"')
  const select = quoted.map(column => column === '"id"' ? "'fixture-duplicate'" : column)
  assert.throws(() => f.rival.exec('INSERT INTO notification_episodes (' + quoted.join(', ') + ') SELECT ' + select.join(', ') + ' FROM notification_episodes WHERE resolved_at IS NULL'), /UNIQUE constraint failed/i)
  assert.equal(f.all().length, 1)
})

test('KAN-898 samples economic facts under SQLite write serialization; competing payment cannot interleave the snapshot and transition', async t => {
  const create = await serviceFactory()
  const f = fixture(t)
  let witnessed = false
  const service = create({ ...f.deps, now: () => {
    assert.equal(f.connection.inTransaction, true, 'civil cutoff must be taken inside the serialized reconciliation')
    assert.throws(() => f.rival.exec('BEGIN IMMEDIATE'), /locked|busy/i)
    witnessed = true
    return new Date(at)
  } })
  const current = await service.reconcile(a)
  assert.equal(current.status, 'verified')
  assert.equal(current.active?.conditionCode, 'current_pending')
  assert.equal(witnessed, true)
  f.pay()
  const settled = await service.reconcile(a)
  assert.equal(settled.status, 'verified')
  assert.equal(settled.active, null)
})

test('KAN-898 delayed request re-reads the economic facts after a newer reconciliation instead of overwriting it', async t => {
  const create = await serviceFactory()
  const f = fixture(t)
  const newer = create(f.deps)
  const first = await newer.reconcile(a)
  assert.ok(first.active)
  let release!: () => void
  let entered!: () => void
  const blocked = new Promise<void>(resolve => { release = resolve })
  const started = new Promise<void>(resolve => { entered = resolve })
  const delayed = create({ ...f.deps, connection: f.rival, requireAccess: async () => {
    entered()
    await blocked
    return { status: 'authenticated' as const, userId: a.userId }
  } })
  const oldRequest = delayed.reconcile(a)
  await started
  f.pay()
  const paid = await newer.reconcile(a)
  assert.equal(paid.status, 'verified')
  assert.equal(paid.active, null)
  const snapshot = f.all()
  release()
  const late = await oldRequest
  assert.equal(late.status, 'verified')
  assert.equal(late.active, null)
  assert.deepEqual(f.all(), snapshot)
})

test('KAN-898 canonical prior overdue debt takes priority over the current period and resolves into a new current pending episode only after verified payment', async t => {
  const create = await serviceFactory()
  const f = fixture(t)
  const db = drizzle(f.connection)
  db.insert(monthlyCharges).values({
    id: 'november-a1', athleteId: a.athleteProfileId, billingTermsId: 'terms-a1',
    year: 2026, month: 11, baseAmountMinor: 10000, amountDueMinor: 10000,
    currency: 'ARS', baseDueDate: '2026-11-20', effectiveDueDate: '2026-11-20',
  }).run()
  const service = create(f.deps)
  const prior = await service.reconcile(a)
  assert.equal(prior.status, 'verified')
  assert.equal(prior.active?.conditionCode, 'prior_overdue_debt')
  assert.equal(prior.unreadCount, 1)
  assert.ok(prior.active?.id)
  await service.markRead(a, prior.active!.id)
  const unchanged = await service.reconcile(a)
  assert.equal(unchanged.active?.id, prior.active?.id)
  assert.equal(unchanged.unreadCount, 0)
  db.insert(paymentRevisions).values({
    id: 'pay-november-revision', paymentId: 'pay-november',
    monthlyChargeId: 'november-a1', amountMinor: 10000,
    paymentMethod: 'cash', paidAt: '2026-12-10',
  }).run()
  const current = await service.reconcile(a)
  assert.equal(current.status, 'verified')
  assert.equal(current.active?.conditionCode, 'current_pending')
  assert.notEqual(current.active?.id, prior.active?.id)
  assert.equal(current.unreadCount, 1)
  assert.equal(f.all().length, 2)
})

test('KAN-898 verified H2 subject and session preconditions are checked on every operation; relinking revokes the old context', async t => {
  const create = await serviceFactory()
  const f = fixture(t)
  const db = drizzle(f.connection)
  db.insert(externalIdentityLinks).values({ id: 'fixture-link', userId: a.userId, provider: 'supabase', subject: 'fixture-subject' }).run()
  let sessionKey = 'session-a'
  const service = create({ ...f.deps, requireAccess: async () => ({
    status: 'authenticated' as const, userId: a.userId, provider: 'supabase', subject: 'fixture-subject', sessionKey,
  }), resolveActiveTeam: async () => ({ status: 'resolved', teamId: a.teamId, persistedTeamId: a.teamId }) })
  const scope = await service.resolveScope(a)
  assert.ok(scope && scope.sessionKey === sessionKey)
  const first = await service.reconcile(scope)
  assert.equal(first.status, 'verified')
  assert.ok(first.active)
  const snapshot = f.all()
  sessionKey = 'session-b'
  assert.equal((await service.reconcile(scope)).status, 'denied')
  assert.equal((await service.readActive(scope)).status, 'denied')
  assert.equal((await service.markRead(scope, first.active.id)).status, 'denied')
  const nextScope = await service.resolveScope(a)
  assert.ok(nextScope && nextScope.sessionKey === sessionKey)
  f.connection.prepare("UPDATE external_identity_links SET is_deleted = 1 WHERE id = 'fixture-link'").run()
  assert.equal((await service.reconcile(nextScope)).status, 'denied')
  assert.equal((await service.markRead(nextScope, first.active.id)).status, 'denied')
  assert.deepEqual(f.all(), snapshot)
})

test('KAN-898 independent connection holds a payment transaction; reconciliation cannot write from an unlocked or stale observation', async t => {
  const create = await serviceFactory()
  const f = fixture(t)
  const service = create({ ...f.deps, connection: f.rival })
  const pending = await service.reconcile(a)
  assert.equal(pending.active?.conditionCode, 'current_pending')
  const before = f.all()
  f.connection.exec('BEGIN IMMEDIATE')
  try {
    f.pay()
    const blocked = await service.reconcile(a)
    assert.equal(blocked.status, 'error')
    assert.equal(blocked.active, null)
    assert.deepEqual(f.all(), before)
    f.connection.exec('COMMIT')
  } finally {
    if (f.connection.inTransaction) f.connection.exec('ROLLBACK')
  }
  const later = await service.reconcile(a)
  assert.equal(later.status, 'verified')
  assert.equal(later.active, null)
})


test('KAN-899 durable resolved history is independent of current condition, read status and a new service instance', async t => {
  const create = await serviceFactory()
  const f = fixture(t)
  const service = create(f.deps)
  const first = await service.reconcile(a)
  assert.ok(first.active)
  await service.markRead(a, first.active.id)
  f.setTime('2026-12-21T15:00:00.000Z')
  const second = await service.reconcile(a)
  assert.ok(second.active)
  assert.notEqual(second.active.id, first.active.id)
  f.setTime('2026-12-22T15:00:00.000Z')
  f.pay()
  const settled = await service.reconcile(a)
  assert.equal(settled.status, 'verified')
  assert.equal(settled.active, null)
  assert.equal(settled.unreadCount, 0)

  const reentered = create({ ...f.deps, connection: f.rival })
  const snapshot = f.all()
  const history = await reentered.readHistory(a)
  assert.equal(history.status, 'loaded')
  assert.deepEqual(history.episodes.map(({ id }) => id), [second.active.id, first.active.id])
  assert.equal(history.nextCursor, null)
  assert.equal(history.episodes[0]?.resolutionReason, 'condition_cleared')
  assert.equal(history.episodes[0]?.readAt, null)
  assert.equal(history.episodes[1]?.resolutionReason, 'condition_changed')
  assert.ok(history.episodes[1]?.readAt)
  assert.ok(history.episodes.every(episode => episode.resolvedAt && episode.destinationKey === 'membership_account'))
  assert.deepEqual(f.all(), snapshot, 'history read cannot mutate or reconcile')
  assert.equal((await reentered.markRead(a, second.active.id)).status, 'updated')
  const readHistory = await reentered.readHistory(a)
  assert.ok(readHistory.episodes[0]?.readAt)
  assert.equal(readHistory.episodes[0]?.resolvedAt, history.episodes[0]?.resolvedAt)
  assert.equal(readHistory.episodes[0]?.resolutionReason, history.episodes[0]?.resolutionReason)
  const afterRead = f.all()
  await reentered.markRead(a, second.active.id)
  assert.deepEqual(f.all(), afterRead)
  assert.equal((await reentered.reconcile(a)).unreadCount, 0)

  // A void revision restores the original economic condition without reopening
  // or overwriting a resolved episode. It starts a new unread episode.
  f.setTime('2026-12-23T15:00:00.000Z')
  const db = drizzle(f.connection)
  f.connection.prepare("UPDATE payment_revisions SET is_current = 0 WHERE id = 'revision-a1'").run()
  db.insert(paymentRevisions).values({
    id: 'revision-a1-voided', paymentId: 'payment-a1', monthlyChargeId: 'charge-a1',
    amountMinor: 10000, paymentMethod: 'cash', paidAt: '2026-12-10', voided: true,
  }).run()
  const recurrence = await reentered.reconcile(a)
  assert.equal(recurrence.active?.conditionCode, 'current_overdue')
  assert.notEqual(recurrence.active?.id, second.active.id)
  assert.equal(recurrence.active?.readAt, null)
  assert.equal(recurrence.unreadCount, 1)
  assert.deepEqual((await reentered.readHistory(a)).episodes, readHistory.episodes)
})

test('KAN-899 period expiration is not settlement, prior debt persists across months and unknown/error do not masquerade as active debt', async t => {
  const create = await serviceFactory()
  const f = fixture(t)
  const service = create(f.deps)
  // A December charge with an extension beyond January's cutoff is still
  // pending in H4; H5 cannot classify it as prior overdue at that cutoff.
  f.connection.prepare("UPDATE monthly_charges SET effective_due_date = '2027-01-20' WHERE id = 'charge-a1'").run()
  const december = await service.reconcile(a)
  assert.equal(december.active?.conditionCode, 'current_pending')
  f.setTime('2027-01-10T15:00:00.000Z')
  const january = await service.reconcile(a)
  assert.equal(january.status, 'unknown')
  assert.equal(january.active, null)
  assert.equal(january.unreadCount, null)
  const expired = await service.readHistory(a)
  assert.equal(expired.episodes.length, 1)
  assert.equal(expired.episodes[0]?.id, december.active?.id)
  assert.equal(expired.episodes[0]?.resolutionReason, 'period_ended')

  f.setTime('2027-01-21T15:00:00.000Z')
  const prior = await service.reconcile(a)
  assert.equal(prior.active?.conditionCode, 'prior_overdue_debt')
  assert.ok(prior.active)
  await service.markRead(a, prior.active.id)
  f.setTime('2027-02-10T15:00:00.000Z')
  const february = await service.reconcile(a)
  assert.equal(february.active?.id, prior.active.id)
  assert.equal(february.unreadCount, 0)
  const beforeError = f.all()
  f.connection.exec('ALTER TABLE payment_revisions RENAME TO fixture_unavailable_payment_revisions')
  const failed = await service.reconcile(a)
  assert.equal(failed.status, 'error')
  assert.equal(failed.active, null)
  assert.equal(failed.unreadCount, null)
  assert.deepEqual((await service.readHistory(a)).episodes, expired.episodes)
  assert.deepEqual(f.all(), beforeError)
})

test('KAN-899 history reauthorizes same-user Team, different user and relinked profile; re-entry does not transfer old ownership', async t => {
  const create = await serviceFactory()
  const f = fixture(t)
  const service = create(f.deps)
  const first = await service.reconcile(a)
  assert.ok(first.active)
  f.setTime('2026-12-21T15:00:00.000Z')
  await service.reconcile(a)
  const historyA = await service.readHistory(a)
  assert.equal(historyA.episodes[0]?.id, first.active.id)
  const beforeDeny = f.all()
  assert.equal((await service.readHistory(b)).status, 'denied')
  assert.equal((await service.readHistory(other)).status, 'denied')
  assert.equal((await service.markRead(b, first.active.id)).status, 'denied')
  assert.deepEqual(f.all(), beforeDeny)

  f.setTeam(b.teamId)
  assert.equal((await service.readHistory(a)).status, 'denied')
  assert.deepEqual((await service.readHistory(b)).episodes, [])
  assert.equal((await service.markRead(b, first.active.id)).status, 'denied')
  f.setTeam(a.teamId)
  assert.deepEqual((await create({ ...f.deps, connection: f.rival }).readHistory(a)).episodes, historyA.episodes)
  f.setAccess({ status: 'authenticated', userId: other.userId })
  assert.equal((await service.readHistory(a)).status, 'denied')
  assert.deepEqual((await service.readHistory(other)).episodes, [])
  f.setAccess({ status: 'authenticated', userId: a.userId })
  f.connection.prepare("UPDATE team_memberships SET is_active = 0 WHERE id = 'ma1'").run()
  assert.equal((await service.readHistory(a)).status, 'denied')
  assert.equal((await service.markRead(a, first.active.id)).status, 'denied')
  f.connection.prepare("UPDATE team_memberships SET is_active = 1 WHERE id = 'ma1'").run()
  assert.deepEqual((await service.readHistory(a)).episodes, historyA.episodes)

  const db = drizzle(f.connection)
  db.insert(users).values({ id: 'u3', userName: 'u3', email: 'u3@example.invalid', firstName: 'New', lastName: 'Fixture' }).run()
  db.insert(teamMemberships).values({ id: 'm3', userId: 'u3', teamId: a.teamId, preset: 'athlete', effectiveFrom: '2026-01-01' }).run()
  f.connection.prepare("UPDATE athlete_profiles SET user_id = 'u3' WHERE id = 'a1'").run()
  assert.equal((await service.readHistory(a)).status, 'denied')
  f.setAccess({ status: 'authenticated', userId: 'u3' })
  const replacement = { ...a, userId: 'u3' }
  assert.equal((await service.readHistory(replacement)).status, 'loaded')
  assert.deepEqual((await service.readHistory(replacement)).episodes, [])
  assert.equal((await service.markRead(replacement, first.active.id)).status, 'denied')
  const fresh = await service.reconcile(replacement)
  assert.equal(fresh.status, 'verified')
  assert.ok(fresh.active && fresh.active.id !== first.active.id)
  assert.equal(fresh.unreadCount, 1)
})

test('KAN-899 history has stable bounded cursor pagination with no loss, duplicate or cross-scope disclosure', async t => {
  const create = await serviceFactory()
  const f = fixture(t)
  const service = create(f.deps)
  const ids: string[] = []
  const start = await service.reconcile(a)
  assert.ok(start.active)
  ids.push(start.active.id)
  for (let i = 1; i <= 23; i++) {
    f.setTime(new Date(Date.parse(at) + i * 1000).toISOString())
    f.connection.prepare("UPDATE monthly_charges SET effective_due_date = ? WHERE id = 'charge-a1'").run(i % 2 ? '2026-12-01' : '2026-12-20')
    const state = await service.reconcile(a)
    assert.equal(state.status, 'verified')
    assert.ok(state.active)
    ids.push(state.active.id)
  }
  const before = f.all()
  const first = await service.readHistory(a)
  assert.equal(first.status, 'loaded')
  assert.equal(first.episodes.length, 20)
  assert.ok(first.nextCursor)
  const second = await service.readHistory(a, first.nextCursor)
  assert.equal(second.status, 'loaded')
  assert.equal(second.episodes.length, 3)
  assert.equal(second.nextCursor, null)
  assert.deepEqual([...first.episodes, ...second.episodes].map(episode => episode.id), ids.slice(0, -1).reverse())
  assert.deepEqual(f.all(), before)
  f.setTeam(b.teamId)
  assert.equal((await service.readHistory(a, first.nextCursor)).status, 'denied')
  assert.deepEqual((await service.readHistory(b, first.nextCursor)).episodes, [])
})

test('KAN-899 a server clock older than a resolved reconciliation cannot reopen a historical condition', async t => {
  const create = await serviceFactory()
  const f = fixture(t)
  const service = create(f.deps)
  await service.reconcile(a)
  f.setTime('2026-12-22T15:00:00.000Z')
  f.pay()
  await service.reconcile(a)
  const before = f.all()
  f.connection.prepare("UPDATE payment_revisions SET is_current = 0 WHERE id = 'revision-a1'").run()
  drizzle(f.connection).insert(paymentRevisions).values({
    id: 'revision-a1-voided', paymentId: 'payment-a1', monthlyChargeId: 'charge-a1',
    amountMinor: 10000, paymentMethod: 'cash', paidAt: '2026-12-10', voided: true,
  }).run()
  f.setTime('2026-12-21T15:00:00.000Z')
  const stale = await service.reconcile(a)
  assert.equal(stale.status, 'error')
  assert.equal(stale.active, null)
  assert.equal(stale.unreadCount, null)
  assert.deepEqual(f.all(), before)
})
