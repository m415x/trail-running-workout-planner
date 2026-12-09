# Persistent local development bootstrap (KAN-884)

Run only in the original Git repository, with the compatible integrated code and migrations and all Next.js/SQLite users stopped. No new worktree or external persistent fixture. The root sqlite.db is the sole development database.

Configure the existing .env.local with the same public Supabase URL/key used by Next.js, and explicitly select two existing accounts using TRWP_LOCAL_COACH_EMAIL, TRWP_LOCAL_COACH_PASSWORD, TRWP_LOCAL_ATHLETE_EMAIL, TRWP_LOCAL_ATHLETE_PASSWORD. Do not commit this file. Alternatively supply the four variables via local shell environment; do not put passwords in command arguments or shell history. Use only operator-approved development identities. EPT_IDENTITY_BACKEND must be sqlite or unset; scenario variables must be unset. No account creation, email-based auto-linking or production authorization changes.

```bash
pn db:local:bootstrap --apply
pn dev
```

The command verifies both actual Supabase identities before staging, validates existing migration history as a canonical prefix, retains a consistent SQLite backup under ignored .local-bootstrap, applies the official upgrade on an internally managed staging copy, seeds the official demo dataset only when all application tables are empty, verifies physical schema and canonical full history, creates/reuses compatible explicit H1 links and H3 memberships atomically and publishes the verified SQLite via same-volume rename. No direct drizzle-kit push workaround; the official fresh-database initializer retains its existing internal schema creation path. Existing populated data are not reseeded. No H4B actor provisioner or synthetic realized evidence is invoked. A new Athlete has its own S2 profile, not another fixture athlete's historical records. Any existing incompatible account, membership, grant, profile, history or absent active Team/Group fails closed. Do not repair history manually. A subsequent compatible execution does not reseed or duplicate identities; backups are retained and can be managed by the operator. No automatic rollback of separately applied migrations is promised. Stop all SQLite users throughout publication; the file hash and sidecars are checked immediately before replacement, not a substitute for offline operation.

After successful bootstrap, use pn dev routinely; do not rerun bootstrap just to restart Next. Sign in independently as Coach and Athlete, verify the expected audience and Team data, verify Athlete cannot open Coach routes and SELF is scoped to its own profile, and restart without seeding. SDK identity proof is not authenticated Next.js acceptance. No beta authorization follows from this local setup.
