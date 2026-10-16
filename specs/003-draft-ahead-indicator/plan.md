# Implementation Plan: Draft-Ahead-of-Published Indicator

**Branch**: `003-draft-ahead-indicator` | **Date**: 2026-10-16 | **Spec**: [spec.md](spec.md)
**Input**: Feature specification from `specs/003-draft-ahead-indicator/spec.md`

Supporting documents: [research.md](research.md) (every decision, with the code it was checked
against) · [data-model.md](data-model.md) · [contracts/sync-check.md](contracts/sync-check.md) ·
[contracts/topbar-menu-card.md](contracts/topbar-menu-card.md) · [quickstart.md](quickstart.md).

## Summary

The app builds, on the server, the page that a republish would write right now (the same
function `publish` uses), and compares it with the live `published.json` as it is stored. If the
two differ in anything but bookkeeping (`updatedAt`, `publishedAt`, `slug`), the cat is **ahead**;
if they match, **in sync**; if the page's own content matches but the photo details cannot be
built, **unknown**. Nothing new is stored, so cats published before this feature work on day one
(FR-016).

- **Core** (`src/core/profile/`): `judgeSync` (pure) and the shared page assembly that `publish`
  also calls. Unit-tested to 95 %.
- **Adapter** (`src/adapters/pipeline/draft-sync.ts`): only orders the reads, then calls core.
- **Boundary**: two read-only Route Handlers, not Server Actions (research R4: Next.js runs
  Server Actions one at a time per browser, so a check would queue behind a photo edit or a
  publish). The list endpoint fails as a whole on a store outage (only the typed corrupt-document
  case becomes `unknown` per cat). The builder also gets its first answer for free inside `loadDraft`, which already
  holds the draft, the photo records and the live copy.
- **Builder**: a small hook re-checks after each saved draft, each photo-record change and each
  restore; the newest check wins. `PublishMenu` shows "Republish" with a clay dot and opens with
  the note; the list card gets a "changes not live" chip.
- **Profile list** (the SC-005 question): the exact check, run **after the list has painted**,
  in one request that reads live cats with bounded concurrency. The list's own request is not
  touched, so its speed cannot change (research R2).

## Technical Context

**Language/Version**: TypeScript 5 (strict, `noUncheckedIndexedAccess`), Node 22, React 19.2,
Next.js 16.3.4 (App Router; `proxy.ts`, async `params`).
**Primary Dependencies**: Zod 4 (already used for every boundary). No new dependency.
**Storage**: None added. Reads `draft.json`, `published.json` and the media `asset.json` records
through the existing `ProfileStore` and `MediaStore` ports. Nothing is written (FR-014).
**Testing**: Vitest 5 (unit, component with jsdom, contract; coverage over those three only,
core ≥ 95 %, app ≥ 80 %) and Playwright (one end-to-end journey, no coverage). Existing helpers:
`tests/unit/core/profile/builders.ts`, `tests/unit/core/media/builders.ts`,
`tests/unit/adapters/pipeline/helpers.ts`, `tests/contract/boundary.helpers.ts`,
`tests/fakes/*`, `tests/e2e/_lib/*`.
**Target Platform**: The builder in a browser at 360 px and up (phone) and at desktop widths;
Cloud Run (max 2 instances, request concurrency 50, `infra/terraform/cloud-run.tf`) in
production; filesystem store in development.
**Project Type**: Single Next.js web application (`src/core`, `src/adapters`, `src/app`, `src/ui`).
**Performance Goals**: SC-001 and SC-002 — the topbar is right within 2 s of a confirmed save
(budget for the check itself: p95 ≤ 1 s on the production store). SC-005 — the list's first
paint is no more than 1 s slower than today with 50 live cats; this plan makes the added cost
zero by moving the work after paint. Marker arrival target (planning figure, not a spec number):
≤ 3 s for 50 live cats.
**Constraints**: Core imports no framework (ESLint-enforced). A failed or slow check never blocks
editing or publishing and never shows a false "Republish" (FR-015). Detection never writes
(FR-014). No change to the stored document or media schema, so no migration (Principle VI).
Phone label must fit 360 px (FR-018). WCAG 2.1 AA (FR-019).
**Scale/Scope**: 1 cat per builder check (about 3 + *n* store reads, *n* = photo records);
up to 50 live cats per list check, concurrency capped at 6.

