import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { test } from 'node:test'
import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import * as schema from '@/db/schema'
import { athleteListQuery, readAthleteListParams } from '@/lib/athletes/athlete-list-criteria'

type Criteria = {
  search: string
  groupIds: string[]
  includeUngrouped: boolean
  statuses: ('active' | 'inactive')[]
  sort: 'name_asc' | 'name_desc' | 'group_asc'
  page: number
  pageSize: number
}
type Row = {
  id: string
  teamId: string
  userId: string | null
  administrative: {
    name: { firstName: string; lastName: string; source: string } | null
  }
}
type Result = { rows: Row[]; total: number; teamTotal: number; page: number; pageSize: number; groups: { id: string }[] }
const defaults: Criteria = {
  search: '', groupIds: [], includeUngrouped: false, statuses: [],
  sort: 'name_asc', page: 1, pageSize: 25,
}

function fixture() {
  const statements: string[] = []
  const sqlite = new Database(':memory:', { verbose: sql => {
    if (typeof sql === 'string') statements.push(sql)
  } })
  sqlite.exec(`
    CREATE TABLE users (
      id TEXT PRIMARY KEY, is_deleted INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL DEFAULT 'athlete', user_name TEXT NOT NULL,
      email TEXT NOT NULL, first_name TEXT NOT NULL, last_name TEXT NOT NULL, avatar TEXT
    );
    CREATE TABLE athlete_groups (
      id TEXT PRIMARY KEY, is_deleted INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL DEFAULT '',
      category_code TEXT NOT NULL, level_code TEXT NOT NULL,
      team_id TEXT NOT NULL, description TEXT, is_active INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE athlete_profiles (
      id TEXT PRIMARY KEY, is_deleted INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL DEFAULT '',
      user_id TEXT, team_id TEXT NOT NULL, group_id TEXT,
      is_active INTEGER NOT NULL DEFAULT 1, first_name TEXT, last_name TEXT,
      contact_email TEXT, nick_name TEXT, dni TEXT NOT NULL, birthday TEXT,
      phone TEXT, emergency_contact TEXT, emergency_phone TEXT, physiology TEXT, medical TEXT
    );
    INSERT INTO athlete_groups (id,category_code,level_code,team_id) VALUES
      ('g-a','S','1','team-a'), ('g-b','S','2','team-a'), ('g-foreign','S','1','team-b');
    INSERT INTO users (id,user_name,email,first_name,last_name) VALUES
      ('legacy','legacy','legacy@example.invalid','Álvaro','Gómez'),
      ('overridden','overridden','overridden@example.invalid','Álvaro','Gómez');
  `)
  const insert = sqlite.prepare(`
    INSERT INTO athlete_profiles
      (id,team_id,user_id,group_id,is_active,is_deleted,first_name,last_name,dni)
    VALUES (?,?,?,?,?,?,?,?,?)
  `)
  insert.run('a-01','team-a',null,'g-a',1,0,'Álvaro','Gómez','a-01')
  insert.run('a-02','team-a','legacy','g-a',0,0,null,null,'a-02')
  insert.run('a-03','team-a',null,null,0,0,'Álvaro','Gómez','a-03')
  insert.run('a-04','team-a','overridden','g-b',1,0,'Beatriz','Ríos','a-04')
  insert.run('a-05','team-a',null,null,1,0,null,null,'a-05')
  insert.run('deleted','team-a',null,'g-a',1,1,'Álvaro','Gómez','deleted')
  insert.run('foreign','team-b',null,'g-foreign',1,0,'Álvaro','Gómez','foreign')
  for (let i = 0; i < 26; i++) {
    const id = 'bulk-' + String(i).padStart(2, '0')
    insert.run(id,'team-a',null,'g-b',1,0,'Zeta','Zulu',id)
  }
  const snapshot = () => JSON.stringify(sqlite.prepare('SELECT * FROM athlete_profiles ORDER BY id').all())
  statements.length = 0
  return { sqlite, database: drizzle(sqlite, { schema }), statements, snapshot }
}

type Fixture = ReturnType<typeof fixture>
async function reader(f: Fixture): Promise<(input: { teamId: string; criteria: Criteria }) => Promise<Result> | Result> {
  // Keep the first RED a contract assertion instead of a module-resolution preparation failure.
  const modulePath = resolve('lib/athletes/athlete-administrative-list-query.ts')
  assert.ok(existsSync(modulePath), 'missing bounded administrative athlete list query: count/filter/order/page must execute in SQLite')
  const queryModule = await import(pathToFileURL(modulePath).href)
  assert.equal(typeof queryModule.createAthleteAdministrativeListQuery, 'function')
  return queryModule.createAthleteAdministrativeListQuery(f.database)
}

