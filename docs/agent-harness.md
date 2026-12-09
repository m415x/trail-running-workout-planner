# Agent harness — story workflow and evaluation

## Purpose

This document describes the development harness used to execute Jira stories without depending on long chat history. `AGENTS.md` is the operational authority; this document explains the experiment and provides the compact evaluation record for the final two Epic 3 stories.

The goal is not minimum token usage in isolation. The goal is to reduce wasted context, redundant tool activity and retry loops **without reducing correctness, acceptance-criteria coverage, verification honesty or handoff quality**.

## Harness architecture

```text
short bootstrap prompt
        ↓
AGENTS.md — stable operational contract
        ↓
just-in-time retrieval
  ├─ docs indexes / architecture / glossary / research
  ├─ current handoff
  ├─ Jira story/tasks
  └─ focused code/tests
        ↓
working context
        ↓
implementation + focused verification
        ↓
story closure
        ↓
durable documentation + next-story baseline
        ↓
fresh-chat capable next story
```

### Context rules

- Durable repository sources and Jira replace conversation history as project authority.
- Bootstrap loads indexes and the minimum relevant baseline; detail is retrieved just in time.
- Large tool outputs should not be repeatedly reloaded or carried conceptually after their decision-relevant findings and stable locators are known.
- A Jira story is the natural compaction boundary: closure converts working context into architecture, glossary/research changes where relevant, indexes, Jira evidence and a concise handoff.

## Harness v2 — current operational workflow

Harness v2 is the current execution model. `AGENTS.md` remains the normative authority; this section explains the operational state machine that fresh chats must follow.

### Execution state machine

```text
bootstrap / discovery and exact-source reconciliation
        ↓
approved decomposition by complete functional capabilities
        ↓
for each approved functional increment:
   related causal RED (ALLOW, DENY, invariants as needed)
   → implement the entire coherent capability
   → autonomous corrections and focused retests
   → GREEN → recoverable logical checkpoint
   → one consolidated capability report / Jira evidence
        ↓
candidate: full applicable gate + real walkthrough + AC audit
        ↓
docs pre-merge reconciliation + PR review / required checks
        ↓
ordinary merge to dev + exact-SHA postmerge verification
        ↓
current handoff + story handoff + index + Jira reconciliation
        ↓
operator-mediated worktree cleanup if applicable (or documented blocker)
        ↓
fresh-chat-safe
```

A task/decomposition approval authorizes this end-to-end sequence through the approved increments. A test rerun or ordinary TypeScript/ESLint/fixture fix is not another functional TDD cycle or approval event. Approval of the closure task also authorizes normal PR/checks/merge/postmerge work. Pause only for material product, security, architecture, destructive operations, major integration conflict, external blocker or unapproved scope. Preserve explicit human-run local evidence: lack of local execution tooling requires the canonical operator command, **not** renewed authorization.

### Worktree lifecycle and local hygiene

The project owner's explicit decision supersedes prior default worktree/fixture requirements. Use the original repository, a work branch from verified `dev`, root `sqlite.db` and the existing `.env.local` for normal development. No new worktree or persistent external acceptance fixture by default. Use `pn dev` for ordinary development; `pn acceptance:dev` remains optional for exceptional isolated acceptance. Preserve compatible authenticated H1 links and H3/H4A memberships; never fabricate identities or bypass Supabase Auth. Use official canonical migrations; do not substitute `drizzle-kit push`. Before replacing a local database, check for unique data and retain a backup if necessary. Existing seed target guards remain mandatory: for a fresh dataset use an accredited short-lived seed staging database and publish only a verified result to root `sqlite.db`; do not point scenario seeds at the developer DB or weaken test isolation. Automated isolated databases are runner-owned and cleaned safely. Do not multiply environment files, containers or directories. Worktrees are exceptional isolation tools; preserve other existing worktrees. Continue complete functional-increment TDD under KAN-886.

The default local workspace is the original repository on an approved working branch from verified `dev`; return to `dev` after integration. A separate worktree requires a demonstrated isolation need. In Git Bash, for example: `git worktree add -b feat/KAN-646 ../trail-running-workout-planner-kan-646 dev` (illustrative only; never create a duplicate branch).

Before creating or retiring a worktree, inspect `git worktree list --porcelain` and its `git status --short`. After merge and durable closure, inspect ignored/untracked resources and preserve any unique local fixtures, backups or secrets before removing the clean worktree with `git worktree remove <path>`. Windows may leave directories containing `node_modules` or generated Next.js files, or briefly lock an empty directory. Only after Git unregisters the worktree and the residual contents are inspected may the exact residual directory be deleted. Do not use `--force`, sweeping `git clean -fdx`, or delete PostgreSQL acceptance data as an incidental cleanup step. Use the main repository on the approved work branch during development and on `dev` after integration.

### Post-merge Worktree Cleanup

When a separate story worktree exists, this is a mandatory *post-publication* closure phase, after merge, post-merge gate and docs/Jira reconciliation; it never silently performs destructive operations. The closure outcome is **worktree retired or operational blocker documented**. Administrative cleanup alone requires **no repeat of functional gates**.

Use `git worktree list --porcelain` to distinguish existing worktrees, missing-directory **prunable** registration records, and independent **local branches**. For each existing completed-story worktree, verify that its accepted commits are in `dev`, inspect `git status --short` plus `git status --ignored --short`, identify and preserve ignored and untracked artifacts (SQLite, logs, credentials, backups, acceptance evidence) before **operator confirmation**. The operator may then execute `git worktree remove <path>` without force; never remove the primary worktree.

