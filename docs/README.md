# Documentation index

## Approved work in progress — KAN-643 (story branch only)

- [Athlete notification center](architecture/platform/athlete-notifications.md) — approved target contract, not deployed or verified. I1 KAN-898, I2 KAN-899, closure KAN-900; starting dev `c2d14f46241d401f07ab5bed2564c05b0ace34db`. Latest integrated baseline remains KAN-894 until ordinary merge and closure.

## Latest integrated baseline — KAN-894

- [Current handoff](handoffs/current.md), [KAN-894 story handoff](handoffs/kan-894.md), [PR #89](https://github.com/m415x/trail-running-workout-planner/pull/89), ordinary merge `2b7fbadc48897bf61cb16aaaedc3930746c7ee54`. Exact candidate `3d35a749f8ea79cb96d5e0b9d0cba3a37fef1a7f` operator six-gate PASS (351630ms); exact postmerge six-gate PASS (439356ms; Jira 15228). I1, KAN-896 and KAN-894 Finalizada; final checker PASS operator-reported at expected dev `f4ac9b75f65cad8a497144695873a80054d966bc` (Jira 15229–15230). A3 deferred, [architecture](architecture/platform/coach-athlete-operational-list.md), no PG/beta authorization.

## Previous integrated baseline — KAN-595

- [Current handoff](handoffs/current.md), [KAN-595 story handoff](handoffs/kan-595.md), [PR #88](https://github.com/m415x/trail-running-workout-planner/pull/88), ordinary merge `73744b89570b23ac5f89d66c3d0c6f6805866414`. Operator exact candidate six-gate PASS at `bbe5cfce330335331a32c0fadcf126db4746aa0e` (350437ms), exact documentary PR head checker PASS, exact merge postmerge six-gate PASS (286015ms, Jira 15209). I1/I2 and KAN-595 Finalizada; final documentary checker PASS operator-reported at expected dev `38efbd6bf5b8b128458f189d57392e3fc35a23d0`, Jira 15211. PostgreSQL receipt RLS unresolved before PG rollout; no production PG or beta authorization.

## Previous integrated baseline — KAN-647

- [Current handoff](handoffs/current.md), [KAN-647 story handoff](handoffs/kan-647.md), [PR #87](https://github.com/m415x/trail-running-workout-planner/pull/87), merge `e5d89529417e616704aa3fa78bdf4cfe7e6698ec` into dev. Exact functional candidate `cc34f62a2b41e63ab6d4a0b472223ebff5485066` premerge six-gate PASS (395087ms); operator postmerge six-gate PASS (395923ms), remote merge SHA verified, local SHA/status lines not independently supplied. I1–I3, KAN-891 and KAN-647 Finalizada; final checker PASS reported at expected dev `115f8f330557d72aca031fcfb4c6636010dec3bd`, Jira 15188/15189. KAN-889 independently deferred; no beta authorization.

## Previous integrated baseline — KAN-593

- [Current handoff](handoffs/current.md), [PR #86](https://github.com/m415x/trail-running-workout-planner/pull/86), `dev@8a6a55d842927ed8ccf40fea3146b7faeb3a9812`; operator postmerge `pn verify --db` PASS 6/6 (480519 ms). Jira KAN-593/KAN-884 Finalizada; worktree retired, backup and feature ref retained. Final closure publication checker only.

Durable project documentation is organized by purpose. Start here rather than relying on chat history or an old implementation branch.

- [Persistent local development bootstrap](acceptance/local-development-bootstrap.md) — explicit one-time root SQLite preparation; operator acceptance 9/9 PASS; integrated via PR #86.

## Development policy update — 2026-12-09 (KAN-593 integrated)

- [AGENTS.md](../AGENTS.md) and [Harness v2](agent-harness.md): original repository/work branch and root SQLite by default; KAN-885 launcher optional for exceptional isolated acceptance. Historical evidence retained. Policy integrated with KAN-593.

## Previous integrated operational baseline — KAN-885 local acceptance launcher

- [KAN-885 handoff](handoffs/kan-885.md) — [PR #84](https://github.com/m415x/trail-running-workout-planner/pull/84) ordinary merge `556c5092017bfda628c9dd8af9038a8ef9be4316` into `dev`, exact-SHA postmerge six-gate `pn verify --db` PASS (454674 ms, operator-reported), Vercel SUCCESS. [Local runbook](acceptance/kan-885-local-launcher.md). Final postmerge `HANDOFF DOCS: PASS` operator-reported on `dev@4077a499380019380b499056d3aacca3ee2ea62b`; KAN-885 worktree retired with cleanup PASS, other three worktrees and feature branch retained. Jira KAN-885 **Finalizada** (cleanup comment `15143`); feature branch retained. No automatic fixture/identity bootstrap, no beta authorization.

## Worktree SSR authentication preflight — KAN-879 (candidato KAN-593)

- [Runbook: SQLite de worktree y login SSR `invalid`](acceptance/worktree-sqlite-ssr-login-preflight.md) — prevenir el error recurrente por `SQLITE_SCENARIO_MODE` ausente: `SQLITE_DATABASE_PATH` por sí sola **no** cambia la SQLite runtime del servidor Next. Diagnóstico real: SQLite worktree 0 bytes / 0 tablas frente a fixture KAN-855 55 tablas; reinicio desde la misma terminal con escenario habilitado → login Assistant confirmado por operador. No reseed, no permisos nuevos ni DENY HTTP acreditado. [Handoff KAN-593/T3](handoffs/kan-593.md), Jira KAN-879 14990–14991. **Este material documenta el diagnóstico histórico de KAN-879; el launcher KAN-885 es el preflight operativo integrado.**

## Latest integrated maintenance baseline — Next.js 16.4.6 / pnpm 12.21.0

- [PR #83](https://github.com/m415x/trail-running-workout-planner/pull/83) — ordinary merge `3559370983087d4158d6e71c159d7164d6134aa2` into `dev`, candidate `153b6092b7f4c60631c287db9b9c93124732dae2`. Next.js and eslint-config-next 16.4.6, pnpm 12.21.0, historical KAN-853/KAN-854 tests reconciled without altering their evidence. Operator candidate `pn verify --db` PASS 6/6 (730656ms), KAN-855 isolated authenticated smoke PASS 8/8; Vercel pre/postmerge success; no GitHub Actions runs reported. Postmerge local gate and final documentary checker pending. [Current handoff](handoffs/current.md). No new Jira issue or beta authorization.

## Previous integrated product baseline — KAN-871 Global Race Catalog authorization

- [KAN-871 story handoff](handoffs/kan-871.md) — PR #82 ordinary merge `a75d8db7ea9580ed12dfb30af2548e4ccb87a3fa` into `dev`; premerge functional gate at `9d39f4b200b5acc963098ba8bdb2a255b64c9863`, documentary PR head `175b0c6c15baf8385054932e6fd4c11219044b32`, HANDOFF DOCS PASS reported (14788). Exact-SHA postmerge `pn verify --db` PASS 6/6 (293741ms, Jira 14791); Vercel pre/postmerge success, no PR GitHub Actions runs reported or formal human review. [Current integrated handoff](handoffs/current.md); Operator final handoff checker PASS at expected documentary HEAD `0ef9b9dcb84f94272b2c313c8e8ee44d2a2b997a` (Jira 14793, shorthand); KAN-876 and KAN-871 Finalizada (14794–14795). Operator inventory 14796–14797: no registered KAN-871 worktree, no matching sibling directory or local branch reported; no removal needed. Historical retirement command and preservation of unique local resources not independently verified; OS-temp fixture and ignored resources not deleted by agent. Preserve dev, verify/KAN-853-s1 and unrelated historical directories. Final reconciliation-only checker applies to this later documentary HEAD. No beta authorization.

## Previous integrated baseline — KAN-644 Coach Operational Home (KAN-870/T7)

- [KAN-644 Coach Home story handoff](handoffs/kan-644.md) — [PR #81](https://github.com/m415x/trail-running-workout-planner/pull/81), ordinary merge `a6dae557e2bbeb101780b0e53a83ac62524c86e8` into `dev`, candidate `pn verify --db` PASS 6/6 at functional SHA `ecdc9381fbbb9c31b9128e47fedfb8cd108fd79b`, operator `HANDOFF DOCS: PASS` on documentary PR head `b1b09c41e72d9928c03cee96fefe68b8bdc5c4e4`; Vercel success; postmerge local `pn verify --db` **PASS 6/6** at `aa05c16b70a4803e643628823fb86c1838fb4036` (operator, 380218ms); final documentation checker PASS reported at `fac54723bcc159ece25f91e85ac3feb47c9a7dd3` (Jira KAN-870 14737). [T6 acceptance and contractual exceptions](acceptance/kan-869-coach-home-browser-matrix.md): Team A/invalid_context real browser PASS; A→B→A/partial roles/Competition positive/visual error remain unaccredited, narrowly deferred for T6 only. KAN-566/KAN-298/KAN-567 preserve pre-beta gates, including global `saveRaceCatalog` authorization corrected and integrated in KAN-871. **Not beta-ready.** [Current integrated handoff](handoffs/current.md).

## Handoffs

- [KAN-894 — Coach Athletes operational list](handoffs/kan-894.md) — **current integrated baseline**, PR #89, premerge/postmerge exact PASS 6/6, Jira 15225/15228; I1, KAN-896 and KAN-894 Finalizada; final checker PASS reported (15229–15230). A3 deferred.

- [KAN-595 — observed workout peak HR and GPX-assisted capture](handoffs/kan-595.md) — **previous integrated baseline**, PR #88, exact-SHA pre/postmerge six-gate PASS; I1/I2 Finalizada, protected 0031 backup and preserved records, free-workout recovery by ID. Final documentary checker PASS reported; KAN-595 Finalizada (Jira 15211); no PG runtime or beta certification.

- [KAN-647 — Coach/Athlete weekly and longitudinal plan-real follow-up](handoffs/kan-647.md) — **previous integrated baseline**, PR #87 merge `e5d89529417e616704aa3fa78bdf4cfe7e6698ec`; premerge and operator-reported postmerge six-gate PASS, final documentation checker PASS reported and Jira closure confirmed (15188/15189); status-only publication checker applicable. Shared neutral projection, H5B allowlist, AC1–12 scoped PASS; no new two-identity E2E, schema or infrastructure. KAN-889 deferred.

- [KAN-593 — prescripción vertical integrada](handoffs/kan-593.md) — **previous integrated baseline**, [PR #86](https://github.com/m415x/trail-running-workout-planner/pull/86), merge `8a6a55d842927ed8ccf40fea3146b7faeb3a9812`; premerge and exact-SHA postmerge six-gate PASS, [T8 matrix](acceptance/kan-593-t8-matrix.md), [vertical v1](architecture/planning/vertical-prescription.md). Jira KAN-593/KAN-884 Finalizada; worktree retirement PASS. Final closure publication checker only. No beta-ready.

- [KAN-885 — local acceptance launcher integrated handoff](handoffs/kan-885.md) — **previous integrated baseline**: [PR #84](https://github.com/m415x/trail-running-workout-planner/pull/84), ordinary merge `556c5092017bfda628c9dd8af9038a8ef9be4316` into `dev`, exact-SHA postmerge operator `pn verify --db` PASS 6/6 (454674 ms), Vercel SUCCESS. Final documentary checker PASS; worktree KAN-885 retired (3 remaining worktrees preserved), feature branch retained; Jira **Finalizada** (comment `15143`). [Runbook](acceptance/kan-885-local-launcher.md). Persistent local bootstrap delivered in KAN-593.


- [KAN-871 — Global Race Catalog maintenance authorization (integrated)](handoffs/kan-871.md) — functional candidate `9d39f4b200b5acc963098ba8bdb2a255b64c9863`, operator full gate PASS 6/6 (383025ms), real Supabase H2 browser CREATE ALLOW and revoked UPDATE POST DENY with identical logical SQLite snapshot. [Security contract](architecture/competitions/race-catalog.md). Integrated PR #82, exact-SHA postmerge gate PASS 6/6; final documentary checker PASS reported (14793); Jira Finalizada; worktree absence recorded (14796–14797), preservation limitation explicit.

- [KAN-644 — Current integrated Coach Operational Home](handoffs/kan-644.md) — **previous integrated handoff baseline**, [PR #81](https://github.com/m415x/trail-running-workout-planner/pull/81), ordinary merge `a6dae557e2bbeb101780b0e53a83ac62524c86e8` into `dev`; operator `pn verify --db` PASS 6/6 on postmerge integrated documentary baseline `aa05c16b70a4803e643628823fb86c1838fb4036` (380218ms), final documentation checker PASS reported at `fac54723...` (Jira KAN-870 14737). [Current handoff](handoffs/current.md). T6 contractual browser deferrals and KAN-567 pre-beta gates remain open; not beta-ready.

- [KAN-858/T5 — Team H3 prescription-scope correctivo integrado](handoffs/kan-858.md) — [PR #80](https://github.com/m415x/trail-running-workout-planner/pull/80), merge `a933f332b27c43004b6845753ded4a1ce8463f61`. RED Team B causal, GREEN usando Team server-owned, regresiones focales de edición, cross-Team y rollback con límites explícitos; `pn verify --db` PASS 6/6 candidato y PASS postmerge informado por operador. [Current integrated handoff](handoffs/current.md); checker documental final y disposición de worktree pendientes.


- [KAN-851/T5 — KAN-625 ES/EN acceptance integrated](handoffs/kan-851.md) — [ES/EN evidence matrix and limitations](i18n/kan-625-acceptance-matrix.md); [PR #79](https://github.com/m415x/trail-running-workout-planner/pull/79), ordinary merge `1b943c240bed793d0d79c22830c25cdc8b6d0f3f`, local candidate gate 6/6 and documentary handoff PASS operator-reported. Postmerge local gate, final handoff check, Jira parent closeout and worktree disposition pending. KAN-850/T4 Finalizada (Jira 14600).

- [KAN-857/S5 — integrated security closure](handoffs/kan-857.md) — [consolidated S1–S4 evidence and residual-risk matrix](security/kan-857-security-closure-matrix.md); PR #78 ordinary merge `0754de0d96284dbba85baf5837a8ac80b6b1668e`. Final integrated docs checker and Jira reconciliation pending. Does not close KAN-850/T4 or KAN-851/T5.

- [KAN-856/S4 — Zod 4.6.7 integrated and scoped external-boundary review](handoffs/kan-856.md) — PR #77 ordinary merge `9a58a881cb688acca82f1bd10a0c342ee96c46bd`; operator-reported premerge and postmerge `pn verify --db` PASS 6/6, postmerge handoff checker PASS, Vercel success. T3 no-app-change disposition applies only to inspected boundaries. See [current integrated handoff](handoffs/current.md); KAN-857/S5 separate.

- [KAN-855/S3 — Next.js 16.4.3 integrated baseline](handoffs/kan-855.md) — [PR #76](https://github.com/m415x/trail-running-workout-planner/pull/76), ordinary merge `bf62a678bd0c7f5b1c680c638c0636607d827549`; candidate gate 6/6 and handoff PASS reported, Vercel postmerge success. **Authenticated H4A HTTP DENY NOT ACCREDITED**, residual risk accepted. Postmerge local gate/docs checker pending; KAN-852 S4/S5 separate.

- [KAN-854/S2 — current integrated handoff baseline](handoffs/kan-854.md) — [PR #75](https://github.com/m415x/trail-running-workout-planner/pull/75), merge `8c4757ae5bbc4511952c932558918b349b94c3b2`; 12-file reduced causal evidence, no production Next upgrade. Operator candidate gate PASS 6/6 (266038ms) and handoff PASS; postmerge documentary check pending. Experimental PR #73 retained untouched; KAN-855/S3 is a separate nonintegrated candidate.

- [KAN-853/S1 — previously integrated dependency audit](handoffs/kan-853.md) — [PR #74](https://github.com/m415x/trail-running-workout-planner/pull/74) merge `b45e3e9a2d539c360be66c1272b1b64bf87533e1`; operator postmerge `pn verify --db` PASS 6/6 on prior documentation HEAD `364a567a8f66bc0eb4062a0a607ed410a5a783c8`; checker FAIL for missing handoff/index, now corrected by documentation-only publication, pending new check. See [current handoff](handoffs/current.md), [security audit matrix](security/kan-853-dependency-audit-baseline.md). Next KAN-854/S2 reduced; preserve experimental PR #73.

- [KAN-689 Coach Membership H3/H4A reader — T1 integrated in dev](handoffs/kan-689.md) — [KAN-843](https://trail-running-workout-planning.atlassian.net/browse/KAN-843), economic_policy.manage-protected read, Team A/B regression; operator-reported PASS 6/6 on functional candidate `acae812a53cec9ecec96b560109bc01b0dcd623a` (local HEAD not separately attested), post-handoff docs check PASS on `065f20779668800e86309783358cc14fada57c83`; [PR #71](https://github.com/m415x/trail-running-workout-planner/pull/71) merged on dev at `3bb52c8571b10a5af227684dede133637078bbe5`; exact-SHA postmerge PASS 6/6; `HANDOFF DOCS: PASS` on `872c167d36f5456a00ce8f2f273b72649ae16d4d`.

- [KAN-696 Coach Planning DENY/EMPTY — integrated in dev](handoffs/kan-696.md) — [PR #70](https://github.com/m415x/trail-running-workout-planner/pull/70), merge `b4ba97944b2a54cc9dc308c75af4cef1d4acb4ce`; premerge gate PASS 6/6 and premerge handoff PASS operator-reported. Postmerge gate/documentation verification pending. See [current integrated handoff](handoffs/current.md).

- [KAN-359 Athlete responsive typography — integrated in dev](handoffs/kan-359.md) — [PR #69](https://github.com/m415x/trail-running-workout-planner/pull/69), merge `6dc25aa149e1523723723b23059dedbe41e8482d`, operator-confirmed exact-HEAD post-merge `pn verify --db` PASS 6/6. Final documentation checker and operator worktree disposition remain pending.


- [KAN-832 progressive SQLite seeds — integrated in dev](handoffs/kan-832.md) — [PR #68](https://github.com/m415x/trail-running-workout-planner/pull/68), accredited init/base/plan/demo and staged H4B acceptance; operator-reported premerge and postmerge PASS 6/6. See [current integrated handoff](handoffs/current.md).

- [KAN-645 Athlete Plan multisemana — integrado en dev](handoffs/kan-645.md) — [PR #66](https://github.com/m415x/trail-running-workout-planner/pull/66), merge `fba2e11e7a3f777602c253e73a9a33ccc364eee1`, gate post-merge PASS 6/6 informado, aceptación ES/EN y accesibilidad, resolución de conflicto seed; publicación documental posterior requiere handoff check.

- [KAN-798 Competition Calendar writer authorization](handoffs/kan-798.md) — H2/H3/H4A `competition.manage` TEAM, Plan/Entry ownership and atomic catalog linking, integrated through PR #65, `dev` merge `b6e80ac441baaab999f7193ccf894c2cca24a70a`; operator-reported post-merge PASS 6/6.

- [KAN-810 regional numeric inputs](handoffs/kan-810.md) — A1–A3 operator RED/GREEN, direct/equivalence acceptance, integrated via PR #64, ordinary dev merge `d127b40dd67285b5568e841934d06c4dafe3aba8`, post-merge PASS 6/6 and handoff PASS.

- [KAN-809 TDD runner preparation hardening](handoffs/kan-809.md) — B1/B2/B3 operator evidence, candidate gate, preservation contracts, and closure status. KAN-810 regional numeric inputs was subsequently integrated via PR #64.

## Architecture

- [Coach Athletes operational list](architecture/platform/coach-athlete-operational-list.md) — KAN-894 bounded server pagination and authorized administrative projection (integrated via PR #89).

- [`architecture/athlete-profile-self-biometrics.md`](architecture/athlete-profile-self-biometrics.md) — KAN-646 Athlete Profile SELF biometrics, transactional authorization, provenance, account reuse and pre-merge acceptance evidence.

- [`architecture/platform/acceptance-athlete-b-provisioning.md`](architecture/platform/acceptance-athlete-b-provisioning.md) — KAN-778 local acceptance Athlete B provisioning, idempotence, identity safeguards and evidence limits.

Domain and technical contracts that current implementation should preserve unless a story explicitly changes them.

- [`architecture/README.md`](architecture/README.md) — architecture index.
- [`architecture/competitions/`](architecture/competitions/) — competitive catalog, classification, planning/goal integration, registration and competitive-history contracts.
- [`architecture/realized-training/`](architecture/realized-training/) — durable realized-training evidence, plan-real comparison and capture contracts.
- [`architecture/monitoring/`](architecture/monitoring/) — monitoring, Training Response and Athlete Stats analytics/disclosure contracts.
- [`architecture/planning/`](architecture/planning/) — planning-domain contracts.
- [`architecture/platform/`](architecture/platform/) — platform/infrastructure contracts, including the supported [SQLite local lifecycle](architecture/platform/sqlite-local-operations.md), [identity/team-membership authority](architecture/platform/identity-and-team-membership.md), [authentication session lifecycle](architecture/platform/authentication-session-lifecycle.md) and [authorization capabilities/scopes](architecture/platform/authorization-capabilities-scopes.md).
- [`architecture/memberships.md`](architecture/memberships.md) — Epic 5 H1–H5 economic contract: temporal policy/terms/charges, auditable exceptions, append-only Payments, derived account/history projection and Coach/Athlete prior-debt experience.

### Monitoring baseline

- [`architecture/monitoring/athlete-stats-analytics.md`](architecture/monitoring/athlete-stats-analytics.md) — KAN-264 completed Athlete Stats architecture and disclosure baseline.
- [`architecture/monitoring/field-performance-and-execution-guidance.md`](architecture/monitoring/field-performance-and-execution-guidance.md) — Epic 4 canonical 1000 m evidence, lifecycle, RunningReference and safe execution/presentation contract.
- [`architecture/monitoring/systematic-volume-excess.md`](architecture/monitoring/systematic-volume-excess.md) — versioned external-volume persistence/review signal.
- [`architecture/monitoring/training-response-convergence.md`](architecture/monitoring/training-response-convergence.md) — coach-review convergence/triage boundary; explicitly not a physiological diagnosis.
- [`architecture/monitoring/readiness-assessment.md`](architecture/monitoring/readiness-assessment.md) — individual readiness evidence boundary inherited from Epic 2.

### Competitive baseline

- [`architecture/competitions/race-catalog.md`](architecture/competitions/race-catalog.md) — RaceEvent → RaceEdition → RaceCourse identity and course-demand contract.
- [`architecture/competitions/race-registration.md`](architecture/competitions/race-registration.md) — implemented KAN-281 registration lifecycle, participation/result, historical snapshot, persistence/isolation and Coach/Athlete disclosure contract.
- [`architecture/competitions/race-registration-boundary.md`](architecture/competitions/race-registration-boundary.md) — historical KAN-275 reservation that preceded the implemented contract.

## History

Completed epics are consolidated here. History explains evolution and prior decisions; current architecture/code remain authoritative for present behavior.

- [`history/epic-1.md`](history/epic-1.md) — foundational coach/group/planning workflow.
- [`history/epic-2.md`](history/epic-2.md) — planning automation, safe persistence and readiness evidence.
- [`history/epic-3.md`](history/epic-3.md) — realized training, plan-real monitoring, load/triage, Athlete Stats, competitive catalog/registration and action safety.
- [`history/epic-4.md`](history/epic-4.md) — canonical 1000 m evidence, RunningReference, execution guidance, factual evolution, lifecycle and safe Coach/Athlete integration.
- [`history/epic-5.md`](history/epic-5.md) — temporal membership economics, exceptions, payments, derived account state and Coach/Athlete debt experience.

## H7A — Authorship and audit

- [`handoffs/kan-772.md`](handoffs/kan-772.md) — KAN-772 merged SQLite H7A 0020–0025 physical-drift detection, clean disposable bootstrap and supported lifecycle idempotence evidence (PR #54, merge `70994015`).

- [`architecture/platform/h7a-authorship-audit.md`](architecture/platform/h7a-authorship-audit.md) — KAN-610 actor provenance, retained audit and limits of current H4A-based read authorization.

## Handoffs

- [`handoffs/kan-645.md`](handoffs/kan-645.md) — **KAN-645 current integrated handoff baseline**, Athlete Plan multisemana SELF SQLite, [PR #66](https://github.com/m415x/trail-running-workout-planner/pull/66), merge `fba2e11e7a3f777602c253e73a9a33ccc364eee1`, operator post-merge gate PASS 6/6 y aceptación ES/EN/accesibilidad; seed no acredita generación Coach.

- [`handoffs/kan-810.md`](handoffs/kan-810.md) — **KAN-810 current integrated handoff baseline**, regional numeric A1–A3 and operator PASS 6/6; KAN-809 is the preceding integrated baseline.

- [`handoffs/kan-809.md`](handoffs/kan-809.md) — **KAN-809 preceding integrated handoff baseline**, TDD runner preparation failures, PR #63 ordinary merge `a29170eecd4801990220ac552278e1c10a87e005`; post-merge `pn verify --db` PASS 6/6, documentation index reconciliation in progress.

- [`handoffs/kan-646.md`](handoffs/kan-646.md) — **KAN-646 current integrated handoff baseline**, Athlete Profile SELF biometrics and account settings, PR #62, merge `766cff4f942104e0576c508581c0cf8fd8a1ccf1`, with post-merge gate evidence and documented limits.

- [`handoffs/kan-790.md`](handoffs/kan-790.md) — **KAN-790/T5 integrated baseline**, PR #59 merged to `dev` (`e9f5f8276b4508e0fefdde7a7bd97787e27fd8d7`); PostgreSQL authorized Coach CREATE/GET/CONFIRM, SERIALIZABLE/CAS, H2/H3/H4A, reconciliation and evidence/limitations. Post-merge six-gate PASS on `5ac81c79...`; documentation-only follow-up gate pending on current documentation HEAD.

- [`handoffs/kan-784.md`](handoffs/kan-784.md) — historical and acceptance handoff for KAN-784/T4–T6; PR #59 merged, with SHA-scoped PostgreSQL and idempotence evidence.

- [`handoffs/kan-792.md`](handoffs/kan-792.md) — KAN-792 merged Competition Calendar Plan/Team reader (PR #58) and explicit KAN-798 High security blocker for five mutation entry points.

- [`handoffs/kan-688.md`](handoffs/kan-688.md) — KAN-688 Coach Templates H2/H3/H4A merged baseline, PR #57, SHA-scoped isolated SQLite and action composition evidence.

- [`handoffs/kan-778.md`](handoffs/kan-778.md) — KAN-778 integrated provisioning of Supabase Athlete B in local SQLite, operator acceptance evidence, no-write rerun and KAN-766/T8 remaining boundary.

`docs/handoffs/` is temporary operational state, not an archive. [`handoffs/current.md`](handoffs/current.md) records the historical integrated **KAN-645** Athlete Plan multisemana baseline (PR #66), following the **KAN-810** regional numeric baseline (PR #64), following **KAN-809** TDD runner baseline (PR #63), following **KAN-646** Athlete Profile SELF baseline (PR #62), after **KAN-790/T5** authorized SQL snapshot baseline (PR #59), following the **KAN-792** Competition Calendar reader (PR #58, merge `7d11c885f827f62448f49c9fbed0dddbe81963cf`) and the independent KAN-798 writer security blocker, following **KAN-688** Coach Templates authority (PR #57, merge `02923d0facb66d8db6335d6348a4919158d19bf2`), with the preceding **KAN-778** acceptance Athlete B baseline (PR #55, merge `59e7b3ac`) with SHA-scoped evidence in [`handoffs/kan-778.md`](handoffs/kan-778.md). Earlier KAN-724 routing evidence is retained in [`handoffs/kan-724.md`](handoffs/kan-724.md). Previous KAN-606/H4C, KAN-739 Harness v2 and KAN-610/H7A baselines are retained in [`handoffs/kan-739.md`](handoffs/kan-739.md) and [`handoffs/kan-610.md`](handoffs/kan-610.md). Jira and remote `dev` determine actual integration state.

KAN-609/H6 is retained in [`handoffs/kan-609.md`](handoffs/kan-609.md) as historical integration evidence.

## H4C — Coach competition and official field-evidence authorization (merged)

- [`handoffs/kan-606.md`](handoffs/kan-606.md) — KAN-606/H4C merged baseline (PR #52, merge `8f27f6ec`), scope exclusions, focal RED/GREEN and SHA-scoped operator-reported `pn verify --db` PASS. Post-merge documentation verification is tracked separately.
- [`architecture/platform/authorization-capabilities-scopes.md`](architecture/platform/authorization-capabilities-scopes.md) — durable `competition.manage` TEAM-only and `field_evidence_1000m.manage` Coach enforcement contracts.


## KAN-724 — Effective audience routing (merged)

- [`handoffs/kan-724.md`](handoffs/kan-724.md) — KAN-724/T1–T8 H2 + validated active Team + effective H3 preset routing, localized login/logout, cross-shell redirects, fail-closed multi-Team selection and SHA-scoped candidate evidence. Merged in PR #53 to `dev` (`b3c04e8d`); retained as an earlier integrated operational handoff. KAN-757 canonical SQLite reviewer recovery and KAN-758 opt-in multi-Team acceptance fixture are part of the merged evidence; the base seed and H2 identity model remain unchanged.
- [`architecture/platform/authentication-session-lifecycle.md`](architecture/platform/authentication-session-lifecycle.md) — the underlying H2 session boundary remains authoritative; H3 capabilities and resource-level guards are unchanged.

## Verification runner

- [`architecture/platform/verification-runner.md`](architecture/platform/verification-runner.md) — KAN-568 `pn verify` contract, compact and verbose output, optional SQLite scenario gate, nonzero exit status and excluded remote Supabase operations.

## Agent harness

- [`agent-harness.md`](agent-harness.md) — Harness v2 current operational workflow plus the preserved historical `harness-eval-v1` evaluation record. `AGENTS.md` remains the normative operational authority.
- [`handoffs/kan-725.md`](handoffs/kan-725.md) — KAN-725 Harness v2 closure evidence; pre-merge candidate until the post-merge reconciliation publishes it as fresh-chat-safe.

## Current baseline

Epics 1–5 are complete through the KAN-464 closure branch. Epic 5 delivered the H1–H5 Membership billing contract: temporal team policy and athlete terms, immutable monthly charges without automatic proration, auditable H2 exceptions, append-only H3 payments, deterministic H4 account state/history and the shared H5 Coach/Athlete debt experience.

The final H5 blocking rule is precise: `blocked_for_prior_debt` is true only when at least one charge belongs to a civil month before the current civil month and H4 already derives that charge as `overdue`. A prior-month charge under a still-effective extension remains `pending` and does not block. A current-month overdue charge does not create prior-debt blocking. Settlement clears the block by recomputation.

KAN-464 closure evidence includes the H1–H5 cross-contract regression, focused persistence/isolation/UI suites, the full SQLite lifecycle scenarios, a local Supabase migration check and a successful remote Supabase verifier reporting H1/H2/H3 billing contracts OK with 45/45 application tables and 45/45 tables protected by RLS. Local `db:supabase:check` and remote `db:supabase:verify` remain distinct evidence classes.

The legacy `memberships` table is preserved but is not the authority for the new economic domain. Epic 5 adds no authentication/session/role/permission model, gateway/webhook/checkout model or generic settings framework. Differential training fees and other additional charges remain an explicit future extension and must not be represented as a second membership or by deforming `MonthlyCharge`.

KAN-473 — Functional + UX pre-beta consolidation — is completed and integrated. KAN-298 is the active phase. Within KAN-298, KAN-601 H1 is completed and establishes the internal identity / TeamMembership / AthleteProfile baseline. KAN-602 H2 is completed and provides the authenticated internal EPT User boundary. KAN-603 H3 is completed and integrated; it adds non-hierarchical TeamMembership capability presets, SELF/SPORTING_GROUP/TEAM scopes, reserved fail-closed ASSIGNED_ATHLETES, bounded temporary delegation, persisted grant lifecycle and the reusable authenticated H2→H3 authorization boundary. KAN-604 H4A, KAN-605 H4B, KAN-607 H5A and KAN-608 H5B are recorded Finalizada in Jira; H4A/H4B/H5A are already integrated in `dev`. KAN-608 H5B was merged into `dev` through PR #47 at `1b768b1496262f553f7afc25c70dea2abfd65e8b` (feature HEAD `ebf52e287cb4cb8e281f39acdc4303f5ef7f35f7`). H5B adds server-resolved Stats/physiology SELF reads, denying cross-Team/athlete reads and removing Profile fixture identity and invented physiology. Do not treat the PR branch as current `dev` runtime until merge is confirmed.

KAN-505, KAN-506, KAN-507 and KAN-508 are completed pre-auth baselines. KAN-538, KAN-568 and KAN-569 are also resolved. Their historical delivery evidence remains in the KAN-473 handoff/history, but they are not the current execution scope. KAN-359 and KAN-579 remain separately deferred and are not KAN-601 acceptance blockers. KAN-472 remains post-auth.

KAN-581 adds a post-Epic read-only Athlete Home economic disclosure over H4/H5. Home uses a server-side Buenos Aires civil cutoff, preserves team/athlete isolation, prioritizes H5 prior-month overdue debt, distinguishes normal/warning/danger/neutral without treating missing data as settled, resets the MobileShell presentation when leaving Home, and adds no access guard before KAN-298. Interactive acceptance covered ES/EN, light/dark, 360/390 px, 200% zoom, keyboard/focus/screen-reader behavior, Home/Profile navigation and BottomNavigationBar clearance. The notification bell remains deliberately outside KAN-581; a notification center requires its own event/persistence/read-state/permissions/UX contract.

Epic 5 is consolidated in [`history/epic-5.md`](history/epic-5.md). Its durable current contract is [`architecture/memberships.md`](architecture/memberships.md). The historical KAN-725 Harness v2 PR #49 baseline is retained in [`handoffs/current.md`](handoffs/current.md) and its post-merge documentation reconciliation. The completed H1–H4B handoffs and KAN-473 handoff are historical navigation only; consult current `dev` and Jira for actual status.

Before starting the next story or phase, follow the fresh-chat bootstrap contract in `AGENTS.md`: current `dev` → this index → most recent relevant handoff → only relevant durable domain docs → focused code/tests → complete Jira issue/dependencies. Apply [`agent-harness.md`](agent-harness.md) as the workflow-discipline companion without treating historical chat context as project authority.

## Other documentation

- [`research/`](research/) — scientific/product research and rationale. Research informs contracts but is not automatically implementation scope.
- [KAN-565 — Coach operational list discovery](research/kan-565-operational-list-discovery.md) — approved research contract; KAN-894 ATH-LIST entry resolved by product, server-only pagination, A3 deferred; integrated via PR #89 with pre/postmerge six-gate PASS; GRP-LIST/PLN-LIST proposals only.
- [`product/`](product/) — product-facing documentation.
- [`product/kan-577-accessibility-audit.md`](product/kan-577-accessibility-audit.md) — completed KAN-577/T8 Coach and Athlete responsive, zoom, keyboard, locale and visual hierarchy audit; verified targeted RED→GREEN fixes and full `pn verify --db` PASS. Parent KAN-508 integration and KAN-578/T9 remain separate.
- [`history/prebeta-consolidation.md`](history/prebeta-consolidation.md) — KAN-473/H1–H5 delivery and KAN-508/T9 acceptance matrix, dated operator gate evidence, post-auth KAN-579 deferral, and still-required PR/merge/post-merge verification.
- [`glossary/`](glossary/) — terminology.
- [`superpowers/`](superpowers/) — implementation plans/workflow artifacts; completed plans must be clearly treated as historical rather than pending work.

## Reading rule

For new work, read `AGENTS.md`, this index, the current epic/story handoff when one exists, the latest completed epic history when relevant, and only the durable domain documents required by the scope. Then reconcile them with focused current code/tests and the complete Jira issue. Retrieve additional detail just in time instead of preloading the repository or relying on chat history.

## Identity / KAN-601 closure baseline

- [`architecture/platform/identity-and-team-membership.md`](architecture/platform/identity-and-team-membership.md) — durable H1 authority, AthleteProfile identity, lifecycle and persistence boundaries.
- [`research/kan-601-persistence-evidence.md`](research/kan-601-persistence-evidence.md) — explicit PURE / SQLITE REAL / POSTGRESQL STATIC / POSTGRESQL REAL evidence matrix.
- [`handoffs/kan-601.md`](handoffs/kan-601.md) — final KAN-601 reconciliation matrix and closure candidate sequence.



## Authorization / KAN-603 closure baseline

- [`architecture/platform/authorization-capabilities-scopes.md`](architecture/platform/authorization-capabilities-scopes.md) — durable H3 capability, scope, delegation, persistence and effective-authorization contract.
- [`handoffs/kan-603.md`](handoffs/kan-603.md) — final KAN-603 reconciliation matrix and closure sequence.

## Authentication session / KAN-602 closure baseline

- [`architecture/platform/authentication-session-lifecycle.md`](architecture/platform/authentication-session-lifecycle.md) — durable H2 session/authentication contract.
- [`handoffs/kan-602.md`](handoffs/kan-602.md) — final KAN-602 reconciliation matrix and closure sequence.


## Coach H4A / KAN-604 closure baseline

- [`architecture/platform/authorization-capabilities-scopes.md`](architecture/platform/authorization-capabilities-scopes.md) — durable H3 plus completed H4A active-Team enforcement contract.
- [`handoffs/kan-604.md`](handoffs/kan-604.md) — KAN-604 reconciliation matrix and closure sequence.

## Athlete H5B / KAN-608 merged baseline

- [`architecture/h5b-athlete-stats-physiology-self.md`](architecture/h5b-athlete-stats-physiology-self.md) — H5B authenticated SELF Stats, 1000 m reference, Profile disclosure and explicit unknown/denied/error semantics.
- KAN-608 is a completed historical baseline. Current operational authority has advanced beyond H5B; consult Jira and merged PR #47 for historical H5B integration evidence.

## Athlete H6 / KAN-609 merged baseline

- [`architecture/h6-economic-authorization-athlete-debt-guard.md`](architecture/h6-economic-authorization-athlete-debt-guard.md) — H6 economic capabilities, reversible prior-debt SELF write guard and accepted DENY semantics.
- [`handoffs/kan-609.md`](handoffs/kan-609.md) — KAN-609/T1–T10 final evidence and integration handoff; PR #48 merged into dev.
- [`handoffs/current.md`](handoffs/current.md) — most recent operational baseline KAN-593; KAN-724 is historical.
