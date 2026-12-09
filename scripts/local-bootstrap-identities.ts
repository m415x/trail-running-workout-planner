import type Database from 'better-sqlite3'
import { randomUUID } from 'node:crypto'

export type LocalIdentity = { preset: 'coach' | 'athlete'; subject: string; email: string }
type Row = { id: string; [key: string]: unknown }

export function provisionLocalIdentities(db: Database.Database, identities: readonly LocalIdentity[], now = new Date().toISOString()): void {
  if (identities.length !== 2 || new Set(identities.map(i => i.preset)).size !== 2
    || !identities.some(i => i.preset === 'coach') || !identities.some(i => i.preset === 'athlete')
    || new Set(identities.map(i => i.subject.toLowerCase())).size !== 2
    || new Set(identities.map(i => i.email.trim().toLowerCase())).size !== 2
    || identities.some(i => !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(i.subject) || !i.email.trim())) {
    throw new Error('Local bootstrap: two distinct verified identities required')
  }
  const all = (sql: string, ...args: string[]) => db.prepare(sql).all(...args) as Row[]
  db.transaction(() => {
    if (!db.prepare("SELECT id FROM teams WHERE id='team_1' AND is_deleted=0").get()
      || !db.prepare("SELECT id FROM athlete_groups WHERE id='team_1_S2' AND team_id='team_1' AND is_deleted=0 AND is_active=1").get()) {
      throw new Error('Local bootstrap: expected active development Team and Group missing')
    }
    for (const actor of identities) {
      const subject = actor.subject.toLowerCase()
      const email = actor.email.trim().toLowerCase()
      const links = all("SELECT * FROM external_identity_links WHERE provider='supabase' AND lower(subject)=?", subject)
      const users = all('SELECT * FROM users WHERE lower(email)=?', email)
      if (links.length > 1 || users.length > 1) throw new Error('Local bootstrap: identity collision')
      const link = links[0]
      if (link) {
        const user = all('SELECT * FROM users WHERE id=?', String(link.user_id))[0]
        if (!user || user.is_deleted !== 0 || link.is_deleted !== 0 || link.subject !== subject
          || users[0]?.id !== user.id || all('SELECT id FROM external_identity_links WHERE user_id=?', user.id).length !== 1) {
          throw new Error('Local bootstrap: existing identity collision')
        }
        const members = all('SELECT * FROM team_memberships WHERE user_id=?', user.id)
        const profiles = all('SELECT * FROM athlete_profiles WHERE user_id=?', user.id)
        const m = members[0]
        const p = profiles[0]
        if (members.length !== 1 || m?.team_id !== 'team_1' || m.preset !== actor.preset
          || m.is_active !== 1 || m.is_deleted !== 0 || typeof m.effective_from !== 'string'
          || m.effective_from > now || m.effective_until !== null
          || (actor.preset === 'coach' ? profiles.length !== 0 : profiles.length !== 1
            || p?.team_id !== 'team_1' || p.group_id !== 'team_1_S2' || p.is_active !== 1 || p.is_deleted !== 0)
          || all('SELECT id FROM authorization_grants WHERE beneficiary_user_id=?', user.id).length !== 0) {
          throw new Error('Local bootstrap: existing membership or profile conflict')
        }
        continue
      }
      // An email match alone is never authority to link a preexisting User.
      if (users.length) throw new Error('Local bootstrap: email collision; explicit reconciliation required')
      const userId = randomUUID()
      db.prepare('INSERT INTO users(id,user_name,email,first_name,last_name,created_at,updated_at) VALUES (?,?,?,?,?,?,?)')
        .run(userId, 'local.' + userId, email, 'Development', actor.preset, now, now)
      db.prepare("INSERT INTO external_identity_links(id,user_id,provider,subject,created_at,updated_at) VALUES (?,?,'supabase',?,?,?)")
        .run(randomUUID(), userId, subject, now, now)
      db.prepare("INSERT INTO team_memberships(id,user_id,team_id,preset,effective_from,is_active,created_at,updated_at) VALUES (?,?,'team_1',?,?,1,?,?)")
        .run(randomUUID(), userId, actor.preset, now, now, now)
      if (actor.preset === 'athlete') {
        db.prepare("INSERT INTO athlete_profiles(id,user_id,team_id,group_id,dni,first_name,last_name,contact_email,created_at,updated_at) VALUES (?,?,'team_1','team_1_S2',?,?,?,?,?,?)")
          .run(randomUUID(), userId, 'DEV-' + userId, 'Development', 'Athlete', email, now, now)
      }
    }
    if (db.pragma('foreign_key_check') instanceof Array && (db.pragma('foreign_key_check') as unknown[]).length) {
      throw new Error('Local bootstrap: foreign key violation')
    }
  }).immediate()
}