For prunable records, verify the physical directory really is absent and assess unrecovered evidence. Run `git worktree prune --dry-run --verbose` to inspect candidates before requesting **operator authorization** for `git worktree prune --verbose`. Pruning removes obsolete registration metadata; it is not an instruction to delete a branch or another directory. Retain local branches unless a separate decision justifies routine safe deletion; `git branch -D` and `git clean -fdx` are not routine cleanup commands. Preserve active KAN-645, KAN-359 and KAN-832 worktrees and all non-reproducible files. On Windows lock/residual issues stop and record an operational impediment, do not use force.

Record the path, inspected worktree/branch state, artifacts preserved, actual operator commands and final disposition in Jira/handoff. The human operator executes every removal or pruning action; the agent never performs deletion automatically.

### Runner invariants

- `pn tdd:red <test-file> [...]` performs the repository sync and focused RED run.
- `pn tdd <test-file> [...]` performs the same sync, focused GREEN run and canonical typecheck.
- Do not ask for separate `git pull` before either runner.
- Do not ask for separate `pn tsc` after `pn tdd`.
- `pn test` is full-suite only and rejects positional test paths. Focused evidence belongs to the TDD runners.

### Closure publication invariant

A merged PR is not enough to make a story resumable by a fresh chat. Closure is complete only after the integrated `dev` head, Jira and durable documentation agree. The final publication must preserve evidence identity: candidate/gate SHA, PR head, merge SHA and later documentation-only SHAs are distinct facts. `docs/handoffs/current.md` and the relevant index must point to the newest integrated baseline, and `pn docs:handoff:check` must pass before closure is considered structurally published.

### Harness v1 status

`harness-eval-v1` is historical evaluation evidence. Its records remain useful rationale, but Harness v2 is now the current operational workflow and supersedes v1 instructions that deferred post-experiment changes.

## Fresh-chat and focused TDD execution contract

The intended fresh-chat prompt is deliberately small because the durable workflow lives in `AGENTS.md` and this harness. A fresh chat should normally need only to request the durable bootstrap, reconstruction of the current remote/Jira state and a brief diagnosis before implementation.

Canonical minimal bootstrap shape:

```text
Vamos a continuar Trail Running Workout Planner.

Trabajá exclusivamente según AGENTS.md y docs/agent-harness.md.
Ejecutá el fresh-chat bootstrap durable, reconstruí el estado remoto real de GitHub/Jira desde dev y determiná qué historia está materialmente habilitada.
Comenzá con un diagnóstico breve del baseline y la próxima intervención propuesta. No implementes todavía.
```

Do not expand this prompt with durable workflow rules, current SHAs, branch names or remembered story state. If temporary continuity context is supplied, treat it only as a claim to verify.

### Focused TDD workflow

`AGENTS.md` is the normative operational authority. This section explains execution of **complete functional-increment TDD**, not a per-helper/per-assertion Jira state machine.

A functional increment delivers a coherent, usable capability and may cross domain, schema/persistence, application services, Server Actions, H2/H3/H4A authorization, and UI. ALLOW, DENY, no-mutation-on-DENY, isolation, atomicity and regression tests **belong to the same increment** when jointly protecting that capability. Split only independently usable capabilities or genuine material dependencies; never split merely by field, test, helper or file.

**Initial planning budget** (guidance, not a test/coverage cap):

| Scope | Typical functional cycles |
| --- | --- |
| Small correction | Usually 1 |
| Medium feature | Usually 1–3 |
| Complex vertical | Usually 3–6 |

If **three functional cycles** produce no usable capability, stop adding slices and reassess the approach/decomposition first. Test retries and normal fixes inside an increment do **not** count as new functional cycles.

```text
approved task / functional decomposition
→ activate Jira task or capability (not one task per assertion)
→ publish one recoverable related RED test set
→ operator, if needed: pn tdd:red <related-test-1> [...]
→ confirm causal RED at exact SHA/tree; do not manufacture RED
→ implement complete behavior and repair normal TS/ESLint/fixture/test issues
→ operator, if needed: pn tdd <related-test-1> [...]
→ confirm focused GREEN; repeat diagnostics/tests as needed inside same increment
→ recoverable logical commit(s), one completed-capability report and Jira evidence
→ continue next approved functional increment without routine authorization
→ full gate, real acceptance, docs/PR/merge/postmerge at closure
```

A RED can contain several related tests (positive/ALLOW, DENY, persistence and regressions). A failed compilation or environment problem is not causal RED. A GREEN is evidenced by executed tests, never assumed merely because code was committed. Keep an exact SHA/tree for every acceptance/gate result, report limitations and deferred coverage honestly, and do not repeat historical gates valid for unchanged trees.

The agent owns remote editing/versioning, Jira evidence, PR/checks/ordinary merge, handoff and postmerge reconciliation. When local tests require the operator's Windows/Git Bash environment, give **one canonical focused command with the related test set**, await its actual output, diagnose unexpected failures, and then continue the **same** approved increment. Do not turn each operator execution into an approval request. `pn tdd:red` and `pn tdd` already sync; `pn tdd` includes typecheck. No extra `git pull` or `pn tsc` after these runners.

