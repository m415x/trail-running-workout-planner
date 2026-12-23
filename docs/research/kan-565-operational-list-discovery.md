# KAN-565 — Coach operational list discovery

Status: approved research and design contract, materialization authorized on 2026-12-23. Empirical validation pending; not an implementation story.

- Research: [KAN-565](https://trail-running-workout-planning.atlassian.net/browse/KAN-565)
- Inspected baseline: `dev@8a70c15afe779660aeb153294a528f6678bd23dd`.
- Epic: [KAN-648](https://trail-running-workout-planning.atlassian.net/browse/KAN-648).
- First implementation story: [KAN-894 (ATH-LIST)](https://trail-running-workout-planning.atlassian.net/browse/KAN-894). Entry gate pending. No implementation branch or RED/GREEN authorized.
- KAN-565 explicitly prohibits implementing changes in the research backlog item. The human-approved decomposition separates independent stories; research closure does not certify an implementation.

## Approved decisions

| Decision | Contract |
| --- | --- |
| D1 | Shared interaction contract for Athletes, Groups, group members, Planning and Cohorts; progressive delivery beginning with Athletes. Preserve surface-specific presentation and semantics. |
| D2 | Initial search only by first and last name for person records, over the canonical authorized administrative projection. Do not search email, identifiers or sensitive attributes. Future non-person surfaces require their own explicitly refined search semantics. |
| D3 | Individual and current-page selection, with a reviewable set. Selecting all filtered results is deferred. |
| D4 | Clear selection when search or filters change. Preserve valid selected IDs while navigating pages. |
| D5 | Explicit accessible mobile selection; no mandatory long press. |
| D6 | No bulk mutations. Selection does not grant mutation authority. |
| D7 | Use existing React and Shadcn primitives; no new dependencies or universal table. Extract only demonstrated reusable behavior. |

## Interaction and query contract

For Athletes, search is case/accent insensitive, trimmed, matching all nonempty terms across first/last names. Use the canonical administrative projection, including unlinked athletes and missing names without manufacturing identity. Group/status/ungrouped filters use authorized options; OR within a dimension and AND across dimensions. Preserve clear/default states. Order deterministically by surname/name or group with a stable ID tie-breaker; define missing values consistently. Validate and bound query inputs. Represent search, filters, order and page in validated URL state to support back navigation from detail. Reset page on search/filter change; handle an invalid or out-of-range page consistently. Page-size candidates: 25/50/100; establish a default from evidence.

Apply the same product semantics regardless of paging architecture. If server-side, authorize actor, active Team and capability first, then filter, sort, count and page the authorized set with canonical projection. Never use client-side filtering as an authorization boundary. Counts, options and results must share the scope and query; stale requests cannot overwrite newer results. Distinguish initial loading, empty authorized collection, no matches, denied, error and invalid context without revealing unauthorized records. No unbounded fetch of a growing list without evidence.

Selection, if justified, is transient UI state keyed by stable IDs. Offer individual toggles, a current-page checkbox with partial state, selected count, visible review (including valid selections on other pages), individual removal and clear. Preserve it across page/order changes, clear on search/filter, actor, Team or surface change; invalidate lost access and disappeared records before displaying the review. Never persist it or encode it in URL. Do not interpret page selection as selecting all matches. Keyboard, touch and reader labels/state are required, with no reliance on color or long press.

The proposed non-mutating utility is reviewing a shortlist of authorized athlete records across pages before navigating to individual details. This is a hypothesis, not an established need. No bulk edit, delete, group assignment, payments, planning, export or new mutation endpoint. Existing individual actions retain their independent server guards; a selected ID is not a capability, ownership proof or authorization token. If the review adds no meaningful operational value, explicitly defer selection and reconcile A3 before implementation rather than shipping speculative controls.

## Existing boundaries and dependencies

Athletes: `app/[locale]/dashboard/athletes/page.tsx`, `features/athletes/components/AthletesTable.tsx`, `app/actions/athlete-actions.ts` (`getAthletesByTeam`), and `lib/athletes/administrative-read-model.ts`. Preserve canonical administrative projection (KAN-601/KAN-623), unlinked profiles, active Team context (KAN-604), H2/H3 and H4A `athlete.admin.manage` TEAM authorization, ownership, existing nondeleted scope and individual actions. No physiological/medical fields or cross-Team disclosure. The UI contract does not change identity, guards, database schema or integrity rules.

Groups and members retain `sporting_group.admin.manage` TEAM and the existing mixed membership read checks in `lib/groups/group-members-read.ts`. Planning retains `planning.manage` TEAM/GROUP and the read states/guards in `lib/planning/coach-planning-list-operation.ts` (KAN-605/KAN-696). Cohorts retain their group scope and existing cards where applicable. No universal row model or shared permission resolver. Competitors, sessions and templates retain their existing independent contracts, not implicit implementation targets.

Duplicate reconciliation before materialization: Jira project KAN, KAN-648 children and operational-list/ATH-LIST summary queries returned no equivalent implementation story. KAN-575 was closed without implementing speculative pagination (need/volume absent); preserve that finding, do not reopen. KAN-623 is a completed canonical read model, not this UI. KAN-580/KAN-630 individual payment and KAN-594 bulk planning are separate; do not reopen or absorb them. Do not select KAN-643 in parallel.

## Evidence required before ATH-LIST implementation

| Gate | Verification and disposition |
| --- | --- |
| E1 — Representative operational need | Operator identifies actual tasks locating/navigating athletes, records anonymized aggregate Team sizes, group distribution and observed current-list friction. Record whether current navigation is sufficient. No invented counts or personal data. |
| E2 — Volume and architecture | Measure current authorized list and candidate approach on representative/synthetic sizes 0–1, 24–26, 100, 1,000 and 5,000. Record measurement method, runtime/device/network, authorized row count, serialized bytes, queries, elapsed and UI completion, cold/warm separately; target 30 observations per relevant scenario and report p95. Choose client only if the entire authorized projection is bounded and satisfies the evidence; otherwise choose scoped server pagination. No implementation of both just in case. If evidence cannot be obtained without unauthorized environment or data changes, hold and request separately approved isolated measurement. |
| E3 — Selection utility and usability | Walk through search, filtering, ordered navigation and a shortlisting/review task spanning pages with representative Coach input. Compare with current individual navigation, record benefit or lack thereof and explicit keep/defer decision for A3. No mass actions. |
| E4 — Entry reconciliation | Recheck actual dev, dependencies, scope, available tests and guard contracts; record evidence and decision in Jira and durable docs. Obtain authorization to start the story only after E1–E3 are disposed. |

All gates above are pending. KAN-565 remains open as research until necessity, volume and usability have evidence and explicit dispositions. Do not equate approval/materialization with empirical validation.

### Candidate performance budgets (not measured results, not SLAs)

- p95 client search/order/page to presented result: at most 200 ms.
- p95 remote query plus presented result: at most 1,000 ms.
- Full serialized client administrative projection: at most 256 KiB uncompressed, subject to representative volume and boundedness.
- Zero newly introduced N+1 queries, stale responses replacing current results, or unauthorized data leaks.

These are evaluation targets; document actual observations, measurement limits and approved adjustments. Full accessibility, performance and responsive acceptance of the implemented UI belongs to ATH-LIST, not this preimplementation research. Do not add dependencies, indices or abstractions without evidence. No SQLite, Supabase or infrastructure changes are authorized in this intervention.

## Independent deliveries

### ATH-LIST — KAN-894 (materialized under KAN-648)

- A1: canonical authorized administrative projection, including unlinked and incomplete-name athletes; unchanged identity/read model.
- A2: name search, authorized filters, deterministic ordering, validated URL/navigation and chosen paging; edge cases, back navigation, no stale results.
- A3: individual/page selection and review with documented preservation/reset rules and no mutation, conditional on evidence gate E3; explicitly reconcile defer if not justified.
- A4: preserve all existing H2/H3/H4A Team guards and individual actions; denied access reveals no records, counts or options and performs no mutation. No authority from query parameters or selection.
- A5: functional acceptance with measured performance; real usability walkthrough, loading/empty/no-match/denied/error states, ES/EN, light/dark, desktop and 360/390px mobile, 200% zoom, keyboard, reader and touch; visible focus and accessible controls.
- A6: complete functional increments under Harness v2 and KAN-886 after entry and implementation approval; explicit closure task verifies AC individually, full `pn verify --db`, manual acceptance, docs/index/handoff, ordinary PR merge into dev, postmerge evidence and Jira reconciliation. No claim of PostgreSQL/RLS or beta certification.

Integrated dependencies KAN-601, KAN-604, KAN-623; preserve H4A and canonical projection. No subtasks or functional branch yet.

### GRP-LIST — future proposal, no Jira issue

Separate delivery for Groups and group members (including Cohorts where the surface actually represents group membership). Entry: ATH-LIST integrated and lessons reviewed; demonstrate surface-specific need, volume and selection usefulness; recheck existing group/member authorization. Proposed AC: G1 preserve scoped group/member projection; G2 appropriate search, filters and stable ordering; G3 evidence-driven paging; G4 conditional review-only selection with same lifecycle; G5 accessible cards/tables and all read states, no scope leaks or regression in independent member actions; G6 focal and full functional acceptance/closure. No mutation of membership via selection.

### PLN-LIST — future proposal, no Jira issue

Separate delivery for Planning plans/subgroups and applicable cohort navigation. Entry: ATH-LIST integrated and lessons reviewed; establish planning-specific need, volume and selection usefulness; verify KAN-605/KAN-696 guards and planning read states. No hard dependency on GRP-LIST unless a later dependency is demonstrated. Proposed AC: P1 preserve TEAM/GROUP authorized plan/subgroup projection; P2 surface-specific search/filter/order; P3 evidence-driven paging; P4 conditional review-only selection, no assignment or bulk planning; P5 preserve scope/denied/error/empty/loading semantics and accessible responsive interaction; P6 focal and full functional acceptance/closure. No Jira materialization in this intervention.

## Publication scope

Research only; no implementation changes, tests, full verification gate, migrations, infrastructure, beta or production rollout. Keep the latest integrated functional handoff unchanged. GRP-LIST and PLN-LIST are proposals, not active stories. No RED/GREEN or functional branch until the ATH-LIST entry conditions are evidenced and execution is authorized.