No `NEEDS CLARIFICATION` remains. Two facts could not be proven by reading and are turned into
test-first tasks instead (see research R1 → "Not verified"): whether any pre-F23 manifest with
absolute `https:` media URLs exists in the real store, and the real-store read latency behind
the 1 s budget.

## Constitution Check

*GATE: passes before research and again after design.*

| Principle | Status | Evidence |
|-----------|--------|----------|
| I. Modular, framework-free core | PASS | The decision rule is `src/core/profile/sync-state.ts` (`judgeSync`), plus `published-assembly.ts` shared with `publish`; neither imports React or Next. The adapter `src/adapters/pipeline/draft-sync.ts` only reads and calls core (as `publish.ts:54-69` does). Route Handlers, `loadDraftWith` and the UI hook only delegate. Stores arrive through the existing injected `Container` ports; nothing is constructed in consumers. |
| II. Test-first | PASS | research R7 lists the failing tests per layer, written and seen red before code (false-alarm and denial cases first: save-with-no-change, undo-back-to-live, unused-photo edit, unbuildable media, unreadable live copy, store failure, stale response). |
| III. Verified coverage | PASS | New core files are pure and fully reachable from unit tests (95/95). Adapter, routes and hooks sit in the 80 % app bar and have unit, contract and component tests. The one end-to-end journey does not count toward coverage. No new coverage exclusion. |
| IV. Strict typing | PASS | Wire values are Zod enums with types inferred; the client parses responses with the schema, no `as`, no `any`. |
| V. Automated quality gates | PASS | `pnpm lint`, `format:check`, `typecheck`, `test` unchanged and required. No dead code: nothing is added "for later"; `checkReadiness` is deliberately not called by the check (R1). |
| VI. Contract-driven boundaries | PASS | Both Route Handlers validate the path id with `ProfileIdSchema` and answer a typed, schema-validated body or the shared error body (`src/app/api/_lib/respond.ts`). `loadDraft` gains one typed field. The stored profile and media schemas are untouched, so no migration or round-trip change. A contract test pins both responses with strict schemas. |
| VII. Simplicity and YAGNI | PASS | No stored fingerprint, no cache, no new port, no new dependency, no polling, no cross-tab sync. The only refactor is extracting the page assembly that two callers (`publish`, `judgeSync`) now share. The list marker reuses the same rule instead of a second, cheaper rule. |
| VIII. Guarded AI editing | PASS | No helper change. Helper edits land in the draft, so the same check covers them (spec "Out of scope"). The check only reads: a test asserts `writePublished`, `writeDraft` and `writeAsset` are never called (FR-014). |
| IX. Craft, motion, accessibility | PASS | Only existing tokens: `bg-clay`, `text-clay`, `bg-card`, `font-label`. No motion added. Label changes as well as colour; announced state; clay on white is 5.37:1 and on paper 4.89:1 (computed from `src/ui/tokens.css`); focus styles unchanged; list chip has its own white ground so it never sits as text on a photo. Keyboard path asserted in component tests; axe run in the end-to-end journey. |
| Engineering Standards — layout, errors, logging | PASS | Server code stays under `src/adapters` and `src/app` with `server-only`. Expected conditions (unreadable live copy, unbuildable media) are typed results, not exceptions; infrastructure failures use the shared error body (generic message, detail to the structured logger). No `console.log`. |
| Engineering Standards — dependencies | PASS | None added. |
| Engineering Standards — ADR | PASS (task) | The rule "ahead = rebuild and compare, no stored stamp" is part of the publishing model and costly to reverse, so it gets ADR-019 (task, not written here). |
| Quality Gates — security review | REQUIRED | New authenticated endpoints that read draft and published documents. Review scope: session re-check in each handler (not only the proxy), id validated before any path, no draft content in the response (state words only), generic 500 body. |
| Quality Gates — accessibility review | REQUIRED | Topbar, menu note, list chip, 360 px fit. |
| Quality Gates — performance review | REQUIRED | SC-005 measurement (quickstart "Speed check"). |