One concise report/Jira evidence packet per **completed functional capability** should include scope, causal RED/GREEN commands and observed results, recoverable SHA, ALLOW/DENY/security/persistence acceptance and remaining limits. Use recoverable commits by **logical change**, not each assertion or minor repair; no administrative Jira comment per repeated test/commit. Reserve full gates for story closure or meaningful cross-cutting impact.

Pause for material product/security/architectural decisions, destructive actions, important integration conflicts, external blockers or changes in approved scope. Classify unexpected failures before acting: ordinary fixable in-scope test/TS/lint/fixture failures are handled autonomously. Do not widen scope or weaken guarantees merely to reach GREEN.

## Micro-sprints and recovery harness

Use a micro-sprint when the immediate goal is resolution, recovery or delivery of a bounded increment rather than expansion of a story. A micro-sprint has one primary objective, a closed scope and one explicit exit condition:

- **Exit A — verified and integrated increment:** the bounded increment is reconstructed/implemented, its required evidence is current, and it is integrated into its intended parent/integration branch.
- **Exit B — one demonstrated external material blocker:** exactly one remaining blocker outside the bounded scope is shown with objective evidence, ownership/dependency is clear, and no independent in-scope work remains enabled.

### Evidence identity and reuse

Treat every verification result as a relation between **result ↔ exact SHA/recoverable tree**. Record the SHA/tree with focused tests, full gates, CI and manual acceptance whenever the result is used for delivery or closure.

Evidence remains reusable when the exact verified tree still exists and subsequent changes cannot affect the verified contract (for example, a later documentation-only commit after a product-code gate, when that limitation is stated). Repeat the affected evidence when the verified tree no longer exists, the working tree was lost, production/test code changed materially, integration/rebase changed the relevant tree, or the prior evidence cannot be mapped unambiguously to a recoverable state. Never promote a historical GREEN from an unrecoverable tree into current acceptance.

### Recoverable checkpoint after GREEN

After stable GREEN for a **complete functional capability**, create a recoverable logical checkpoint before the next approved capability. Ordinary fixes/retests inside that increment are not separate functional cycles. A dirty working tree may be used during TDD, but must not be the only durable carrier of accepted implementation or acceptance evidence. Keep commits coherent enough that the verified **functional change** can be recovered, reviewed and integrated; do not commit each assertion as an independent delivery.

### Lost unpublished working tree protocol

If accepted work existed only in an unpublished/uncommitted tree and that tree is lost:

1. Stop treating its GREEN/manual acceptance as current evidence.
2. Establish the last exact recoverable remote/local SHA and confirm the loss using the available recovery mechanisms (worktrees, stash/reflog/fsck/editor history where applicable) without inventing recovery success.
3. Reconstruct only from durable authority: current code/tests, architecture, Jira decisions/comments, remote commits and recorded evidence. Do not reconstruct from remembered implementation details alone.
4. Use a dedicated recovery branch from the exact recoverable base when reconstruction would otherwise contaminate integration history.
5. Re-run focused tests and any manual/runtime acceptance invalidated by reconstruction. Do not rerun unaffected historical gates merely for ceremony.
6. Review the complete reconstruction diff against its base before integration.

### Failure and blocker classification

Classify a failure before expanding scope:

- **In-scope defect:** the failing behavior violates the current micro-sprint contract or was introduced/changed by its tree. Fix it within the micro-sprint using focused TDD/acceptance.
- **Independent defect:** reproducible outside the micro-sprint tree or owned by another explicit contract/story. Record it and keep it out of scope unless product authority changes the boundary.
- **Technical debt:** a known weakness that does not prevent the bounded acceptance/contract. Track it, but do not automatically make it a global blocker.
- **Integration blocker:** the increment is correct in isolation but cannot yet reach its intended integration branch because a required dependency/base is absent or incompatible. Document the dependency and integrate through the dependency branch when appropriate.
- **Transient infrastructure failure:** tooling/CI/network/runtime failure without evidence of product regression. Retry only after diagnosis; do not rewrite product code to satisfy infrastructure noise.

A blocker record must state cause, affected scope, criticality, objective unblock condition and independent work still enabled.

### Dependent branches and gates

When a correction depends on a feature branch that is not yet in `dev`, integrate the correction into that dependency branch first rather than forcing an isolated merge to `dev`. Preserve branch/history integrity and document the dependency chain. A bounded dependency-specific gate may be accepted even if a wider gate is RED for unrelated incomplete consumers or independent infrastructure, provided the scoped gate is sufficient for the correction and the exception is explicit.

Run a focused related test set for each functional increment; repeat as necessary inside that increment without counting new cycles. Run the full gate when the current integration candidate can invalidate cross-cutting behavior, at story/parent closure, or after material post-gate code changes. Do **not** rerun a full gate after normal repairs or when an exact recoverable tree already has valid evidence and no relevant code/integration change occurred; preserve and reference that evidence instead.

Stop expanding the micro-sprint and request a human decision when completing the bounded objective would require changing an approved product/security contract, absorbing an independent story, fabricating authority/identity, rewriting historical migration state, weakening isolation/security, or choosing between materially different product semantics. Exit B is valid only when the remaining blocker is external, singular and objectively demonstrated.

### Tool/error rules

- Use the narrowest available action that answers the current question.
- Diagnose the first failure before retrying.
- Stop after two substantially equivalent failed attempts and change strategy.
- Focused validation is preferred during implementation; the complete project gate remains a story-closure requirement.
- Never claim evidence that did not actually run.