test('KAN-895: authorized Server Action replaces unbounded full list and JS sort with the paginated read', () => {
  const source = readFileSync('app/actions/athlete-actions.ts', 'utf8')
  const start = source.indexOf('export async function getAthletesByTeam')
  const end = source.indexOf('export async function getAthleteById', start)
  assert.ok(start >= 0 && end > start)
  const action = source.slice(start, end)
  assert.match(action, /requireAuthenticatedEptAction/)
  assert.match(action, /requiredScope:\s*['"]team['"]/)
  assert.match(action, /athlete\.admin\.manage/)
  assert.doesNotMatch(action, /athletes\.sort\s*\(/, 'current action sorts an unbounded collection after loading it')
  assert.match(action, /createAthleteAdministrativeListQuery\s*\(/)
  assert.match(action, /authorizationResult\.teamId/)
})

test('KAN-895: name search uses administrative precedence, accent/case folding, AND terms and scoped filters', async () => {
  const f = fixture()
  try {
    const read = await reader(f)
    const before = f.snapshot()
    const run = (criteria: Partial<Criteria>) => read({ teamId: 'team-a', criteria: { ...defaults, ...criteria } })
    const base = await run({ search: '  GOMEZ   alvaro  ' })
    assert.equal(base.total, 3)
    assert.deepEqual(base.rows.map(row => row.id), ['a-01', 'a-02', 'a-03'])
    assert.equal(base.rows[0].userId, null)
    assert.equal(base.rows[0].administrative.name?.source, 'athlete_profile')
    assert.equal(base.rows[1].administrative.name?.source, 'legacy_user')
    const filtered = await run({ search: 'alvaro gomez', groupIds: ['g-a'], includeUngrouped: true, statuses: ['inactive'] })
    assert.deepEqual(filtered.rows.map(row => row.id), ['a-02','a-03'])
    assert.equal(filtered.total, 2)
    const foreign = await run({ groupIds: ['g-foreign'] })
    assert.equal(foreign.total, 0)
    assert.deepEqual(foreign.rows, [])
    const byEmail = await run({ search: 'legacy@example.invalid' })
    assert.equal(byEmail.total, 0)
    assert.deepEqual(byEmail.rows, [])
    const noMatch = await run({ search: 'alvaro nonexistent' })
    assert.equal(noMatch.total, 0)
    assert.deepEqual(noMatch.rows, [])
    const emptyTeam = await read({ teamId: 'team-empty', criteria: defaults })
    assert.equal(emptyTeam.total, 0)
    assert.deepEqual(emptyTeam.rows, [])
    assert.equal(f.snapshot(), before)
  } finally {
    f.sqlite.close()
  }
})

test('KAN-895: bounded server page and count, stable tie-break, out-of-range normalization and Team change', async () => {
  const f = fixture()
  try {
    const read = await reader(f)
    const first = await read({ teamId: 'team-a', criteria: defaults })
    assert.equal(first.total, 31)
    assert.equal(first.rows.length, 25)
    assert.equal(first.rows[0].id, 'a-01')
    assert.deepEqual(first.rows.slice(0,3).map(row => row.id), ['a-01','a-02','a-03'])
    const second = await read({ teamId: 'team-a', criteria: { ...defaults, page: 2 } })
    assert.equal(second.rows.length, 6)
    assert.equal(second.rows.at(-1)?.id, 'a-05', 'missing canonical name sorts last')
    assert.equal(second.rows.at(-1)?.administrative.name, null)
    assert.equal(new Set([...first.rows, ...second.rows].map(row => row.id)).size, 31)
    const outside = await read({ teamId: 'team-a', criteria: { ...defaults, page: 999 } })
    assert.equal(outside.page, 2)
    assert.deepEqual(outside.rows.map(row => row.id), second.rows.map(row => row.id))
    const changed = await read({ teamId: 'team-b', criteria: defaults })
    assert.deepEqual(changed.rows.map(row => row.id), ['foreign'])
    assert.equal(changed.total, 1)
    const statements = f.statements.filter(s => /^select\b/i.test(s.trim()))
    assert.ok(statements.some(s => /count\s*\(/i.test(s) && /team_id/i.test(s)))
    const pageQueries = statements.filter(s => /limit\b/i.test(s))
    assert.ok(pageQueries.length >= 4, 'each nonempty page must have SQL LIMIT')
    assert.ok(pageQueries.every(s => /team_id/i.test(s)))
    assert.ok(statements.length <= 16, 'bounded query count; no per-athlete reads')
    assert.ok(!f.statements.some(s => /^(insert|update|delete)\b/i.test(s.trim())))
  } finally {
    f.sqlite.close()
  }
})

test('KAN-895: manipulated URL criteria cannot select a Team, unbounded size or invalid order', () => {
  const parsed = readAthleteListParams({
    q: '  Álvaro   Gómez ', group: ['g-a','__ungrouped__','g-a','bad/id'],
    status: ['inactive','bogus'], sort: 'DROP TABLE', page: '-4', size: '5000', teamId: 'team-b',
  })
  assert.deepEqual(parsed, {
    search: 'Álvaro Gómez', groupIds: ['g-a'], includeUngrouped: true,
    statuses: ['inactive'], sort: 'name_asc', page: 1, pageSize: 25,
  })
  const url = new URLSearchParams(athleteListQuery({ ...parsed, page: 2 }))
  assert.equal(url.get('page'), '2')
  assert.equal(url.get('q'), 'Álvaro Gómez')
  assert.deepEqual(url.getAll('group'), ['g-a','__ungrouped__'])
  assert.equal(url.has('teamId'), false)
  assert.equal(url.has('size'), false)
  assert.equal(readAthleteListParams({ page: ['1','2'], size: 'Infinity' }).page, 1)
})

test('KAN-895: count and options stay scoped; descending and group order remain deterministic', async () => {
  const f = fixture()
  try {
    const read = await reader(f)
    const run = (criteria: Partial<Criteria>) => read({ teamId: 'team-a', criteria: { ...defaults, ...criteria } })
    const none = await run({ search: 'no-match' })
    assert.equal(none.total, 0)
    assert.equal(none.teamTotal, 31)
    assert.deepEqual(none.groups.map(group => group.id), ['g-a','g-b'])
    const descending = await run({ sort: 'name_desc' })
    assert.equal(descending.rows[0].id, 'bulk-00')
    const grouped = await run({ sort: 'group_asc' })
    assert.deepEqual(grouped.rows.slice(0,2).map(row => row.id), ['a-01','a-02'])
    const onlyInactive = await run({ statuses: ['inactive'] })
    assert.deepEqual(onlyInactive.rows.map(row => row.id), ['a-02','a-03'])
  } finally {
    f.sqlite.close()
  }
})