**Result: no violations; Complexity Tracking is empty.** One deviation from the brief, not from
the spec or the constitution, is recorded in research R4 (Route Handlers instead of a Server
Action).

## Project Structure

### Pre-implementation gate

`checklists/requirements.md` still has unchecked items. Under the constitution's
Pre-implementation Gate 1 and `CLAUDE.md`, **implementation must not start until the maintainer
ticks them**. Agents do not tick, uncheck or reword them. `/speckit-tasks` may be run; code may not.

### Documentation (this feature)

```text
specs/003-draft-ahead-indicator/
├── spec.md                       # Feature specification (approved)
├── plan.md                       # This file
├── research.md                   # Decisions, rationale, alternatives, verified-in-code tables
├── data-model.md                 # The three-state result and exactly what is compared
├── quickstart.md                 # Runnable checks mapped to the user stories
├── contracts/
│   ├── sync-check.md             # The two read-only endpoints and the loadDraft field
│   └── topbar-menu-card.md       # Button, menu and card states, labels, announcements
├── checklists/requirements.md    # Reviewer-owned; not touched
└── tasks.md                      # Task breakdown (/speckit-tasks output, later)
```

### Source Code (repository root)

```text
src/
├── core/profile/
│   ├── published-assembly.ts   # NEW  buildPublished(doc, media, publishedAt): the one place
│   │                           #      `{...doc, publishedAt, slug, media}` is built and validated
│   └── sync-state.ts           # NEW  SyncState / SyncCheck / wire schemas, judgeSync(), comparison helpers
├── adapters/pipeline/
│   ├── publish.ts              # CHANGE line 63-65 only: call buildPublished (same behaviour, pinned by publish.test.ts)
│   └── draft-sync.ts           # NEW  judgeLive(deps, doc, assets, storedLive), checkSync(deps, pid), checkAllSync(deps)
├── app/
│   ├── actions/_lib/profiles.ts        # CHANGE LoadedDraft gains `sync` (opt-in `withSync`); publication() also returns the parsed live copy
│   ├── actions/profiles.ts             # CHANGE loadDraft(id, options?) passes `withSync` through
│   ├── api/_lib/sync.ts                # NEW  getSync(deps, request, id) and getAllSync(deps, request): session, id, respond
│   ├── api/profiles/[id]/sync/route.ts # NEW  GET, thin, `dynamic = "force-dynamic"` (as api/carousel/route.ts:5)
│   ├── api/profiles/sync/route.ts      # NEW  GET, thin, `force-dynamic`, passes request.signal
│   └── (builder)/builder/[id]/page.tsx # CHANGE render call asks for `withSync`, passes result.sync to <Builder>
│       (preview page and both generateMetadata calls do not ask, so they do no extra work)
│   (src/proxy.ts: no change, matcher "/api/profiles/:path*" already covers both routes)
└── ui/builder/
    ├── sync-client.ts          # NEW  fetchSync(id, signal), fetchListSync(signal): fetch + Zod parse, null when unknown
    ├── use-draft-sync.ts       # NEW  hook: initial value, triggers, newest-wins, offline rule
    ├── use-publishing.ts       # CHANGE own `sync`, expose `ahead`; publish success aborts in-flight checks then sets in_sync only if the doc is unchanged since flush (else re-checks); restore re-checks
    ├── Builder.tsx             # CHANGE take `initialSync`, hand it to usePublishing (props only)
    ├── PublishButton.tsx       # CHANGE order items (Republish first when ahead), pass `ahead`
    ├── PublishMenu.tsx         # CHANGE new `ahead` prop (alongside `note`): label, dot, describedby id, ahead note slot above the save-line note. 188 lines today, so the new parts live in the sibling below to stay under the 200-line ceiling
    ├── PublishAheadNote.tsx    # NEW  small sibling: the visible ahead note, the visually hidden description, and the polite live region that speaks only after a change (no contract change: the contract names behaviour, not components)
    ├── publish-strings.ts      # CHANGE four strings (AHEAD_NOTE, UP_TO_DATE, CHANGES_NOT_LIVE, REPUBLISH)
    ├── use-list-sync.ts        # NEW  hook for the list: one fetch after mount for live cats
    ├── ProfileList.tsx         # CHANGE call the hook, pass `changesNotLive` per card
    └── ProfileCard.tsx         # CHANGE chip beside the Badge, aria-describedby on the link

tests/
├── unit/core/profile/sync-state.test.ts           # NEW  judgeSync tables (the heart of the feature)
├── unit/core/profile/published-assembly.test.ts   # NEW
├── unit/adapters/pipeline/draft-sync.test.ts      # NEW  + publish.test.ts stays green unchanged
├── unit/app/sync-route.test.ts                    # NEW  wiring, like draft-route.test.ts
├── unit/app/proxy.test.ts                         # CHANGE add the two paths to the guarded list
├── unit/ui/publish-strings.test.ts                # CHANGE the four strings
├── contract/server-boundary.sync.test.ts          # NEW  both responses, strict schemas, denials, no writes
├── contract/server-boundary.profiles.test.ts      # CHANGE loadDraft `sync`; listProfiles reads no documents
├── component/builder/PublishButton.test.tsx       # CHANGE states, keyboard, announcements (also covers PublishAheadNote through the menu)
├── component/builder/draft-sync.test.tsx          # NEW  the hook through <Builder>: triggers, races, offline
├── component/builder/Topbar.test.tsx              # CHANGE phone and desktop with ahead
├── component/builder/ProfileList.test.tsx         # CHANGE marker, text alternative, failures
├── component/builder/Builder.test.tsx, PublishButton.test.tsx, OfflineNotice.test.tsx
│                                                  # CHANGE only where `fetchSpy` counts calls or defaults (research R3, with line list)
├── component/builder/pages.test.tsx, component/profile/pages.test.tsx  # CHANGE the loadDraft mocks answer `sync`
└── e2e/draft-ahead.spec.ts                        # NEW  one journey, phone and desktop, axe in both states

references/project/adr/019-draft-ahead-is-rebuilt-not-stored.md  # TASK (see research R8); also its line in adr/README.md
```