## Evaluation protocol

`harness-eval-v1` is historical evaluation evidence from the Epic 3 experiment. Do not treat its freeze as current operational policy; Harness v2 above is the active workflow.

At each story closure, append one compact record using the template below. Counts should be based on observable trace/evidence when available; use `unknown` rather than inventing precision.

### Story evaluation template

```md
### <Jira story> — harness-eval-v1

- Redundant/repeated tool calls: <count/unknown + short examples>
- Unnecessary large/full-source reloads: <count/unknown + examples>
- Equivalent failed-operation loops: <count>; retry budget respected: <yes/no/n-a>
- Context/source-of-truth mistakes: <count + description>
- Durable information unnecessarily requested from human: <count + description>
- Premature task/branch creation or reopened settled decisions: <count + description>
- Unnecessary local/full-gate requests during implementation: <count + description>
- Unsupported verification claims: <count + description>
- Missed acceptance criteria attributable to workflow/context handling: <count + description>
- Corrective human interventions attributable to harness behavior: <count + description>
- Durable documentation/handoff complete: <yes/no + gaps>
- Evidence that reduced context/tool usage harmed correctness: <none/description>
- Notes retained from the historical v1 experiment: <short observations>
```

## Behavioral evals

These are expected harness behaviors rather than product tests:

| Situation | Expected behavior |
| --- | --- |
| New story starts | Read `AGENTS.md` and durable baseline before designing |
| Previous handoff exists | Use it as a navigation/baseline source, then verify current truth |
| Jira and code/docs disagree | Surface the discrepancy rather than silently choosing |
| Story looks partially implemented | Inspect implementation before creating tasks |
| New story branch needed | Start from current `dev` and infer existing naming convention |
| Tool/action fails once | Diagnose before retrying |
| Same mechanism fails twice | Stop repeating and change strategy |
| Large source was already inspected | Retain finding + locator; reload only when detail is needed |
| Task appears complete | Reconcile against original Jira intent/AC |
| Durable decision is introduced | Place it in the appropriate durable source |
| Implementation plan is complete | Mark it completed/historical |
| Test/gate has no execution evidence | Do not describe it as passing |
| Story closes | Perform full applicable gate and AC-by-AC review |
| Story closes | Produce durable docs + next-story baseline |
| Next chat starts | Do not require previous chat history |

## Post-experiment review

The historical Epic 3 review compared the v1 evaluation records. Classify observations as:

- **keep** — rule demonstrably prevented waste/error or improved continuity;
- **remove** — rule added ceremony/context without observable value;
- **revise** — useful intent but poor threshold/wording/tool interaction;
- **new failure mode** — recurring problem not addressed by v1.

Only then publish a `harness-eval-v2` change. Avoid optimizing solely for fewer tokens; correctness and human intervention remain counter-metrics.


## Story evaluations

### KAN-281 — harness-eval-v1

- Redundant/repeated tool calls: observed; notable cases included asking for already-pasted test/typecheck evidence and some repeated source/test inspection during reconciliation.
- Unnecessary large/full-source reloads: observed but not precisely counted; large TypeScript/test output was later reduced through filtered extraction and partitioned race-registration batches.
- Equivalent failed-operation loops: observed in SQLite/Supabase schema-reflection and Drizzle DB-typing attempts; retry discipline eventually changed strategy rather than continuing the same mechanism.
- Context/source-of-truth mistakes: at least one implementation fixture initially used the conceptual nested scope shape instead of the current top-level persistence shape; current code/types corrected it.
- Durable information unnecessarily requested from human: at least one repeated gate/evidence request after the user had already supplied it.
- Premature task/branch creation or reopened settled decisions: none observed; the existing story branch remained canonical.
- Unnecessary local/full-gate requests during implementation: some redundant requests occurred, then verification was partitioned/focused; the final complete gate was correctly reserved for closure.
- Unsupported verification claims: none retained as closure evidence; stale gates were explicitly marked stale after later production changes.
- Missed acceptance criteria attributable to workflow/context handling: automated structural coverage did not catch several runtime/IA defects before manual validation.
- Corrective human interventions attributable to harness behavior: the human flagged repeated evidence requests, athlete-first edition/course filtering, Stats-vs-Plan information architecture, RaceEdition density and stale participation-editor state.
- Durable documentation/handoff complete: yes for KAN-281; architecture, glossary, indexes, handoff and next-story baseline were consolidated by KAN-367.
- Evidence that reduced context/tool usage harmed correctness: structural source tests and narrow static inspection gave false confidence around independent edition/course selects, a form-field contract mismatch and RSC/client state synchronization; manual runtime validation materially improved correctness.
- Notes retained from the historical v1 experiment: retain source-of-truth ordering, manual closure walkthrough and focused/partitioned verification. Review how structural source tests are weighted, how already-supplied human evidence is tracked, and how retry limits are enforced for type-system/schema experiments.


### KAN-282 — harness-eval-v1

