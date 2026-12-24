# Architecture index

Architecture documents are the durable contracts for current domain and technical behavior. Read the relevant domain folder before changing implementation.

## Domains

### Competitions

`competitions/` owns competitive identity and catalog-related consumer boundaries.

- `competitions/race-catalog-planning.md` documents catalog selection snapshots plus the KAN-504 read-only RaceCourse → planning-impact projection.

Key competition documents:

- `competitions/race-registration.md` — implemented KAN-281 contract for effective registration, lifecycle, participation/result evidence, historical snapshots, persistence/isolation and Coach/Athlete disclosure.
- `competitions/race-registration-boundary.md` — KAN-275 historical reservation that established the minimum concrete RaceCourse target before KAN-281.

### Realized training

`realized-training/` owns durable performed-training evidence and capture/linkage semantics. Registration or race-result data must not silently create realized training.

- [Realized training corrections and KAN-595 GPX contract](realized-training/realized-training-corrections.md) — stable WorkoutLog identity, observed peak HR, per-metric provenance, revision guards, atomic receipts and PostgreSQL rollout limitation.

### Monitoring

`monitoring/` owns monitoring/analytics contracts built from authoritative evidence.

- `monitoring/athlete-stats-analytics.md` is the completed KAN-264 baseline: consumer-neutral Training Analytics plus explicit Athlete Stats Projection allowlists, preserving known-zero/unknown/insufficient/empty/error semantics.
- `monitoring/field-performance-and-execution-guidance.md` is the Epic 4 contract for canonical 1000 m evidence, lifecycle, RunningReference, factual evolution and safe execution/presentation boundaries.

### Planning

`planning/` owns planning contracts. `CompetitionEntry` remains a planning fact and must not imply individual registration.

- `planning/planning-cohorts.md` documents Sporting group vs Planning subgroup, dated membership, variant lineage and the KAN-504 transactional derivation workflow.

### Memberships

`memberships.md` owns the Epic 5 membership economic foundation and post-Epic consumers: temporal team policy, athlete billing terms, monthly charge snapshots, H2 exceptions, H3 Payment revision history, H4/H5 account/debt projection, and the KAN-581 read-only Athlete Home disclosure boundary.

### H6 — Economic authorization and Athlete SELF debt guard

- [`h6-economic-authorization-athlete-debt-guard.md`](h6-economic-authorization-athlete-debt-guard.md) — completed KAN-609/H6 economic action authorization, reversible prior-month overdue guard, protected SELF writes and DENY/no-mutation acceptance.

### H7A — Author provenance and retained audit

- [`platform/h7a-authorship-audit.md`](platform/h7a-authorship-audit.md) — KAN-610/H7A server actor provenance, immutable retained audit, legacy unknowns and authorization boundaries; KAN-606/H4C remains independent.

### Platform

- [Coach Athletes operational list](platform/coach-athlete-operational-list.md) — KAN-894 scoped server pagination and URL criteria (integrated via PR #89; evidence and closure status in handoff).

- `platform/acceptance-athlete-b-provisioning.md` — KAN-778 local acceptance Athlete B identity and provisioning contract, operational verification and KAN-766 acceptance separation.

`platform/` owns cross-cutting platform/infrastructure contracts.

- `platform/ui-design-system.md` — KAN-507 Brand/UI foundations, authority hierarchy, primitive/pattern ownership and KAN-507 ↔ KAN-508 boundary.
- `platform/internationalization-policy.md` — KAN-506 language, presentation locale, operational timezone, temporal-value and economic-currency consumption boundary.
- `platform/sqlite-local-operations.md` — supported local SQLite bootstrap, upgrade, preservation, drift and rerun lifecycle.
- `platform/identity-and-team-membership.md` — KAN-601 durable identity model: User, ExternalIdentityLink, TeamMembership authority, nullable AthleteProfile linkage, non-destructive lifecycle and persistence evidence boundaries.
- `platform/authentication-session-lifecycle.md` — KAN-602 durable H2 contract for Supabase Auth session states, cookie refresh, login/logout, recovery, safe returns and server-side surface protection.
- `platform/authorization-capabilities-scopes.md` — KAN-603 durable H3 contract for non-hierarchical capability presets, executable SELF/SPORTING_GROUP/TEAM scopes, reserved ASSIGNED_ATHLETES, delegation limits and fail-closed precedence.

## Cross-domain invariants

- `unknown != 0`.
- Missing evidence is not negative evidence.
- Known explicit zero remains zero.
- Historical accepted facts do not silently mutate with live catalog changes.
- `TrainingGoal`, `CompetitionEntry`, `RaceRegistration` and realized training are distinct facts.
- Semantic disclosure and subject authorization are separate boundaries.

## Workflow

For current story/baseline pointers also read `docs/README.md`, `docs/history/epic-3.md` and the current story handoff. Historical plans/handoffs provide traceability but do not override current architecture, code/tests or current Jira scope.