**Structure Decision**: follow the existing seams exactly. Rules in `src/core/profile/` beside
`readiness.ts` and `migrations.ts`; an adapter in `src/adapters/pipeline/` beside `publish.ts`
that does only reads; Route Handlers with their logic in `src/app/api/_lib/` beside `draft.ts`;
UI state in a hook beside `use-publishing.ts`. `use-publishing.ts` is 241 lines already, so the
check lifecycle gets its own hook (`use-draft-sync.ts`) that `usePublishing` owns and exposes,
rather than growing that file. No new top-level directory, no new port.

**Conditional / added by tasks** (not part of the core design; each exists only for the reason given):

```text
src/core/profile/rich-text.ts                       # CHANGE only if T018 finds the typed-then-deleted bio differs (T019)
src/adapters/pipeline/read-assets.ts                # CHANGE only if the speed check misses the 3 s marker target (T057)
tests/unit/adapters/pipeline/read-assets.test.ts    # NEW  only with the line above (T056); no test file for read-assets exists today
tests/fixtures/published-pre-feature.json           # NEW  hand-written pre-feature live copy for the FR-016 test (T021)
tests/fixtures/README.md                            # CHANGE one table row for that fixture (T021)
src/ui/builder/Topbar.tsx                           # CHANGE only if research R6 ladder step 3 is needed (T039); the maintainer then amends this plan and the contract
src/ui/builder/publish-strings.ts (+ its test)      # CHANGE the `Update` label only if ladder step 4 is approved (T040)
```

## Execution Strategy

### Execution model

Set by the maintainer on 2026-10-16.