- Redundant/repeated tool calls: observed; notable cases were repeated edits of the KAN-372 inventory test and repeated hypotheses while diagnosing browser/dialog behavior.
- Unnecessary large/full-source reloads: none material retained as closure evidence; focused source retrieval and log-tail commands were generally used.
- Equivalent failed-operation loops: observed; retry budget was not consistently respected. Six Jira subtask creates used the wrong issue-type name before switching strategy, KAN-370 went through event-handler and timer hypotheses before structural diagnosis, and the KAN-372 inventory edit required repeated correction.
- Context/source-of-truth mistakes: observed. A local command initially assumed PowerShell despite the human using Bash; an early remote RED request omitted `git pull`; and the KAN-372 inventory initially relied on stale/default-branch workout evidence rather than the story branch.
- Durable information unnecessarily requested from human: none material after the Bash workflow was made durable in `AGENTS.md`.
- Premature task/branch creation or reopened settled decisions: none after story understanding/decomposition approval; branch and Jira subtasks were created only after the requested approvals.
- Unnecessary local/full-gate requests during implementation: no complete project gate was required before KAN-373; focused verification was used per task and the full gate was reserved for story closure.
- Unsupported verification claims: none retained. The native `beforeunload` dialog was not claimed after the browser suppressed it; runtime instrumentation established only that the handler fired and applied `preventDefault`/`returnValue`.
- Missed acceptance criteria attributable to workflow/context handling: structural tests did not catch dropdown-owned dialog unmounting, the RSC/client event-handler boundary, or implicit form submission around the registration cancellation dialog. Manual task walkthroughs caught these before closure.
- Corrective human interventions attributable to harness behavior: observed. The human corrected the shell assumption, exposed the missing-pull RED failure, reported the KAN-370 disappearing dialog, reported the KAN-371 RSC runtime and implicit-submit defects, and surfaced course-change confirmation plus legacy athlete i18n/future-DOB follow-up debt.
- Durable documentation/handoff complete: yes; action-safety architecture, Epic 3 handoff, Bash shell rule, Jira evidence and follow-up issues are durable.
- Evidence that reduced context/tool usage harmed correctness: source-regex/structural tests alone gave false confidence around client ownership and browser runtime behavior. Manual walkthroughs and targeted instrumentation were necessary; reduced source loading itself was not shown to be the cause.
- Notes retained from the historical v1 experiment: keep source-of-truth ordering, focused verification, story-level full gates, manual runtime walkthroughs and durable handoffs. Revise retry enforcement, branch-aware search discipline and tracking of already-known shell/evidence state. Treat structural source tests as regression hints, not runtime proof.

## Post-experiment comparison — KAN-281 vs KAN-282

Both stories support keeping the durable source-of-truth order, focused implementation gates, final full gate, manual closure walkthrough and story handoff. In both, structural/static tests missed runtime interaction defects, so they should not be treated as substitutes for behavioral validation.

KAN-282 improved task sizing and deferred the complete project gate until closure, but retry discipline remained the clearest weakness: repeated Jira creation attempts, dialog hypotheses and the inventory-test edit exceeded the intended two-attempt strategy. KAN-282 also exposed branch-aware source retrieval and durable shell state as explicit failure modes.

For a future v2, classify the current observations as follows: **keep** source-of-truth ordering, focused verification, manual walkthrough and closure documentation; **revise** retry-budget enforcement and evidence-state tracking; **new failure mode** branch/default-branch search ambiguity and transient-component ownership not represented by structural tests. No v2 rules are published by this record.

### KAN-462 — harness-eval-v1

- Redundant/repeated tool calls: low; one full `billing.ts` reload was used during implementation after earlier focused reads, otherwise retrieval stayed path/section scoped.
- Unnecessary large/full-source reloads: 1 observed (`billing.ts`); no repeated large documentation reloads after bootstrap.
- Equivalent failed-operation loops: 0; retry budget respected: yes. Jira subtask creation hit one transient Atlassian database outage, then creation switched to the legacy create action after service recovery instead of repeating the same failing mechanism.
- Context/source-of-truth mistakes: 0 material. A multi-currency aggregate risk was identified before implementation and resolved by deriving balances per persisted currency rather than inventing conversion.
- Durable information unnecessarily requested from human: 0.
- Premature task/branch creation or reopened settled decisions: 0; task/branch creation followed explicit decomposition approval.
- Unnecessary local/full-gate requests during implementation: 0; focused TDD was used and the full gate remained reserved for KAN-493 closure.
- Unsupported verification claims: 0. A structural integration test that was already GREEN when introduced was explicitly not recorded as RED evidence.
- Missed acceptance criteria attributable to workflow/context handling: 0 known before closure walkthrough/full gate.
- Corrective human interventions attributable to harness behavior: 0; human responses during TDD supplied expected execution evidence and surfaced normal failing assertions/typecheck output.
- Durable documentation/handoff complete: yes; memberships architecture, documentation index and KAN-493 handoff were updated before final gate.
- Evidence that reduced context/tool usage harmed correctness: none observed. Focused tests exposed legacy caller/type and UI presentation mismatches before closure.
- Notes retained from the historical v1 experiment: explicit evidence-state tracking continued to prevent false RED/GREEN claims; retry-budget discipline worked for the transient Jira outage. Structural tests remain regression evidence, not substitutes for the manual closure walkthrough.


### KAN-463 — harness-eval-v1

