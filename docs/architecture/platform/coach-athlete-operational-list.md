# Coach Athletes operational list — KAN-894

Implementation contract (integrated via PR #89 on 2026-12-24; see [story handoff](../../handoffs/kan-894.md) for integration/evidence status). This is the Athletes-specific read boundary, not a universal table abstraction.

## Authority and persistence

`app/[locale]/dashboard/athletes/page.tsx` calls `getAthletesByTeam` with normalized URL criteria only. The Server Action resolves H2 authentication, active Team context and H4A `athlete.admin.manage` with TEAM scope. Only an allowed result supplies the server-owned Team ID to `createAthleteAdministrativeListQuery`. URL, filters and selected values confer no authorization. Denied/invalid-context/error outcomes expose no rows, totals or group options; the existing independent individual mutation guards remain unchanged.

The SQLite reader in `lib/athletes/athlete-administrative-list-query.ts` scopes nondeleted profiles and nondeleted group options to the authorized Team. It performs count, optional unfiltered Team count, SQL ordered LIMIT/OFFSET and scoped group options inside a synchronous read transaction; no full collection serialization or per-row reads. Group join uses Team scope; ungrouped means null AthleteProfile.groupId. The SQL normalized name expression mirrors canonical profile name-pair precedence, then linked User fallback, then missing. Page records are projected via `projectAthleteAdministrativeRead`, never medical/physiology payloads. SQLite deterministic Unicode folding function is connection-local, not a schema migration or index. Existing identity/phone/contact provenance and nullable User linkage are preserved.

## Query and interaction

`lib/athletes/athlete-list-criteria.ts` validates/caps input; name search is case/accent insensitive, whitespace-normalized, AND across terms, literal substring (no email or identifier search). Group IDs / ungrouped and statuses use OR in each dimension, AND across dimensions. Name ascending/descending or group then name; normalized lexical keys, missing names last, ID stable tie-break. Page size 25/50/100 (default 25), page >=1 and clamped after scoped count; invalid inputs normalize safely. Canonical serialization carries only supported criteria, never Team/actor or arbitrary return URL.

Explicit GET Apply, shared URL criteria and page navigation; new filter submission resets page. Detail links preserve safe serialized criteria; explicit return and browser history restore list context. Server-rendered navigation rather than a client fetch race. Group and status filter popovers provide selection count/label and clear; repeated hidden form fields preserve GET semantics. Empty filter selection means all. No athlete selection or mass operations. Keep semantic labels, keyboard/focus, ES/EN and responsive desktop/mobile presentation. Distinguish authorized empty Team, zero matches, denied, invalid context, loading and error.

## Boundaries and limitations

No new dependencies, migrations, persisted search metadata, index, identity or infrastructure changes. Current runtime SQLite only; no claim of PostgreSQL parity/RLS/production or beta certification. Candidate performance targets remain evaluation targets, not SLA; the approved synthetic experiment used a modeled projection and not end-to-end UI. No actual representative population or numerical browser p95 supplied. This is not authorization for GRP-LIST, PLN-LIST or A3. See [KAN-565 research](../../research/kan-565-operational-list-discovery.md).