- **Who.** Every implementer subagent and every reviewer subagent is Sonnet at medium effort. No
  other model and no other effort.
- **Task groups.** Work runs as task groups (G1, G2, ...), defined in `tasks.md` ("Task groups"):
  tasks that touch the same code or are similar and small. One implementer subagent and one
  reviewer subagent per group, not per task.
- **Cycle rule (proposed cap; the maintainer may change it).** The reviewer reviews the group once.
  The implementer fixes what the reviewer finds, in the same group. A second review happens only if
  the first found a Blocker. If a Blocker survives the second review, stop and tell the maintainer.
- **Not replaced by agent review.** The maintainer's checklist gate, every `[REVIEW]` task, the
  real-browser checkpoints, the security, accessibility and performance reviews, and the pre-merge
  gates stay with people and are never closed by an agent.
- **Test-first still holds inside a group.** RED tasks run and are seen to fail before the GREEN
  tasks of the same group.

### TDD Requirements

- [ ] `judgeSync` and the comparison helpers (`src/core/profile/sync-state.ts`): many edge cases,
      every false alarm is a bug, 95 % core bar. Strict red-green-refactor.
- [ ] `buildPublished` extraction: first make `tests/unit/adapters/pipeline/publish.test.ts` and
      `tests/contract/publishing.test.ts` the safety net (they must stay green and unedited),
      then add `published-assembly.test.ts`.
- [ ] `draft-sync.ts` adapter: states, unreadable live copy, store failure propagating, list
      concurrency bound, one bad cat not failing the list.
- [ ] Route Handlers: 401, 400, 404, `not_live`, 200 shapes, no writes.
- [ ] `use-draft-sync.ts`: out-of-order responses, abort, offline rule, trigger set, the publish race (slow check then publish; edit during publish). Logic-bearing
      hook, so test-first through `<Builder>`.
- [ ] Not strictly test-first (visual): the clay dot colour, chip layout and 360 px fit. They are
      covered by component assertions where jsdom can see them and by the end-to-end journey for
      layout (Principle II exemption).

### Parallel Execution Opportunities

- [ ] Stream A (core → adapter → routes → `loadDraft`) and stream B (`PublishMenu`, `PublishButton`,
      `ProfileCard`, strings) share no files. They meet at the wire types in `sync-state.ts`
      (`SyncState`, `SyncCheck`, the response schemas): write that file's types first, then split.
- [ ] `use-draft-sync.ts` and `use-list-sync.ts` can follow once `sync-client.ts` and the contract
      are fixed; they do not depend on stream A being finished (fetch is faked in component tests).
- [ ] The ADR and the README line are independent of everything.
- [ ] Scheduling is by task group (see Execution model above and `tasks.md`, "Task groups"): two groups run together only when their file lists are disjoint.

### Human Checkpoints

1. After the core: `judgeSync` tables reviewed, especially the "excluded fields" list and the
   unknown rule (research R1).
2. After the boundary: contract file reviewed before the UI consumes it.
3. After the topbar (US1, US2): look at it in a real browser at 360, 390 and 1440 px, both
   states (project memory: verify UI live). Decide the 360 px label question with the real
   measurement (research R6).
4. After the list (US3): run the speed check with 50 live cats and record the numbers.
5. Before merge: full `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`,
   `pnpm build && pnpm test:e2e`; `/speckit-analyze`, then `/speckit-converge`.

### Review Gates

- [ ] [REVIEW] `contracts/sync-check.md` and `contracts/topbar-menu-card.md`: before consumers.
- [ ] [REVIEW] Security: the two endpoints (session in the handler, id validation, response
      carries state words only, generic 500).
- [ ] [REVIEW] Accessibility: topbar button, menu note and announcement, list chip, 360 px.
- [ ] [REVIEW] The `publish.ts` refactor: behaviour identical, existing tests unedited.
- [ ] No data-model migration review needed: no stored shape changes.

## Complexity Tracking

> No constitution violations. Nothing to justify.

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| None | n/a | n/a |