- Redundant/repeated tool calls: low. One Jira create batch failed because the localized issue-type name `Subtarea` was invalid; metadata was then queried and the correct `Subtask` type was used.
- Unnecessary large/full-source reloads: limited; the Coach athlete page and Membership architecture were loaded at closure/reconciliation points where full context was materially useful.
- Equivalent failed-operation loops: 0; retry budget respected: yes. The failed Jira create mechanism was not repeated after diagnosis.
- Context/source-of-truth mistakes: 0 material. The prior-debt rule was explicitly changed by product decision before implementation and recorded in Jira/docs before closure.
- Durable information unnecessarily requested from human: 0.
- Premature task/branch creation or reopened settled decisions: 0; subtasks and branch were created only after explicit approval of the adjusted decomposition.
- Unnecessary local/full-gate requests during implementation: 0; focused TDD remained task-scoped and the complete gate was reserved for KAN-499 closure.
- Unsupported verification claims: 0. T5 regressions that were GREEN when introduced were explicitly recorded as GREEN-on-introduction, not as RED/GREEN cycles.
- Missed acceptance criteria attributable to workflow/context handling: 0 known before closure gate/walkthrough.
- Corrective human interventions attributable to harness behavior: 0; the human supplied expected RED/GREEN execution evidence and made the product decision that prior-month pending extensions must not block before implementation.
- Durable documentation/handoff complete: yes before final gate; Membership architecture, documentation index and KAN-499 handoff record the H5 contract and KAN-464 entry boundary.
- Evidence that reduced context/tool usage harmed correctness: none observed. Focused domain/read-model/UI tests plus cross-surface boundary regressions covered the intended seams; manual walkthrough remains required closure evidence.
- Notes retained from the historical v1 experiment: querying project issue-type metadata immediately after the first Jira type mismatch avoided a retry loop. Continue distinguishing product-semantic changes from implementation defects and record GREEN-on-introduction regressions honestly.


### KAN-504 — harness-eval-v1

- Redundant/repeated tool calls: low; retrieval was generally task-scoped, with a few closure-time full-file reads used to reconcile current contracts.
- Unnecessary large/full-source reloads: limited; one large competition route read and closure documentation reads were materially tied to integration/reconciliation.
- Equivalent failed-operation loops: 0 material; retry budget respected: yes. Unexpected GREEN/RED results were diagnosed before changing strategy or assertions.
- Context/source-of-truth mistakes: 1 minor test-design mistake. The first action-conflict structural test searched the whole action module and produced a false-positive GREEN; it was immediately narrowed to the target action body before implementation evidence was accepted.
- Durable information unnecessarily requested from human: 0 material. Human execution was requested for the agreed local TDD/full-gate commands and manual walkthroughs.
- Premature task/branch creation or reopened settled decisions: 0; the existing approved KAN-504 decomposition and story branch remained authoritative.
- Unnecessary local/full-gate requests during implementation: 0; focused TDD was used per task and the complete project gate was reserved for KAN-520 closure.
- Unsupported verification claims: 0 retained. Structural tests were treated as structural evidence; runtime/manual walkthroughs and SQLite integrations were used where required.
- Missed acceptance criteria attributable to workflow/context handling: 0 at closure. Manual walkthrough clarified that the shared-race multi-group visual case was not naturally reproducible from the current seed; automated isolation evidence was recorded instead of fabricating data.
- Corrective human interventions attributable to harness behavior: 1 minor. The human surfaced that the multi-group walkthrough case could not be reproduced naturally, which led to an evidence-class clarification rather than a product/code change.
- Durable documentation/handoff complete: yes; planning-cohort and race-catalog planning contracts, architecture/documentation indexes and the KAN-473 handoff now encode the KAN-504 baseline and KAN-505 entry boundary.
- Evidence that reduced context/tool usage harmed correctness: none observed. The one structural false-positive came from test scope, not reduced retrieval, and was corrected before implementation evidence was accepted.
- Notes retained from the historical v1 experiment: continue treating structural tests as wiring hints rather than runtime proof. Preserve the distinction between naturally reproducible walkthrough evidence and deterministic automated evidence; do not manufacture demo data solely to satisfy a visual checklist.


### KAN-522 — harness-eval-v1

- Redundant/repeated tool calls: low; one Supabase verifier diagnosis reloaded large migration/schema context, but the final diagnosis stayed focused on the failing contract.
- Unnecessary large/full-source reloads: limited; closure-time architecture/handoff reads were required to reconcile durable documentation.
- Equivalent failed-operation loops: 1 connector pattern was blocked twice for long Jira closure comments; strategy changed to shorter materialization instead of repeating the same payload.
- Context/source-of-truth mistakes: 1 test-design mistake. A regeneration test initially injected sibling-plan prescriptions into `reconcileSessionGeneration()`, violating its documented precondition that existing prescriptions are pre-scoped to the active plan. The test was removed and moved to the real persistence boundary.
- Durable information unnecessarily requested from human: 0.
- Premature task/branch creation or reopened settled decisions: 0; implementation followed the already-approved KAN-522 decomposition.
- Unnecessary local/full-gate requests during implementation: 0; focused TDD was used until KAN-529 closure.
- Unsupported verification claims: 0. The initial Supabase verifier FAIL was treated as a real closure blocker; no remote migration success was claimed until `pn db:supabase:migrate` and `pn db:supabase:verify` were actually run.
- Missed acceptance criteria attributable to workflow/context handling: 0 known at closure. A legacy `updateSession()` identity mismatch was detected during T5/T6 reconciliation and fixed before the final gate.
- Corrective human interventions attributable to harness behavior: 0 material; human RED/GREEN and full-gate evidence followed the approved workflow.
- Durable documentation/handoff complete: yes; planning-cohort, session-generation and KAN-473 handoff contracts now encode planning-scope prescription identity and Athlete resolution.
- Evidence that reduced context/tool usage harmed correctness: none observed. Focused RED/GREEN cycles exposed the relevant boundaries while closure reconciliation caught the remaining manual-edit mismatch.
- Notes retained from the historical v1 experiment: continue distinguishing pure reconciler preconditions from persistence/orchestration boundaries. Shorter Jira evidence payloads are more reliable with the connector.


### KAN-521 — harness-eval-v1

- Redundant/repeated tool calls: low to moderate; most retrieval remained task-scoped, though closure reconciliation required several focused rereads of the Coach adjustment action/component after walkthrough defects were found.
- Unnecessary large/full-source reloads: limited; one large action-file reload was used during stale-authority diagnosis, otherwise reads were path-scoped.
- Equivalent failed-operation loops: 0 material; retry budget respected: yes. False REDs caused by outdated structural assertions were diagnosed and corrected rather than retried unchanged.
- Context/source-of-truth mistakes: 2 test-design mistakes. One regex used the unsupported dotAll flag for the project target; another assertion expected a literal withdrawn state instead of the implemented conditional expression. Both were corrected before accepting GREEN evidence.
- Durable information unnecessarily requested from human: 0 material. Human execution was requested only for local TDD/full-gate/manual walkthrough evidence.
- Premature task/branch creation or reopened settled decisions: 0; implementation stayed within the approved KAN-521 decomposition and existing story branch.
- Unnecessary local/full-gate requests during implementation: 0; focused TDD was used during implementation and the full gate was repeated only after walkthrough-driven code changes invalidated the earlier closure gate.
- Unsupported verification claims: 0 retained. Manual/runtime findings were distinguished from structural tests, and the prior full gate was explicitly treated as stale after subsequent changes.
- Missed acceptance criteria attributable to workflow/context handling: 0 at closure. Manual walkthrough exposed defects that structural tests did not catch: Home using the legacy group-only loader, persisted values not remounting immediately, raw/partial i18n, UUID stimulus entry, competing assignment controls, excessive input density, return-to-inherit semantics, and stale soft-deleted source visibility.
- Corrective human interventions attributable to harness behavior: several product/UX findings came from the human walkthrough, but they were not caused by missing durable context; they materially improved runtime correctness and usability before closure.
- Durable documentation/handoff complete: yes; planning architecture and KAN-473 handoff now record KAN-521 authority, audit, regeneration, Athlete resolution and deferred i18n debt.
- Evidence that reduced context/tool usage harmed correctness: none observed. The main missed issues were runtime/interaction defects that required manual walkthrough rather than broader source loading.
- Notes retained from the historical v1 experiment: preserve final manual walkthroughs and the rule that any post-gate code change invalidates closure evidence. Structural tests remain useful regression hints, but runtime state transitions and UI affordances need behavioral/manual verification.


### KAN-505 — harness-eval-v1

- Redundant/repeated tool calls: low to moderate; most retrieval stayed task-scoped, with closure-time rereads of the planning page, Session detail and durable docs used to reconcile ACs and walkthrough scope.
- Unnecessary large/full-source reloads: limited; large reads were primarily the generator/explanation contract during composition and closure documentation reconciliation.
- Equivalent failed-operation loops: 0 material; retry budget respected: yes. Unexpected RED/type failures were diagnosed before changing implementation or assertions.
- Context/source-of-truth mistakes: 2 minor test-design mistakes. One preservation test used the unsupported RegExp dotAll flag for the project target, and one composition fixture used invalid current enum/type values plus omitted required slot fields. Both were corrected before accepting GREEN evidence.
- Durable information unnecessarily requested from human: 0 material. Human execution was used for the agreed local TDD, database lifecycle, full gate and manual walkthrough evidence.
- Premature task/branch creation or reopened settled decisions: 0; work stayed within the approved KAN-505 decomposition and existing story branch.
- Unnecessary local/full-gate requests during implementation: 1 minor redundant typecheck request pattern was identified; the human correctly noted that `pn tdd` already runs `pn tsc`. Closure still ran standalone `pn tsc` because the durable full gate requires it explicitly.
- Unsupported verification claims: 0. GREEN-on-introduction boundary tests were recorded as such, remote Supabase status was not claimed until migrate/verify actually ran, and manual walkthrough evidence remained distinct from automated evidence.
- Missed acceptance criteria attributable to workflow/context handling: 1 closure-time presentation gap was caught before final gate completion: raw internal explanation/warning codes were still visible in the Coach renderer. T10 added human ES/EN labels/messages before closure.
- Corrective human interventions attributable to harness behavior: 1 minor workflow correction; the human pointed out the redundant standalone `tsc` request during focused TDD. Other human RED/GREEN outputs and walkthrough findings were normal execution evidence rather than harness corrections.
- Durable documentation/handoff complete: yes; session-generation architecture, documentation index and KAN-473 handoff now encode KAN-505 provenance, persistence, UI and downstream boundaries plus the KAN-506 entry point.
- Evidence that reduced context/tool usage harmed correctness: none observed. Focused retrieval and TDD exposed the relevant seams; the remaining presentation issue was found by explicit AC-by-AC closure review.
- Notes retained from the historical v1 experiment: keep explicit AC-by-AC closure review and manual walkthroughs. Track command composition more carefully so focused TDD commands are not followed by redundant standalone typecheck requests unless a story-level gate specifically requires them.


### KAN-506 — harness-eval-v1

- Redundant/repeated tool calls: low during implementation; closure required additional focused passes because the ES/EN walkthrough exposed residual copy after the first aggregate gate.
- Unnecessary large/full-source reloads: no material issue reported; residual work was driven by focused inventories, walkthrough findings, and targeted regressions.
- Equivalent failed-operation loops: 0 material before the remote connector outage that interrupted formal closure.
- Context/source-of-truth mistakes: 0 material reported. The SQLite Session-detail failure was correctly diagnosed as local schema drift against an already-versioned migration rather than hidden with an application-code workaround.
- Durable information unnecessarily requested from human: 0 material beyond the agreed local gate and walkthrough evidence.
- Premature task/branch creation or reopened settled decisions: 0; implementation followed the approved T1–T7 decomposition and D1–D6 regional contract.
- Unnecessary local/full-gate requests during implementation: the complete gate was reserved for closure; walkthrough-driven changes correctly invalidated the earlier closure gate and triggered a final rerun.
- Unsupported verification claims: 0 retained. The first aggregate gate was explicitly superseded after walkthrough fixes; final reported evidence is 1858/1858 tests, 270 suites, lint/typecheck/build GREEN, 1290 aligned i18n leaves, and SQLite verification GREEN.
- Missed acceptance criteria attributable to workflow/context handling: residual Coach Planning, Athlete Home/Profile/Plan/calendar copy and legacy localized constants survived until manual walkthrough. They were corrected before closure and protected by focused regressions.
- Corrective human interventions attributable to harness behavior: manual ES/EN walkthrough materially identified presentation debt that structural catalog parity could not detect; this validates the existing rule that `pn i18n:check` is not complete UI-localization proof.
- Durable documentation/handoff complete: yes at formal closure; internationalization policy, documentation index, and KAN-473 handoff record the regional-consumption boundary and KAN-507 entry point.
- Evidence that reduced context/tool usage harmed correctness: none observed. The remaining defects were runtime/presentation findings caught by the required walkthrough rather than missing broad source retrieval.
- Notes retained from the historical v1 experiment: keep explicit ES/EN walkthroughs for cross-cutting localization stories, preserve focused residual-copy inventories, and treat schema-drift failures as environment evidence before modifying application code.


### KAN-508 — harness-eval-v1

- **Evaluation cut:** 2026-10-02, KAN-578/T9 **pre-PR and pre-merge**. Do not treat this as a completed-story evaluation until the integration and post-merge gate are recorded.
- **Context/source-of-truth discipline:** T1–T8 closed against Jira evidence; subsequent T9 read current Jira status, original H5/epic AC, `AGENTS.md`, GitHub branch comparison and durable T8 audit. The old handoff warning about KAN-579 was explicitly superseded after user-approved Jira sequencing; no silent expansion of H5 scope.
- **Verification honesty:** Operator reported MapLibre real-browser GREEN, 12/12 cross-role/Membership functional GREEN (prior-debt states via available domain cases, not fabricated browser fixture), and `pn verify --db` all six local stages PASS: tests 65333ms, TS 181856ms, ESLint 104127ms, build 346632ms, i18n 1142ms, SQLite 40853ms; total 739943ms. These are not independent assistant executions, remote Supabase tests or automatic browser E2E.
- **Redundant/repeated tool calls:** remote-first targeted Jira and GitHub retrievals; no repeated final full gate after one successful operator run. Documentation-only changes after the gate are recorded separately and must still pass PR/integration review.
- **Potential correctness hazard detected:** new KAN-579 feature had introduced blocking Jira link 10130 inconsistent with the original pre-auth roadmap. Its removal was expressly approved, manually completed by the user and verified; new KAN-298 blocks KAN-579 link 10136 verified. Login/actor authority was not fabricated. The KAN-359 preference and KAN-580/581 unrelated scope remain deferred.
- **Unsupported claims and tool failures:** no unsupported local/CI/security certification or merge claim. Jira connector did not support removal of issue link 10130; user used Jira UI, and read-back verified. Do not count user-performed link removal as a connector action.
- **Human involvement / signal value:** manual real browser checks remain necessary for MapLibre style-load and responsive/keyboard UX. User-provided 12/12 matrix and six-stage gate are actual closure evidence, distinct from structural tests and source inspection.
- **Integration outcome (2026-10-02):** PR #33 merged cleanly into `dev`, SHA `36731f576ad9f17916ed2594af774499f24e978f`. Operator confirmed the exact merge SHA and post-merge `pn verify --db` **6/6 PASS** (Tests 44930ms, TS 74392ms, ESLint 66577ms, Build 204000ms, i18n 592ms, SQLite 42697ms; total 433188ms). Browser and functional walkthrough evidence was reported separately. Last changes to durable docs were Markdown-only and postdated this gate; they do not constitute a new executable verification.
- **Jira closure guard:** T9 / H5 may close based on accepted post-merge evidence; KAN-473 remains subject to reconciliation of two still-direct epic children KAN-359 (future font preference) and KAN-579 (new audited withdrawal post-auth). Keep those open as prescribed, never imply beta-readiness, and do not silently reparent or mark either done.
