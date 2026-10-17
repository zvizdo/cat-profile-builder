# Tasks: Draft-Ahead-of-Published Indicator

**Input**: `specs/003-draft-ahead-indicator/` — `spec.md`, `plan.md`, `research.md` (R1 to R8),
`data-model.md`, `contracts/sync-check.md`, `contracts/topbar-menu-card.md`, `quickstart.md`.
**Branch**: `003-draft-ahead-indicator` · **Date**: 2026-10-16

**Tests**: required. The constitution is test-first (Principle II). Every `[TDD]` pair is two tasks:
a RED task (write the named tests, run them, see them fail for the stated reason) and a GREEN task
(the smallest code that turns them green, then refactor). Layout and colour are exempt from
test-first ordering and are covered by component and end-to-end tests.

> **GATE (not a task, no agent performs it).** No task from Phase 1 on may start until the
> maintainer has ticked every box in `specs/003-draft-ahead-indicator/checklists/requirements.md`.
> Agents never tick, untick or reword those boxes (CLAUDE.md; constitution, Pre-implementation
> Gate 1). Writing this file is allowed; writing code is not.

---

## How every task is executed (read first)

**Execution model (maintainer, 2026-10-16; also in `plan.md`, "Execution model").** Every
implementer and every reviewer is a subagent running Sonnet at medium effort, nothing else. Work
runs as **task groups** (G1 to G16, section "Task groups" below), not task by task: one implementer
pass and one reviewer pass per group.

1. **Implement the group.** One implementer subagent takes the whole group, in the listed task
   order. `[TDD]` pairs: run the RED task's tests and **see them fail for the reason the task names**
   before writing the GREEN code of the same group (a missing module is an acceptable first RED
   only where the task says so; after that the failure must be an assertion). Paste each failure.
2. **Gates.** Run the group's exit gate (named in its card) once at the end of the group, and run
   the test file after every RED step. Paste what you saw. "Green" means you saw it.
3. **Live check.** A task marked `[UI]` that names a browser check is done in a real browser:
   `STORE=fs MODEL=fake pnpm dev` (project memory: add `--webpack` if the dev server misbehaves),
   `http://localhost:3000/builder`, desktop (1440 px) and phone (390 px and 360 px). Report what you saw.
4. **Review the group once.** One reviewer subagent checks the whole group against the card's
   reviewer brief. The implementer fixes what it finds, in the same group. **A second review happens
   only if the first found a Blocker.** If a Blocker survives the second review, stop and tell the
   maintainer. (This cycle cap is proposed; the maintainer may change it.)
5. **Humans are not replaced.** Every `[REVIEW]` task, every real-browser checkpoint, the security,
   accessibility and performance reviews, the maintainer's checklist gate and the pre-merge gates
   stay with people. A `[REVIEW]` task ends its group or stands alone as a gate between groups;
   nothing after it starts until it is cleared.
6. **Commit.** One commit per group, `<type>(<scope>): <group id> <name>`, only when the user asks.
   No AI or Claude trailers (project memory). Nothing is pushed without asking.

### Markers

| Marker | Meaning |
|---|---|
| `[P]` | Can run in parallel with other `[P]` tasks in the same wave (different files) |
| `[TDD]` | RED then GREEN then REFACTOR; the named tests fail before the code exists |
| `[REVIEW]` | Human review gate; dependants wait |
| `[SUBAGENT]` | Self-contained brief: can go to a fresh subagent with the task text and the files it names |
| `[UI]` | Changes what a person sees: live check on desktop and phone sizes |
| `[US1]` `[US2]` `[US3]` | The user story it belongs to (spec.md) |

`[P]` and `[SUBAGENT]` stay on the tasks as hints. **Groups supersede them for scheduling**: a whole group goes to one subagent, and two groups run together only when the card says they are parallel-safe.

### Global constraints

- TypeScript strict. No `any`. No `as` on untrusted data: the wire answer is parsed with the Zod
  schemas (Principle IV).
- `src/core/profile/` imports no `react`, `next/*` or `server-only` module (ESLint already enforces).
- Nothing is written by detection (FR-014). Nothing new is stored: no schema change, no migration.
- Coverage: core at least 95 %, app at least 80 %, over unit + component + contract only. No new line
  in the exclusion list in `vitest.config.ts`.
- No new dependency. No `console.log` (use the injected logger). No new colour: `bg-clay`,
  `text-clay`, `bg-card`, `font-label` only.
- Every exported function, type and component has a doc comment saying what it is for.
- Next.js here differs from older versions (CLAUDE.md): read the guide named in T002 before writing a
  Route Handler.

---

## Phase 1: Setup

**Purpose**: a known-good baseline, the Next.js reading, and the two items that depend on nothing.

- [x] **T001** Baseline on the feature branch
  - **Files**: none
  - **Do**: `git branch --show-current`. If it is not `003-draft-ahead-indicator` (the session started on `main`), stop and ask the maintainer to create or approve the branch; do not create it silently, and make **no commit on `main`**. Run `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test`. Record the coverage numbers for core and the app as the starting point.
  - **Verify**: all green, output pasted. If anything is red before our changes, stop and tell the user.

- [x] **T002** Read the Next.js guides this feature depends on
  - **Files**: `node_modules/next/dist/docs/01-app/02-guides/server-actions.md` (lines about one-at-a-time dispatch, research R4), the `route.md` reference for Route Handlers (`force-dynamic`, `request.signal`).
  - **Do**: confirm the quoted claims in research R4 still hold in the installed version. If either claim is wrong, stop and tell the user: R4's choice of Route Handlers rests on them.
  - **Verify**: one sentence each, with the file and line.

- [x] **T003** `[P] [SUBAGENT]` Write ADR-019 and its README line
  - **Files**: `references/project/adr/019-draft-ahead-is-rebuilt-not-stored.md` (new), `references/project/adr/README.md` (add one row after the `018` row at line 27, same table format).
  - **Do**: follow research R8: the rule (rebuild what `publish` would write, compare with the stored live file, ignore `updatedAt`, `publishedAt`, `slug`); the three states and the unknown rule; why no stored fingerprint (FR-016); that the list uses the same rule lazily after paint; Route Handlers over Server Actions and the sequential-dispatch fact; rejected alternatives (stored stamp, per-cat check in `listProfiles`, polling). Match the layout of ADR-018.
  - **Verify**: `pnpm format:check` passes; the README row links to the new file; the ADR names no behaviour that research R1 to R4 do not state.

- [x] **T004** `[P]` T-R1a/b prerequisite: look for pre-F23 published files in the real store
  - **Files**: none (read only). Reports into `research.md` only if the maintainer asks.
  - **Do**: with the maintainer's go-ahead for read access, list the real store's `published.json` files and search for `"src": "https://` inside any `media` entry (research R1, T-R1b). Read only; write nothing; call no external API that writes.
  - **Verify**: report "none found" or the count. If none, `fileKey` stays anyway (T015). If some, T014 adds one fixture for them. If read access is not given, say "not verified" and carry on: T014 includes the legacy-URL case either way.

**Checkpoint**: baseline recorded.

---

## Phase 2: Foundational (blocks every story)

**Purpose**: the pure rule, the shared page assembly, the server check, the first answer on open.
Stream A of Phase 3 and everything after it wait for T027 to be cleared (stream B of Phase 3 may start after T006 and T020).

**Order**: core T005 to T020 → adapter T021 to T022 → boundary T023 to T026 → contract review T027.
T007 and T008 need nothing from T005/T006 and may run beside them. `judgeSync` (T012 to T019) builds
its "live" side with `buildPublished`, so it needs T009. After T009, T010 and T011 (the `publish`
refactor) touch different files from T012 to T019 and may run beside them.

### Core: wire types first (stream split point)

- [x] **T005** `[TDD] [SUBAGENT]` RED: wire schemas
  - **Files**: `tests/unit/core/profile/sync-state.test.ts` (new)
  - **RED**: cases `SyncStateSchema` accepts exactly `in_sync`, `ahead`, `unknown` and refuses `not_live`; `SyncCheckSchema` accepts those three plus `not_live` and refuses `"live"`; `SyncResponseSchema` is strict (an extra key fails, a missing `sync` fails); `SyncListResponseSchema` is strict, keys must be valid `ProfileIdSchema` ids (`"x"`, `"ABCDEFGH"` refused), values may not be `not_live`.
  - **Must fail because**: `src/core/profile/sync-state.ts` does not exist (import error is the accepted first RED). Run it, paste the failure.

- [x] **T006** `[TDD]` GREEN: wire types and schemas
  - **Files**: `src/core/profile/sync-state.ts` (new)
  - **Do**: export `SyncStateSchema`, `SyncState`, `SyncCheckSchema`, `SyncCheck`, `SyncResponseSchema`, `SyncListResponseSchema` exactly as in `data-model.md`. Types are `z.infer`, no hand-written twin. Do not write `judgeSync` yet.
  - **Verify**: T005 green. After this task stream A and stream B can split (plan, Parallel Execution).

### Core: the shared page assembly and the `publish` refactor

- [x] **T007** Safety net for the refactor: record the publish tests green, unedited
  - **Files**: none (read only): `tests/unit/adapters/pipeline/publish.test.ts`, `tests/contract/publishing.test.ts`, `tests/contract/server-boundary.publishing.test.ts`
  - **Do**: run those three files now and paste the result. Note `git diff --stat tests/` is empty for them.
  - **Rule for T010**: these three files must stay green and **unedited** through the refactor. If one must change, stop and ask.

- [x] **T008** `[TDD] [P] [SUBAGENT]` RED: `buildPublished`
  - **Files**: `tests/unit/core/profile/published-assembly.test.ts` (new)
  - **RED**: `buildPublished(doc, media, publishedAt)` returns `{ ...doc, publishedAt, slug: slugify(doc.name), media }` for the fixture builders in `tests/unit/core/profile/builders.ts`; the result passes `PublishedDocumentSchema`; it throws `ProfileInvalidError` for the same inputs `publish` refuses (a media key that a block does not need is fine, a block that names a media id missing from `media` is not, if the schema says so; copy the real refusals from `publish.test.ts`); it does not mutate `doc` or `media`.
  - **Must fail because**: `src/core/profile/published-assembly.ts` does not exist.

- [x] **T009** `[TDD]` GREEN: `buildPublished`
  - **Files**: `src/core/profile/published-assembly.ts` (new)
  - **Do**: signature from `data-model.md`; body is `parseOrThrow(PublishedDocumentSchema, { ...doc, publishedAt, slug: slugify(doc.name), media })`. Copy the exact error type `publish` raises today.
  - **Verify**: T008 green; core coverage for the file 100 %.

- [x] **T010** `publish.ts` calls `buildPublished` (behaviour unchanged)
  - **Files**: `src/adapters/pipeline/publish.ts` (the assembly line, 65, and nothing else)
  - **Do**: replace the inline `parseOrThrow(PublishedDocumentSchema, { ...doc, publishedAt, slug, media })` with a call to `buildPublished`. `slug` (line 62) stays: the log line and `publicUrl` still use it. Nothing else in the file moves.
  - **Verify**: the three files from T007 are green with no edit (`git diff -- tests/unit/adapters/pipeline/publish.test.ts tests/contract/publishing.test.ts tests/contract/server-boundary.publishing.test.ts` is empty). `git diff src/adapters/pipeline/publish.ts` shows only the assembly lines.

- [ ] **T011** `[REVIEW]` Refactor review
  - **Files**: the diff of T009 and T010
  - **Reviewer checks**: behaviour identical; existing tests unedited; `publish.ts` keeps its error mapping. (Plan, Review Gates.)

### Core: `judgeSync`

All tasks below edit `tests/unit/core/profile/sync-state.test.ts` and `src/core/profile/sync-state.ts`,
so they run in order, not in parallel. Build the "live" side of every case with `buildPublished`
exactly as `publish` does (research R7), using `tests/unit/core/profile/builders.ts` and
`tests/unit/core/media/builders.ts`.

- [x] **T012** `[TDD]` RED: content part and bookkeeping
  - **Needs**: T006 and T009 (the live side is built with `buildPublished`).
  - **Files**: `tests/unit/core/profile/sync-state.test.ts`
  - **RED cases**: later `updatedAt` only (save with no change, FR-020) → `in_sync`; different `publishedAt` only → `in_sync`; different `slug` only → `in_sync`; change then change back to exactly what is live (undo, FR-005) → `in_sync`; each of bio text, block order, add a block, remove a block, theme preset, theme warmth, theme contrast, name, age, sex, tagline, a caption → `ahead`; `judgeSync` does not mutate `draft`, `live` or `assets`.
  - **Must fail because**: `judgeSync` is not exported yet (`is not a function`). Run it, paste.

- [x] **T013** `[TDD]` GREEN: content comparison and equality
  - **Files**: `src/core/profile/sync-state.ts`
  - **Do**: add `judgeSync({ draft, assets, live, urls })`. Content step only: compare the draft without `updatedAt` against `live` without `updatedAt`, `publishedAt`, `slug`, `media`, using a private structural equality (key order ignored, array order kept, `undefined` equals a missing key). Content differs → `ahead`. Content equal → return `in_sync` for now (T015 completes it).
  - **Verify**: T012 green.

- [x] **T014** `[TDD]` RED: media part and the equality function's edge cases
  - **Files**: `tests/unit/core/profile/sync-state.test.ts`
  - **RED cases (equality, research R1)**: manifest entries with keys in another order → `in_sync`; an optional `poster` or `durationSeconds` that is `undefined` on one side and missing on the other → `in_sync`; an **extra manifest key on the live side** → `ahead`; an **extra key on the built side** → `ahead` (key sets compared, not only shared entries); arrays of different order in a block → `ahead`.
  - **RED cases (media)**: focal point changed, alt text changed, a video's trim (new `web` rev in `src` and new `durationSeconds`), a replaced or enhanced photo (the block now names another id), a poster that appears → each `ahead`; a photo record edited but used by no block → `in_sync` (FR-004); the same photo edited and then edited back to the live values → `in_sync`; legacy `https://…/profiles/…` `src` naming the same pid, mid, kind and rev → `in_sync`; the same legacy URL with another rev → `ahead`; if T004 found real pre-F23 manifests, one fixture shaped like them.
  - **Must fail because**: `judgeSync` returns `in_sync` for every content-equal case, so the `ahead` cases assert-fail.

- [x] **T015** `[TDD]` GREEN: media comparison
  - **Files**: `src/core/profile/sync-state.ts`
  - **Do**: when content is equal, `resolveManifest(draft, assets, urls)` (`src/core/media/manifest.ts:28`) then `buildPublished(draft, manifest, live.publishedAt)`; core may import `core/media` (ESLint on `src/core/**` restricts only framework packages, and `readiness.ts` already imports `../media/schema`); compare the manifest with `live.media` by key set and entry, reducing `src` and `poster` to file identity (`fileKey`: the path from `/profiles/` on). Build errors are T017's. Keep every function under 50 lines and complexity under 10.
  - **Verify**: T014 green.

- [x] **T016** `[TDD]` RED: unknown, refusal, readiness and denial cases
  - **Files**: `tests/unit/core/profile/sync-state.test.ts`
  - **RED cases**: content differs and media is unbuildable (photo processing, no description, needs-trim, missing record, a photo in a video slot) → `ahead` (FR-021); content equal and media unbuildable → `unknown` (FR-015); a cat whose content equals its live page but fails today's readiness rules (age and sex checks at `readiness.ts:137-146`, hero photo at `:53` and the asset checks at `:63-74`) → `in_sync` (research R1, "worth a test"); **denial**: an error that is not `RefusedError` or `ProfileInvalidError`, thrown from `urls.publicUrl`, propagates out of `judgeSync` (narrow catch).
  - **Must fail because**: unbuildable media throws out of `judgeSync` instead of returning `unknown`. **Which cases are RED and which are guards**: "content equal, media unbuildable → `unknown`" and the narrow-catch denial case are RED. "Content differs and media unbuildable → `ahead`" and the readiness-problem `in_sync` case already pass after T015 (content differs returns before media is touched; equal content with buildable media is `in_sync`): run them, record that they pass at once, and keep them as guards.

- [x] **T017** `[TDD]` GREEN: the unknown rule and the narrow catch
  - **Files**: `src/core/profile/sync-state.ts`
  - **Do**: catch only `RefusedError` and `ProfileInvalidError` around the manifest and assembly step and return `unknown`; let anything else propagate. Do not call `checkReadiness`.
  - **Verify**: T016 green; whole file green; core coverage for `sync-state.ts` at least 95 % lines and branches.

- [x] **T018** `[TDD]` RED: typed-then-deleted bio (T-R1d) and parse idempotence (T-R1c)
  - **Files**: `tests/unit/core/profile/sync-state.test.ts`
  - **Cases**: (T-R1d) take a live copy that holds some bio text; run `fromTiptap` (`src/core/profile/rich-text.ts:117`) over an editor tree where a letter was typed and deleted again (an emptied paragraph); put the result through the draft schema; `judgeSync` must say `in_sync`. Repeat for every rich-text field that is edited through `fromTiptap` (read `BioEditor.tsx` and the other block editors to list them). (T-R1c) for each fixture builder and `tests/fixtures/maximal-document.json`, two `parse` passes are equal.
  - **Note**: the idempotence cases are expected to pass at once (they check a claim read from the schema). Record that. The typed-then-deleted case may pass too; if it does, it is a guard and that is fine. If it fails, it fails because the two representations differ (an empty paragraph versus `[]`).

- [x] **T019** `[TDD]` GREEN-if-needed: normalise, never loosen the comparison
  - **Files**: `src/core/profile/rich-text.ts` (only if T018 failed)
  - **Do**: if T018 was red, fix the normalisation in `fromTiptap` so both paths give the same value. Do **not** weaken `judgeSync` to hide it. If T018 was green, mark this task "not needed" with the evidence.
  - **Verify**: T018 green; the existing `tests/unit/core/profile/rich-text.test.ts` and the block editor tests stay green.

- [ ] **T020** `[REVIEW]` **Checkpoint 1: the core tables**
  - **Files**: `tests/unit/core/profile/sync-state.test.ts`, `src/core/profile/sync-state.ts`, `src/core/profile/published-assembly.ts`
  - **Reviewer checks**: the excluded-fields list (`updatedAt`, `publishedAt`, `slug`); the unknown rule (research R1 step 3); every false-alarm case is present; core coverage at least 95 %. Stream B (T028 onward) may start in parallel with the adapter after this is cleared.

### Adapter: the check that reads the stores

- [x] **T021** `[TDD]` RED: `checkSync` and `judgeLive` (also proves US2's edit kinds and FR-016)
  - **Needs**: T010 (it runs the refactored `publish`), T017 (it calls the finished `judgeSync`) and T020 cleared.
  - **Files**: `tests/unit/adapters/pipeline/draft-sync.test.ts` (new; uses `pipelineDeps()` from `tests/unit/adapters/pipeline/helpers.ts`)
  - **RED cases**:
    - `not_live` for a draft cat and for an archived cat, never `ahead`.
    - **T-R1a**: for each fixture builder in `tests/unit/core/profile/builders.ts` and `tests/fixtures/maximal-document.json` (every block type), run the real `publish` then `checkSync` → `in_sync`.
    - **FR-016, pre-feature cat**: after T010 there is no "old publish path", so use a **hand-written literal** `published.json` of today's shape (no new field exists), committed as JSON at `tests/fixtures/published-pre-feature.json` beside the other hand-written fixtures (`maximal-document.json`, `maximal-asset-*.json`; add one row for it to the table in `tests/fixtures/README.md`, which lists hand-written files). Seed the store with it plus a matching draft and assert it is judged `in_sync`, and `ahead` after one edit, with no migration step.
    - **[US2] every edit kind through the real functions**: `setFocalPoint`, `setAltText`, `trimVideo` (`src/adapters/pipeline/edit-asset.ts`, `trim-video.ts`) on a used photo or clip → `ahead`; the same edit on an unused photo → `in_sync` (FR-004); edit then edit back → `in_sync`.
    - A live copy that fails its schema → `unknown` and one `warn` log naming failing paths only; a draft that fails its schema → `unknown`.
    - **Denial, store outage**: a store whose `readDraft` (then separately `readPublished`, `listMedia`, `readAsset`) throws → `checkSync` **rejects**; it is not turned into `unknown`.
    - **Denial, no writes**: spies on `writePublished`, `writeDraft`, `writeAsset`, `archive`, `restore`, `deletePublished` show zero calls after every case above.
    - `judgeLive(deps, draft, assets, live | null)` returns `not_live` when `live` is null and the same answer as `checkSync` otherwise.
  - **Must fail because**: `src/adapters/pipeline/draft-sync.ts` does not exist.

- [x] **T022** `[TDD]` GREEN: `draft-sync.ts` (single cat)
  - **Files**: `src/adapters/pipeline/draft-sync.ts` (new)
  - **Do**: `SyncDeps = Pick<Container, "profileStore" | "mediaStore" | "logger">`; `judgeLive` and `checkSync(deps, pid)` as in `data-model.md`. Reads in the same order as `publish.ts:54-69` (draft via `loadProfile`, assets via `readAssets`, live via `loadPublished`); no rules here, only core calls. Catch only the typed corrupt-document case and log it; everything else propagates. `checkAllSync` is T048.
  - **Verify**: T021 green.

### Boundary: single-cat route and the builder's first answer

- [x] **T023** `[TDD]` RED: single-cat route and contract
  - **Files**: `tests/unit/app/sync-route.test.ts` (new, modelled on `tests/unit/app/draft-route.test.ts`), `tests/contract/server-boundary.sync.test.ts` (new, helpers from `tests/contract/boundary.helpers.ts`), `tests/unit/app/proxy.test.ts` (add `/api/profiles/{id}/sync` and `/api/profiles/sync` to the guarded list)
  - **RED cases (contracts/sync-check.md, "Denials")**: signed out → 401 and **no store call**; bad id `"x"`, `"ABCDEFGH"`, a 9-character id → 400 and no store call; unknown id → 404; draft cat and archived cat → 200 `{ sync: "not_live" }`; live cat → 200 with each of `in_sync`, `ahead`, `unknown`, validated by `SyncResponseSchema` (an extra field fails); corrupt `published.json` → 200 `unknown`; **denial, store outage**: a store that throws → 500 with the shared error body, generic message `INTERNAL_MESSAGE`, no detail in the body, and zero writes; the response body carries no document text, name or media id; `writePublished`, `writeDraft`, `writeAsset`, `archive`, `restore`, `deletePublished` never called.
  - **Proxy test**: expected to pass already because the matcher `"/api/profiles/:path*"` (`src/proxy.ts:29`) covers both paths. Record that it is a guard, not a RED.
  - **Must fail because**: `src/app/api/_lib/sync.ts` and the route do not exist.

- [x] **T024** `[TDD]` GREEN: `getSync` and the single-cat route
  - **Files**: `src/app/api/_lib/sync.ts` (new, `getSync(deps, request, id)`), `src/app/api/profiles/[id]/sync/route.ts` (new, `GET`, `export const dynamic = "force-dynamic"` as `src/app/api/carousel/route.ts:5`)
  - **Do**: the handler deps are `SyncDeps & Pick<Container, "readSession">` (as `DraftDeps` at `src/app/api/_lib/draft.ts:16`; `SyncDeps` itself stays as in `data-model.md`). `requireSession(request, deps.readSession)` in the handler (ADR-011), validate `id` with `ProfileIdSchema` via `parseOrThrow` **before any store call**, call `checkSync`, answer through `src/app/api/_lib/respond.ts`. The route file only delegates. Async `params` as the other routes do. `getAllSync` is T050.
  - **Verify**: T023 green.

- [x] **T025** `[TDD]` RED: `loadDraft` returns `sync`
  - **Files**: `tests/contract/server-boundary.profiles.test.ts`, and in the same step the `loadDraft` mocks typed as `ActionResult<LoadedDraft>` in `tests/component/builder/pages.test.tsx` (lines ~16-20) and `tests/component/profile/pages.test.tsx` (~:23), which now answer `sync: "in_sync"` (research R3). Without this, `pnpm typecheck` breaks when T026 makes the field required.
  - **RED cases**: `loadDraftWith(container, id, { withSync: true })` returns `sync` `in_sync`, `ahead`, `unknown` (content equal, photo details unbuildable) and `not_live` for four seeded cats; without `{ withSync: true }` it returns `"unknown"` and the store's `readAsset` and `listMedia` call counts do not rise above today's (no judging work); a judgement failure of the typed kind → `unknown` and `loadDraft` still succeeds (FR-015); a corrupt live copy still fails `loadDraft` exactly as today.
  - **Must fail because**: `LoadedDraft` has no `sync` field (assertion on `undefined`).

- [x] **T026** `[TDD]` GREEN: `loadDraft` opt-in `sync`
  - **Files**: `src/app/actions/_lib/profiles.ts` (`LoadedDraft` gains `sync: SyncCheck`; `publication()` also returns the parsed live copy so it is read and parsed once; `loadDraftWith` takes `options?: { withSync?: boolean }` and calls `judgeLive` on data it already holds), `src/app/actions/profiles.ts` (`loadDraft(id, options?)` passes it through)
  - **Verify**: T025 green; `tests/contract/server-boundary.test.ts` and the other existing contract files stay green; **`pnpm typecheck` is clean** (the two `pages.test.tsx` mocks were updated in T025).

- [ ] **T027** `[REVIEW]` **Checkpoint 2: contract review before consumers**
  - **Files**: `specs/003-draft-ahead-indicator/contracts/sync-check.md`, `specs/003-draft-ahead-indicator/contracts/topbar-menu-card.md`, plus the T023 to T026 diff
  - **Reviewer checks**: both contract files still describe what the tests assert (the list endpoint is only half built; that is expected); status codes and bodies; the 401 and 400 tests prove no store call. The UI (Phase 3) consumes the wire types only after this is cleared.

**Checkpoint**: the rule, the check and the first answer exist and are tested. No UI has changed.

---

## Phase 3: User Story 1 — See on the topbar that edits are not live yet (P1) 🎯 MVP

**Goal**: change the bio of a live cat and the publish button says "Republish" with a clay dot, on a
phone and on a computer; republish and it returns; draft, never-published and archived cats show nothing.

**Independent test**: quickstart scenarios 1 to 5, 11 to 15, 21 to 23.

**Streams** (plan): stream B (T028 to T032) and stream A (T033 to T037) touch disjoint files. They
meet only at `publishing.ahead` and the wire types from T006. T030 comes first because T030 and T031
both edit `tests/component/builder/PublishButton.test.tsx`.

### Stream B: strings, menu, button (can start after T006 and T020)

- [x] **T028** `[TDD] [P] [US1]` RED: the four strings
  - **Files**: `tests/unit/ui/publish-strings.test.ts` (existing; add)
  - **RED**: `AHEAD_NOTE === "Your latest changes aren't live yet."`, `UP_TO_DATE === "Your page is up to date."`, `CHANGES_NOT_LIVE === "changes not live"`, `REPUBLISH === "Republish"`.
  - **Must fail because**: the four names are not exported.

- [x] **T029** `[TDD] [P] [US1]` GREEN: strings
  - **Files**: `src/ui/builder/publish-strings.ts`
  - **Verify**: T028 green; existing assertions in that test file unchanged.

- [x] **T030** `[US1]` Make the existing builder tests tell sync calls from draft saves (research R3)
  - **Files**: `tests/component/builder/PublishButton.test.tsx` (default `:39`; count `:218`; `mock.calls[0]` at `:219`, `:273`; swap `:228`), `tests/component/builder/Builder.test.tsx` (default `:33`; counts `:175`, `:197`; `mock.calls[0]` `:176`, `:198`; swaps `:203`, `:223`; the "no fetch on open" test at `:171` stays and stays true), `tests/component/builder/OfflineNotice.test.tsx` (default `:38`; counts `:86`, `:106`, `:137`, `:151`, `:171`, `:175`, `:184`, `:187`; swaps `:95-102`, `:147`, `:158`, `:167`, `:179`). `tests/component/builder/autosave.test.ts` is unaffected (it drives `sendDraft` directly). **Also checked by grep for fetch-spy call counts** (`toHaveBeenCalledTimes` and `mock.calls` on a fetch spy): `RestorePrompt.test.tsx`, `working-lock.test.tsx`, `phone/media-drawer.test.tsx`, `phone/PhoneBuilder.test.tsx`, `phone/catalyst-drawer*.test.tsx`, `phone/slot-picker.test.tsx` — none counts fetch calls (the reviewer's grep and mine agree), so they need no change; the implementer re-runs the grep and records the result.
  - **Do**: give each fetch spy a URL-aware default (a URL ending in `/sync` answers `{ sync: "in_sync" }`) and make the counting assertions count only the `PUT` calls to `/draft`. Do not weaken what any test asserts.
  - **Verify**: all three files green **before** any hook exists (they will not see sync calls yet) and the diff changes only the spies and the counts, not an expectation's meaning. This is a refactor of tests, so no RED.

- [x] **T031** `[TDD] [UI] [US1]` RED: topbar button and menu states
  - **Files**: `tests/component/builder/PublishButton.test.tsx`, `tests/component/builder/Topbar.test.tsx`
  - **RED cases (contracts/topbar-menu-card.md)**: in sync, existing assertions untouched ("Published" desktop, "Live" phone, `bg-blue`); ahead: the trigger's name is "Republish" at desktop and compact, dot class `bg-clay` and no `bg-blue`, dot is `aria-hidden`; `unknown`, draft and archived show no "Republish" and no clay dot; trigger has `aria-describedby` to a hidden element holding `AHEAD_NOTE` only when ahead; a polite live region (`aria-live="polite"`, **no** `role="status"`) is empty on first paint, speaks `AHEAD_NOTE` when the state turns ahead, `UP_TO_DATE` when it returns, and says nothing for a rerender with no change; the Topbar test keeps exactly one `role="status"` per turn; menu opens on click with nothing published (the publish action is not called); ahead menu: first line `AHEAD_NOTE`, items in order `Republish`, `View page`, `Unpublish`, `Archive`; in sync menu: `View page`, `Republish`, `Unpublish`, `Archive` as today; archived menu unchanged; `PublishMenu` with both `ahead` and the phone `note` shows the ahead note first and the save line below it; keyboard: Enter and Space open, focus lands on `Republish`, ArrowDown/ArrowUp/Home/End walk, Escape and Tab close and return focus to the trigger; while the helper is working `Republish` is refused with today's sentence; the menu's accessible name stays the in-sync word.
  - **Must fail because**: `PublishMenu` has no `ahead` prop, so the label stays "Published"/"Live" and the order is today's.

- [x] **T032** `[TDD] [UI] [US1]` GREEN: `PublishMenu` and `PublishButton`
  - **Files**: `src/ui/builder/PublishMenu.tsx` (new `ahead` prop beside `note`; label "Republish" in both widths; dot `bg-clay` instead of `bg-blue`; an `aria-describedby` id; a slot for the ahead note above the save-line note), `src/ui/builder/PublishAheadNote.tsx` (**new, a small sibling component**: the visible ahead note, the visually hidden description and the polite live region that fills only after a change; `PublishMenu.tsx` is 188 lines today, so these parts go here to stay under the 200-line ceiling; the plan's Project Structure lists the file, and the contract names behaviour, not components, so it needs no change), `src/ui/builder/PublishButton.tsx` (order items with `Republish` first when ahead; pass `ahead`)
  - **Verify**: T031 green. Components stay under 200 lines and functions under 50 (split rather than justify).
  - **Browser check**: deferred to T041 (needs the hook to show the state).

### Stream A: the hook and the builder wiring (after T027)

- [x] **T033** `[TDD] [US1]` RED: the hook through `<Builder>` — open, save, newest wins, failure, offline
  - **Files**: `tests/component/builder/draft-sync.test.tsx` (new; `fetch` faked with the URL-aware helper from T030)
  - **RED cases**: no fetch on open (the first value is `initialSync`; `not_live` shows as unknown); a saved draft (`state.save` turning `saved` with a new `savedAt`) triggers one `GET /api/profiles/{id}/sync` with `cache: "no-store"`; a stale save leaves it quiet; answer `ahead` → `publishing.ahead` true and the topbar shows "Republish"; answer `in_sync` after change-back → in-sync look (US1.4); **out of order**: first request slow, second fast → the second wins and the first is ignored; a newer trigger aborts the one in flight (`AbortSignal` is aborted); a non-200, a network error, a body that fails the schema, or an abort → `unknown` (today's look) and **no message shown** (FR-015); `navigator.onLine === false` keeps the last known value, and after reconnect plus the retry save it is brought up to date; a draft cat and an archived cat never fetch; a cat never published shows "Publish" and no clay dot (US1.5, US1.6); a restore success triggers a fetch; an unmounted component ignores a late answer; typing between saves changes nothing; **changes that do not touch the document** (opening and closing a block's editor, selecting a block, moving focus, an undo that does not change the saved document) make no fetch and leave the state as it was (spec edge case "Changes that do not change the live page").
  - **Must fail because**: no sync request is ever made and `publishing.ahead` does not exist.

- [x] **T034** `[TDD] [US1]` RED: the publish race and failed republish
  - **Files**: `tests/component/builder/draft-sync.test.tsx`
  - **RED cases (research R3, "Publish race")**: **slow check then publish**: a check answers `ahead` only after the publish succeeded → the old answer is ignored and the state stays `in_sync`; publish success with the document unchanged since `flush()` → `in_sync` with **no** fetch; **edit during publish**: the document changed after `flush()` resolved → the state is not forced to `in_sync`, a fresh check runs and shows `ahead`; **failed republish**: the publish action fails or is refused → the state stays `ahead` and today's error shows (spec edge case); unpublish and archive hide the signal (`ahead` is false because the cat is not live), and publishing again after unpublish is `in_sync`.
  - **Must fail because**: publish success does not touch any sync state yet.

- [x] **T035** `[TDD] [US1]` GREEN: client, hook, publishing, builder
  - **Files**: `src/ui/builder/sync-client.ts` (new: `fetchSync(id, signal)`, returns the parsed value or `null` for non-200, network error, abort or a body failing `SyncResponseSchema.safeParse`; `fetchListSync` comes in T052), `src/ui/builder/use-draft-sync.ts` (new: holds `sync`, one `AbortController` and a counter, newest wins, offline rule, publish rule), `src/ui/builder/use-publishing.ts` (owns the hook, exposes `ahead = publication.state === "live" && sync === "ahead"`; on publish success bump and abort, then set `in_sync` only if `session.state.doc` is still the one captured when `flush()` resolved, otherwise re-check; restore re-checks), `src/ui/builder/Builder.tsx` (new prop `initialSync` on `BuilderProps` (`Builder.tsx:~43`), handed to `usePublishing`, props only). **`initialSync` is OPTIONAL** (default `"unknown"`, no fetch on open), so the roughly twelve test files that render `<Builder>` (`Builder`, `OfflineNotice`, `PublishButton`, `RestorePrompt`, `working-lock`, `phone/catalyst-drawer*`, `phone/media-drawer`, `phone/PhoneBuilder`, `phone/slot-picker`) still typecheck unedited; only the real page (T037) passes it
  - **Do**: the library-assets trigger is **not** part of this task (T043). No timers, no debounce, no polling.
  - **Verify**: T033 and T034 green; T030's files still green; the hook lives in its own file because `use-publishing.ts` is already 241 lines (plan, Structure Decision): do not grow it past what the hook split needs.

- [x] **T036** `[TDD] [US1]` RED: the pages ask for and pass `sync`
  - **Files**: `tests/component/builder/pages.test.tsx` (the mocks already answer `sync` since T025; this task adds the call assertions)
  - **RED**: the builder `[id]` page calls `loadDraft(id, { withSync: true })` in its render call and passes the result to `<Builder initialSync=…>`; the preview page and both `generateMetadata` calls do **not** pass `withSync`.
  - **Must fail because**: the page calls `loadDraft(id)` without options and passes no `initialSync`.

- [x] **T037** `[TDD] [US1]` GREEN: builder page
  - **Files**: `src/app/(builder)/builder/[id]/page.tsx`
  - **Verify**: T036 green; `pnpm typecheck` clean.

- [x] **T038** `[US1]` End-to-end: the topbar journey
  - **Files**: `tests/e2e/draft-ahead.spec.ts` (new; helpers `newCat`, `upload`, `signIn`, `runAxe`, `publishedOnDisk` from `tests/e2e/_lib`)
  - **Do**: build and publish a cat; at 1440 px the button reads "Published" with a blue dot; change the bio → "Republish" with a clay dot within 2 s of the save (SC-001); undo → "Published"; change the bio again → "Republish"; republish, then **reorder two sections** with the builder's existing move control → "Republish" within 2 s (a second kind of change for SC-001), republish again; open the menu (nothing is published by the tap, first line is the note, `Republish` first), choose it → "Published" with no reload (SC-002); repeat at 390 px ("Live"): change the bio and assert "Republish" with a clay dot within 2 s of the save, then republish (SC-001 at phone width too), and time the block reorder at 390 px as well; a draft cat and an archived cat show no "Republish"; `runAxe` in both states (SC-007). The 360 px assertions are T039; the focal step is T044; the list step is T053.
  - **Verify**: `pnpm build && pnpm test:e2e -- draft-ahead` green; paste output. There is no RED run for this task: end-to-end tests are exempt from strict test-first (Principle II) and do not count toward coverage; the unit and component tests above carry the test-first proof.

- [x] **T039** `[UI] [US1]` The 360 px measurement and its ladder (FR-018, SC-006; research R6)
  - **Files**: `tests/e2e/draft-ahead.spec.ts` (add), then only if needed `src/ui/builder/PublishMenu.tsx` (step 2) and `src/ui/builder/Topbar.tsx` (step 3)
  - **Do**: write the layout assertions first: at 360, 375 and 390 px with the cat ahead, the bounding boxes of all six bar controls of the phone bar (`PhoneTopbar` in `src/ui/builder/Topbar.tsx`, header at line ~155: name, save dot, undo, redo, Preview, publish button) are fully inside the viewport, each tappable control is at least 44 px, and there is no horizontal page scroll. Run it. **Decision rule, stop at the first that fits**: (1) as designed; (2) compact trigger padding `px-16` to `px-12`; (3) additionally the phone bar's side padding `px-16` to `px-12` on the `<header>` of `PhoneTopbar` (line ~155, `gap-4 … px-16`; **not** the desktop header at line ~193, `px-16 md:px-20`); (4) the phone label becomes `Update` with the same clay dot, which still announces and describes "Your latest changes aren't live yet." Steps 1 to 3 need no approval. Step 4 is T040.
  - **Verify**: the test passes at all three widths at the step you stopped on; record which step and the measured name width at 360 px. Layout is exempt from test-first (plan), but the assertion exists before the padding change.
  - **Browser check**: a screenshot at 360 px with the cat ahead.

- [ ] **T040** `[REVIEW] [UI] [US1]` Conditional gate: the label "Update" needs the maintainer's yes
  - **Files**: `src/ui/builder/PublishMenu.tsx`, `src/ui/builder/publish-strings.ts`, `tests/component/builder/PublishButton.test.tsx`, `tests/unit/ui/publish-strings.test.ts`, and the contract `specs/003-draft-ahead-indicator/contracts/topbar-menu-card.md` (only with the maintainer's word)
  - **Applies only if** steps 1 to 3 of T039 all failed. If one fit, mark this task "not needed" and write which step fit.
  - **Do (after the maintainer says yes, not before)**: show the maintainer the 360 px measurement and ask once. If yes: change the phone label to `Update` (desktop stays `Republish`), keep the clay dot, keep the description and the live region text unchanged; update the compact-ahead assertion in T031's test and the contract row in `contracts/topbar-menu-card.md` only with the maintainer's word. If no, stop and report; do not ship a label that does not fit.
  - **Result (2026-10-16)**: not needed. T039 step 1 (as designed) fit at 360 px: Republish spans 233.4 to 344 px, 44 px tall, 16 px to spare. "Update" was not shipped.

- [x] **T041** `[UI] [US1]` Live check of US1
  - **Files**: none
  - **Do**: run quickstart scenarios 1 to 5, 11 to 15, 21 (helper edit with the fake model; the helper never publishes, FR-014), 22 and 23 in a real browser at 1440 px and 390 px. Include keyboard only (scenario 15) and one screen-reader pass if available. Paste what you saw and a screenshot of each state.

**Checkpoint (US1 alone)**: US1 works end to end and is demonstrable without US2 or US3.

---

## Phase 4: User Story 2 — Photo edits count too (P1) 🎯 MVP

**Goal**: moving a focal point, rewriting a description, or trimming a video that the page uses shows
"Republish" with no other edit; an unused photo does not.

**Independent test**: quickstart scenarios 6 to 10. Server side is already proven by T014 and T021.

- [x] **T042** `[TDD] [US2]` RED: photo-record changes re-check
  - **Files**: `tests/component/builder/draft-sync.test.tsx`
  - **RED cases**: a library `assets` array with a new identity (focal point, description, trim start, upload landing, enhance, as `setAssets` in `use-media-library.ts:104` does) triggers one fetch while live; no fetch for a draft or archived cat; a photo edit the server refuses or that fails to save does not change `assets`, so no fetch and the button does not change (US2.6); the answer `ahead` after a focal change shows "Republish" with no draft save in between (US2.1); change-back answers `in_sync` (US2.4); a photo not used on the page answers `in_sync` (US2.5; the fetch is faked, the rule itself is T014 and T021).
  - **Must fail because**: the hook does not watch the library's `assets`.

- [x] **T043** `[TDD] [US2]` GREEN: the library trigger
  - **Files**: `src/ui/builder/use-draft-sync.ts`, `src/ui/builder/use-publishing.ts`, `src/ui/builder/Builder.tsx` (pass the media library's `assets` into `usePublishing`; props only). `src/ui/builder/use-media-library.ts` is **not** changed (research R3).
  - **Verify**: T042 green; T033 and T034 still green; the media library tests (`MediaLibrary*.test.tsx`) unchanged and green.

- [x] **T044** `[US2]` End-to-end: the focal point step
  - **Files**: `tests/e2e/draft-ahead.spec.ts`
  - **Do**: in the T038 journey, after "Published", move the hero photo's focal point → "Republish" with a clay dot with no other edit; move it back to the same spot → "Published"; move it again and republish → "Published". Add one assertion for a photo in the library but on no section: the button stays "Published".
  - **Verify**: `pnpm build && pnpm test:e2e -- draft-ahead` green.

- [x] **T045** `[UI] [US2]` Live check of US2
  - **Files**: none
  - **Do**: quickstart scenarios 6, 7, 8, 9, 10 in a real browser at 1440 px and 390 px (focal point, description, video trim and untrim, unused photo, refused edit, and scenario 10: description cleared plus bio changed shows "Republish" and tapping explains the refusal in today's words; bio restored with the description still missing returns to today's look).
  - **Timed steps (SC-001, manual)**: at **390 px and 1440 px**, for each of **styling** (change the theme preset, then warmth, then contrast), **description** (rewrite a used photo's description) and **trim** (trim a used video, then untrim), time from the confirmed save to "Republish" (stopwatch or the browser performance timeline) and record a table (kind, width, seconds). Each must be 2 s or less. Bio, block reorder and focal point are timed by T038 and T044; these three kinds are timed here by hand because the plan has no end-to-end test for them. T046 reviews the table.

- [ ] **T046** `[REVIEW] [UI]` **Checkpoint 3: the topbar, MVP (US1 and US2)**
  - **Files**: none
  - **Reviewer does**: look at the live builder at **360, 390 and 1440 px**, in both states (in sync and ahead), with a real browser (project memory: verify UI live). Confirm the label decision from T039 or T040. Review the SC-001 timed table from T045 (every number 2 s or less, or the miss explained). Nothing in Phase 5 is needed for the MVP.

**Checkpoint**: **MVP = US1 + US2 (Phases 1 to 4).** They share the topbar signal and ship together. US3 is a separate increment.

---

## Phase 5: User Story 3 — Spot cats with changes not live in the list (P2)

**Goal**: each live cat whose draft is ahead shows a "changes not live" chip beside its LIVE badge,
after the list has painted, without slowing the list.

**Independent test**: quickstart scenarios 16 to 19 and the Speed check. This phase needs Phase 2
(`checkSync`, `getSync`) but not Phases 3 and 4; the server tasks T047 to T050 could start after T027.

### Server

- [x] **T047** `[TDD] [US3]` RED: `checkAllSync`
  - **Files**: `tests/unit/adapters/pipeline/draft-sync.test.ts`
  - **RED cases**: only cats whose state is `live` are judged and returned; never more than 6 in flight (store with a delay and an in-flight counter); one cat with a corrupt document → `unknown` for that cat while the others are answered; **denial**: a store that throws for any cat → the whole call rejects and no further cat is started; an aborted `AbortSignal` stops new cats from starting; nothing is written (the same spies as T021); the result has no key for a draft or archived cat.
  - **Must fail because**: `checkAllSync` is not exported.

- [x] **T048** `[TDD] [US3]` GREEN: `checkAllSync`
  - **Files**: `src/adapters/pipeline/draft-sync.ts`
  - **Do**: `checkAllSync(deps, signal?)` per `data-model.md`: one `profileStore.list()`, keep `live`, run `checkSync` with a pool of 6, stop starting cats on abort or on the first rejection. A `not_live` answer from `checkSync` (a race with unpublish) is left out of the result.
  - **Verify**: T047 green.

- [x] **T049** `[TDD] [US3]` RED: list route, list contract, and the speed guard
  - **Files**: `tests/unit/app/sync-route.test.ts`, `tests/contract/server-boundary.sync.test.ts`, `tests/contract/server-boundary.profiles.test.ts`
  - **RED cases**: signed out → 401 and no store call; a mixed set (live in sync, live ahead, live unknown, a draft with edits, an archived cat with edits) → 200 `states` marking exactly the ahead cats (SC-004: no missing and no extra), validated by `SyncListResponseSchema`, no key for the draft or archived cat; **denial, outage**: a store that throws for any cat → 500 shared body and no partial `states`; `list()` itself failing → 500; `request.signal` reaches `checkAllSync`; never writes; the body holds no names or text. **SC-005 guard** (expected to pass at once, it protects the future): wrap the store with a counter, run `listProfilesWith`, and assert `readDraft`, `readPublished`, `listMedia` and `readAsset` are called 0 times.
  - **Must fail because**: `getAllSync` and `src/app/api/profiles/sync/route.ts` do not exist (the guard case is the one that passes).

- [x] **T050** `[TDD] [US3]` GREEN: `getAllSync` and the list route
  - **Files**: `src/app/api/_lib/sync.ts` (add `getAllSync(deps, request)`), `src/app/api/profiles/sync/route.ts` (new, `GET`, `dynamic = "force-dynamic"`, passes `request.signal`)
  - **Verify**: T049 green. `src/app/actions/_lib/profiles.ts`'s `listProfilesWith` is not changed.

### List UI

- [x] **T051** `[TDD] [UI] [US3]` RED: chip and list hook
  - **Files**: `tests/component/builder/ProfileList.test.tsx`
  - **RED cases**: the list renders from its props **before** the sync fetch resolves; exactly one `GET /api/profiles/sync` after mount when at least one cat is live, none when no cat is live; the chip with the text "changes not live" shows only for live cats answered `ahead`; no chip for `in_sync`, `unknown`, a draft, an archived cat, a cat missing from the answer, or a failed fetch (and no message is shown); the card link has `aria-describedby` pointing at the chip so the text alternative is read after the cat's name (FR-019); the chip sits beside the `LIVE` badge in the same wrapping row; the card's focus outline is unchanged; the chip is a text element (no `role="img"`).
  - **Must fail because**: the list makes no sync request and the card has no chip.

- [x] **T052** `[TDD] [UI] [US3]` GREEN: list hook, card chip
  - **Files**: `src/ui/builder/sync-client.ts` (add `fetchListSync(signal)`), `src/ui/builder/use-list-sync.ts` (new: one fetch after mount, aborts on unmount, `Record<ProfileId, SyncState>`), `src/ui/builder/ProfileList.tsx` (call the hook, pass `changesNotLive` per card), `src/ui/builder/ProfileCard.tsx` (chip beside the `Badge`: `bg-card`, `text-clay`, 1 px clay border drawn inside the box so it adds no height, same radius as the `Badge`, `font-label` 11 px via `MonoLabel` `reading`, `flex flex-wrap gap-4`, `aria-describedby` on the link)
  - **Verify**: T051 green; existing list and card tests unchanged and green.

- [x] **T053** `[UI] [US3]` End-to-end: the list step
  - **Files**: `tests/e2e/draft-ahead.spec.ts`
  - **Do**: with three live cats, change one; open the list; the chip appears on that card only and the other two have none (SC-004); the chip's bounding-box height equals the `LIVE` badge's; `runAxe` on the list with a chip (SC-007); republish that cat, return to the list: **the chip is gone** (FR-013, list part); a draft cat and an archived cat with edits have no chip.
  - **Verify**: `pnpm build && pnpm test:e2e -- draft-ahead` green. No RED run (end-to-end is exempt from strict test-first and not counted for coverage, as in T038).

- [x] **T054** `[UI] [US3]` Live check of US3
  - **Files**: none
  - **Do**: quickstart scenarios 16 to 19 at 1440 px and 390 px (and 360 px for the narrow wrap). Tab to a card with a chip and confirm the name is followed by "changes not live" (scenario 19).

### Speed (SC-005)

- [x] **T055** `[US3]` The speed check, both sets
  - **Files**: none (measurement; scratch `DATA_DIR`)
  - **Do**: follow quickstart "Speed check" exactly. Seed with `pnpm seed --published 50` (`scripts/seed.ts`, the `seed` script exists) into a scratch `DATA_DIR`; production build; then the **seeded set** and the **heavy set** (5 of the 50 cats given 12 photos each, `FIELD_LIMITS.galleryPhotos`). The heavy set is a **manual step** through the builder's upload: `scripts/seed.ts` gives each cat at most 3 photos (`photosFor(i, 1 + (i % 3))`) and has no option for more. For each set, 10 runs before the change and 10 after of `/builder` with `curl -s -o /dev/null -H "cookie: …" -w '%{time_starttransfer} %{time_total}\n'`; report the median and the worst. Also record the **single-check latency** (plan budget: p95 at most 1 s on the production store): 10 timed requests to `GET /api/profiles/{id}/sync` for one live cat with the same cookie, median and worst (with 10 samples the worst stands in for the p95; say so). Also record the time from navigation to the first chip in a Playwright run on the same set (planning target 3 s), and once on the dev deployment to see the real store (needs the maintainer's yes before touching a deployment).
  - **Pass**: after minus before is at most 1 s (expected about 0). **Before** numbers need the change off: use `git stash` only with the maintainer's yes, or measure `main` in a second checkout.
  - **Verify**: a table of the four medians and worst cases pasted. If the marker arrival is over 3 s on the real store, do T056 and T057; otherwise mark both "not needed".

- [ ] **T056** `[TDD] [US3]` Conditional RED: `readAssets` reads in parallel (T-perf)
  - **Files**: `tests/unit/adapters/pipeline/read-assets.test.ts` (new: there is no test file for `read-assets.ts` today, see Notes)
  - **RED cases**: results keep `mid` order; one invalid record is logged and skipped; a store failure propagates; with a delayed store, total time is close to one delay rather than *n* delays.
  - **Must fail because**: the loop awaits one record at a time (timing case only; the first three pass and are the safety net).

- [ ] **T057** `[TDD] [US3]` Conditional GREEN: parallel reads
  - **Files**: `src/adapters/pipeline/read-assets.ts`
  - **Do**: `Promise.all` over the records, same order, same skip-and-log rule, store failures still propagate. Re-measure as in T055 and paste the new marker arrival time. If still over 3 s, stop and raise it with the maintainer with the numbers (first paint and SC-005 are not at risk either way).
  - **Verify**: T056 green; publish tests and every other test that reads assets stay green.
  - **Result for T056 and T057 (2026-10-16)**: not needed on local evidence only. T055 marker arrival on the local store: median 0.25 s, worst 0.27 s (target 3 s). The dev-deployment (real store) run was not done; it needs the maintainer's yes, and these two tasks come back if that run is over 3 s.

- [ ] **T058** `[REVIEW]` **Checkpoint 4: list speed numbers**
  - **Files**: the T055 table
  - **Reviewer checks**: SC-005 pass for both sets; the marker arrival number is recorded.

**Checkpoint**: all three stories work independently and together.

---

## Phase 6: Polish and cross-cutting

- [ ] **T059** `[REVIEW]` Accessibility review
  - **Scope (plan, Review Gates)**: topbar button, menu note and announcement (live region speaks once per change, nothing on first paint, no `role="status"` clash), list chip text alternative, 360 px fit, contrast (clay on white 5.37:1, on paper 4.89:1; no clay text on `paper-deep`), visible keyboard focus, `runAxe` output from T038 and T053. FR-008, FR-019, SC-007.

- [ ] **T060** `[REVIEW]` Security review
  - **Scope**: both endpoints re-check the session in the handler and not only in the proxy; the id is validated before any path or store call; responses carry state words only (no draft text, name or media id); the 500 body is generic and the detail only reaches the logger; nothing is written; no new input reaches a path. (`/security-review` may be used as a first pass; a human signs it off.)

- [ ] **T061** `[REVIEW]` Performance review
  - **Scope**: T055 and T058 numbers; the contract guard from T049; the concurrency cap of 6; no new work on the preview page or `generateMetadata` (T025, T036); SC-005.

- [ ] **T062** Run the whole quickstart once more, end to end
  - **Files**: none
  - **Do**: scenarios 1 to 23 of `quickstart.md` on the final build, 1440 px and 390 px, scenario 20 at 360 px. Include scenario 13 (offline) and scenario 14 (damage `published.json` under `DATA_DIR`, then put it back). Report any scenario that was skipped and why.
  - **Result (2026-10-16)**: every scenario run passed. Left unticked because of gaps: at 390 px only scenarios 1 to 5, 16 and 20 (360 px) were run; scenario 9 was skipped (the UI cannot send an empty description); the trim half of 7 was not run; no real screen reader for 15 and 19.

- [ ] **T063** Pre-merge gates and coverage
  - **Files**: none
  - **Do**: `pnpm typecheck`, `pnpm lint` (includes `pnpm check:spacing`), `pnpm format:check`, `pnpm test` (core at least 95 %, app at least 80 %, lines and branches), `pnpm build && pnpm test:e2e`. Confirm `git diff vitest.config.ts` shows no new exclusion. If `src/ui/builder/sync-client.ts` leaves a coverage gap, add its tests to the component tests that already exercise it; a separate unit file is a new file the plan does not list, so ask first.
  - **Verify**: every output pasted. Any red gate is fixed or reported, never waived.

- [x] **T064** Hygiene
  - **Files**: `git status`, `specs/003-draft-ahead-indicator/checklists/requirements.md`
  - **Do**: confirm no file outside the plan's Project Structure changed except where this document names it (`Topbar.tsx` for T039 step 3; `rich-text.ts` for T019; `tests/fixtures/published-pre-feature.json` and its README row for T021; the two `pages.test.tsx` mocks for T025; `read-assets.ts` and its new test for T056 and T057); confirm the checklist file is byte-identical to what the maintainer left; confirm `CLAUDE.md` is untouched.

- [ ] **T065** `/speckit-analyze`
  - **Do**: run it; fix every CRITICAL finding in the spec, plan or tasks (never reinterpret it away).

- [ ] **T066** `/speckit-converge`
  - **Do**: run it; the feature is done when it says nothing is left unbuilt, not when every box here is ticked. Any task it appends is done before reporting complete.

---

## Task groups

Each group goes to **one Sonnet-medium implementer, then one Sonnet-medium reviewer** (see "How every
task is executed"). Every one of T001 to T066 is in exactly one group or is a stand-alone gate.
A group's tasks keep their listed order; RED tasks run and are seen to fail before the GREEN
tasks of the same group. "Gate" lines are human tasks that no agent closes.

**Exit gates used below.** GA = `pnpm typecheck && pnpm lint && pnpm format:check && pnpm test`.
GB = GA plus `pnpm build && pnpm test:e2e` (full command: `pnpm typecheck && pnpm lint && pnpm format:check && pnpm test && pnpm build && pnpm test:e2e`).

### G1. Setup, reading and docs (T001, T002, T003, T004)
- **Files**: `references/project/adr/019-draft-ahead-is-rebuilt-not-stored.md` (new), `references/project/adr/README.md`; no source.
- **Needs**: the maintainer's checklist gate. **Parallel-safe with**: none needed (small); T003 and T004 are independent of everything.
- **Implementer**: record the baseline gates, confirm the Next.js claims in research R4, write ADR-019 from research R8 in the layout of ADR-018, report the real-store scan (or "not verified"). If on `main`, stop and ask for the branch; no commit on `main`.
- **Reviewer**: ADR states only what research R1 to R4 state; README row links; baseline output is pasted and green; T004 reports honestly.
- **Exit gate**: `pnpm format:check` plus the baseline from T001 (GA).

### G2. Wire types and the page assembly (T005, T006, T008, T009)
- **Files**: `src/core/profile/sync-state.ts` (types and schemas only), `tests/unit/core/profile/sync-state.test.ts`, `src/core/profile/published-assembly.ts`, `tests/unit/core/profile/published-assembly.test.ts`.
- **Needs**: G1. **Parallel-safe with**: G8 (disjoint).
- **Implementer**: read `data-model.md`, `contracts/sync-check.md`, research R1. Order: T005 RED (see it fail: missing module), T006 GREEN, T008 RED, T009 GREEN. No `judgeSync` yet.
- **Reviewer**: schemas match `data-model.md` exactly (strict objects, `not_live` only in `SyncCheck`); types are `z.infer`; `buildPublished` equals what `publish` writes and throws the same errors; core imports no framework (Principle I, IV).
- **Exit gate**: GA.

### G3. The `publish` refactor with its safety net (T007, T010, T011)
- **Files**: `src/adapters/pipeline/publish.ts` only. The three publish test files are read-only.
- **Needs**: G2. **Parallel-safe with**: G4 (disjoint files).
- **Implementer**: T007 first (run the three publish test files, record green), then T010 (replace only the assembly line 65 with `buildPublished`). The three test files must stay unedited.
- **Reviewer**: `git diff` shows only the assembly line in `publish.ts` and nothing in the three test files; behaviour identical. T011 is the human review of this diff and ends the group.
- **Exit gate**: GA. **Ends at**: T011 `[REVIEW]`.

### G4. `judgeSync`, content and media parts (T012, T013, T014, T015)
- **Files**: `src/core/profile/sync-state.ts`, `tests/unit/core/profile/sync-state.test.ts` (same two files as G2, so not parallel with G2).
- **Needs**: G2 (T006 and T009). **Parallel-safe with**: G3.
- **Implementer**: read research R1 (the equality, the file-identity rule) and `data-model.md` "What is compared". Order: T012 RED (see assertion failures), T013 GREEN, T014 RED, T015 GREEN. Build every "live" side with `buildPublished`. Keep functions under 50 lines, complexity under 10.
- **Reviewer**: every false-alarm case from research R7 is present and was seen red; excluded fields are exactly `updatedAt`, `publishedAt`, `slug`; equality handles `undefined` versus missing and compares manifest key sets; FR-001 to FR-005, FR-016, FR-020.
- **Exit gate**: GA. **Risk**: hard; the heart of the feature (see "Group risk notes").

### G5. `judgeSync`, unknown rule, denials, rich text, core review (T016, T017, T018, T019, T020)
- **Files**: `src/core/profile/sync-state.ts`, `tests/unit/core/profile/sync-state.test.ts`, `src/core/profile/rich-text.ts` (only if T018 is red).
- **Needs**: G4. **Parallel-safe with**: G3, G8.
- **Implementer**: order T016 RED (which cases are RED and which are guards is stated in the task), T017 GREEN (narrow catch of `RefusedError` and `ProfileInvalidError` only), T018 (idempotence and typed-then-deleted bio: record which pass at once), T019 only if needed (fix the normalisation, never loosen `judgeSync`).
- **Reviewer**: FR-015 and FR-021 behaviour; the narrow catch really lets other errors out; `judgeSync` does not mutate inputs; core coverage for the two core files at least 95 %.
- **Exit gate**: GA (look at the coverage line for core). **Ends at**: T020 `[REVIEW]` (Checkpoint 1).

### G6. Adapter: `checkSync` and `judgeLive` (T021, T022)
- **Files**: `tests/unit/adapters/pipeline/draft-sync.test.ts` (new), `src/adapters/pipeline/draft-sync.ts` (new), `tests/fixtures/published-pre-feature.json` (new), `tests/fixtures/README.md` (one row).
- **Needs**: G3 (T010) and G5 (T017, T020 cleared). **Parallel-safe with**: G8.
- **Implementer**: read `data-model.md` "Signatures", research R5 and R7 "Unit, adapter". T021 RED first (missing module is the accepted first RED; then watch each case fail on assertions as the code grows), T022 GREEN. Adapter only orders reads and calls core.
- **Reviewer**: T-R1a over every fixture; pre-feature cat; edit kinds through the real `setFocalPoint`, `setAltText`, `trimVideo`; store outage rejects; no writes (spies); FR-003, FR-004, FR-014, FR-016.
- **Exit gate**: GA.

### G7. Boundary: single-cat route, proxy test, `loadDraft` (T023, T024, T025, T026)
- **Files**: `src/app/api/_lib/sync.ts`, `src/app/api/profiles/[id]/sync/route.ts`, `tests/unit/app/sync-route.test.ts`, `tests/contract/server-boundary.sync.test.ts`, `tests/unit/app/proxy.test.ts`, `src/app/actions/_lib/profiles.ts`, `src/app/actions/profiles.ts`, `tests/contract/server-boundary.profiles.test.ts`, `tests/component/builder/pages.test.tsx`, `tests/component/profile/pages.test.tsx`.
- **Needs**: G6, and T002's Next.js reading. **Parallel-safe with**: G8.
- **Implementer**: read `contracts/sync-check.md` and `node_modules/next/dist/docs` route guide. Order: T023 RED, T024 GREEN (session re-check in the handler, id validated before any store call, `force-dynamic`), T025 RED (including the two `pages.test.tsx` mocks so typecheck holds), T026 GREEN (opt-in `withSync`).
- **Reviewer**: every denial in the contract is a test (401 and 400 with no store call, 404, `not_live`, 500 generic body, no writes, no document text in the body); `pnpm typecheck` clean; ADR-011 and Principle VI.
- **Exit gate**: GA. **Followed by**: Gate T027 (contract review, human).

**Gate T027** `[REVIEW]` stands alone between G7 and G10: nothing in Phase 3 stream A and nothing in G13 starts until it is cleared.

### G8. Strings and the existing-tests sweep (T028, T029, T030)
- **Files**: `tests/unit/ui/publish-strings.test.ts`, `src/ui/builder/publish-strings.ts`, `tests/component/builder/PublishButton.test.tsx`, `tests/component/builder/Builder.test.tsx`, `tests/component/builder/OfflineNotice.test.tsx`.
- **Needs**: G2 and T020 cleared (G5). **Parallel-safe with**: G3, G4, G5, G6, G7 (disjoint files).
- **Implementer**: T028 RED, T029 GREEN (four strings). T030 is a test refactor with no RED: URL-aware fetch spies, count only `PUT /draft`, line lists in the task. Re-run the grep for call counts in the other builder tests and record the result.
- **Reviewer**: no assertion was weakened or removed in T030 (compare `git diff` expectations); strings are exactly the four in the contract.
- **Exit gate**: GA.

### G9. Menu, button and the new sibling component (T031, T032)
- **Files**: `tests/component/builder/PublishButton.test.tsx`, `tests/component/builder/Topbar.test.tsx`, `src/ui/builder/PublishMenu.tsx`, `src/ui/builder/PublishAheadNote.tsx` (new), `src/ui/builder/PublishButton.tsx`.
- **Needs**: G8. **Parallel-safe with**: G10 (disjoint files).
- **Implementer**: read `contracts/topbar-menu-card.md` in full. T031 RED (missing `ahead` prop), T032 GREEN with the split into `PublishAheadNote.tsx` so `PublishMenu.tsx` stays under 200 lines. The browser check waits for G11.
- **Reviewer**: every row of the contract table has an assertion; live region has no `role="status"`, empty on first paint; keyboard path; in-sync assertions untouched (FR-007, FR-008, FR-009, FR-017); no new colour; files under 200 lines.
- **Exit gate**: GA.

### G10. The hook and the builder wiring (T033, T034, T035)
- **Files**: `tests/component/builder/draft-sync.test.tsx` (new), `src/ui/builder/sync-client.ts` (new), `src/ui/builder/use-draft-sync.ts` (new), `src/ui/builder/use-publishing.ts`, `src/ui/builder/Builder.tsx`.
- **Needs**: G8 and Gate T027. **Parallel-safe with**: G9, G13.
- **Implementer**: read research R3 in full (triggers, newest-wins, publish race, failure rule) and `data-model.md` "State transitions". T033 RED, T034 RED (see both fail because nothing fetches), then T035 GREEN. `initialSync` is optional. No timers, no polling.
- **Reviewer**: out-of-order, abort, offline, publish race, edit-during-publish and failed-republish cases each seen red then green; no false "Republish" path; existing builder tests still green unedited; FR-012, FR-013, FR-015.
- **Exit gate**: GA. **Risk**: the hardest UI group (see "Group risk notes").

### G11. Page wiring, the topbar journey and the 360 px ladder (T036, T037, T038, T039)
- **Files**: `tests/component/builder/pages.test.tsx`, `src/app/(builder)/builder/[id]/page.tsx`, `tests/e2e/draft-ahead.spec.ts` (new), then only if the ladder needs it `src/ui/builder/PublishMenu.tsx` and `src/ui/builder/Topbar.tsx` (`PhoneTopbar` header).
- **Needs**: G9, G10, G7. **Parallel-safe with**: G13.
- **Implementer**: T036 RED, T037 GREEN. T038 writes the e2e topbar journey (no RED, e2e exemption), T039 writes the 360, 375 and 390 px layout assertions first and then climbs the ladder one step at a time, stopping at the first that fits.
- **Reviewer**: only the builder page asks for `withSync`; e2e covers bio, reorder, undo, republish, draft and archived at both widths, axe in both states; ladder stopped at the first fitting step and the step is recorded.
- **Exit gate**: GB. **Followed by**: Gate T040 (only if ladder steps 1 to 3 failed: the `Update` label needs the maintainer's yes).

### G12. Photo-edit trigger and the live checks (T041, T042, T043, T044, T045)
- **Files**: `tests/component/builder/draft-sync.test.tsx`, `src/ui/builder/use-draft-sync.ts`, `src/ui/builder/use-publishing.ts`, `src/ui/builder/Builder.tsx`, `tests/e2e/draft-ahead.spec.ts`. T041 and T045 change no file.
- **Needs**: G11 and Gate T040 if it applies. **Parallel-safe with**: G13.
- **Implementer**: T041 first (US1 live check at 1440 and 390 px, scenarios in the task), then T042 RED, T043 GREEN (library `assets` identity trigger, `use-media-library.ts` untouched), T044 (focal step in e2e, no RED), T045 (US2 live check with the timed table for styling, description and trim).
- **Reviewer**: the timed table is present with every number at or under 2 s, or the miss is reported; refused photo edits do not change the button; unused photo stays in sync; screenshots attached.
- **Exit gate**: GB. **Followed by**: Gate T046 (MVP checkpoint, human, real browser at 360, 390, 1440 px).

### G13. All-cats check and list routes (T047, T048, T049, T050)
- **Files**: `tests/unit/adapters/pipeline/draft-sync.test.ts`, `src/adapters/pipeline/draft-sync.ts`, `tests/unit/app/sync-route.test.ts`, `tests/contract/server-boundary.sync.test.ts`, `tests/contract/server-boundary.profiles.test.ts`, `src/app/api/_lib/sync.ts`, `src/app/api/profiles/sync/route.ts` (new).
- **Needs**: Gate T027 cleared (so G6 and G7 are done). **Parallel-safe with**: G8 to G12 (disjoint files).
- **Implementer**: read research R2 and `contracts/sync-check.md` section 2. T047 RED, T048 GREEN (pool of 6, abort), T049 RED (the SC-005 zero-read guard passes at once; say so), T050 GREEN. `listProfilesWith` is not changed.
- **Reviewer**: concurrency cap proven with a delayed store; outage gives 500 and no partial answer; only live cats keyed; mixed set marks exactly the ahead cats (SC-004); no writes; FR-010 server side, FR-011, FR-014.
- **Exit gate**: GA.

### G14. List UI (T051, T052, T053, T054)
- **Files**: `tests/component/builder/ProfileList.test.tsx`, `src/ui/builder/sync-client.ts` (add `fetchListSync`), `src/ui/builder/use-list-sync.ts` (new), `src/ui/builder/ProfileList.tsx`, `src/ui/builder/ProfileCard.tsx`, `tests/e2e/draft-ahead.spec.ts`.
- **Needs**: G13, G10 (`sync-client.ts`) and G12 (same e2e file). **Parallel-safe with**: none.
- **Implementer**: read `contracts/topbar-menu-card.md` "List card". T051 RED, T052 GREEN, T053 e2e (no RED, same-height and chip-gone-after-republish assertions), T054 live check at 1440, 390 and 360 px.
- **Reviewer**: the list renders before the fetch resolves; one fetch only; chip text, `aria-describedby` and failure cases (FR-010, FR-011, FR-019, SC-004); chip height equals the badge; screenshots.
- **Exit gate**: GB.

### G15. Speed check and the conditional parallel read (T055, T056, T057)
- **Files**: none for T055; `tests/unit/adapters/pipeline/read-assets.test.ts` (new) and `src/adapters/pipeline/read-assets.ts` only if T055 says the marker arrival is over 3 s.
- **Needs**: G14. **Parallel-safe with**: none.
- **Implementer**: follow quickstart "Speed check" exactly, both sets, plus the single-check latency (10 requests). The heavy set is a manual upload step. If T056 and T057 are not needed, say so with the numbers. Any deployment access needs the maintainer's yes.
- **Reviewer**: tables are complete (before and after, median and worst, both sets, latency, marker arrival); if T057 ran, the order, skip-and-log and propagate rules are pinned by tests that passed before the change.
- **Exit gate**: GA (and GB if `read-assets.ts` changed). **Followed by**: Gate T058 (list speed numbers, human).

### G16. Final verification (T062, T063, T064)
- **Files**: none changed (T064 checks the tree).
- **Needs**: G15, Gate T058, and the three review gates T059, T060, T061 cleared. **Parallel-safe with**: none.
- **Implementer**: T062 the whole quickstart (scenarios 1 to 23, 360 px for 20), T063 the full gates with coverage and no new exclusion, T064 the hygiene checks. Report skipped scenarios.
- **Reviewer**: output pasted for every gate; coverage numbers meet 95 % core and 80 % app; checklist file and `CLAUDE.md` untouched; the file list matches the plan plus the "Conditional / added by tasks" block.
- **Exit gate**: `pnpm typecheck && pnpm lint && pnpm format:check && pnpm test && pnpm build && pnpm test:e2e`.
- **Then**: Gate T065 (`/speckit-analyze`, fix CRITICAL findings in the documents) and Gate T066 (`/speckit-converge`).

### Stand-alone gates (no agent closes these)

| Gate | Task | Sits between |
|---|---|---|
| Checklist | `checklists/requirements.md` ticked by the maintainer | before G1 |
| T027 contract review | T027 | G7 and G10, G13 |
| T040 "Update" label approval (conditional) | T040 | G11 and G12 |
| T046 MVP browser checkpoint | T046 | G12 and G14 |
| T058 list speed numbers | T058 | G15 and G16 |
| T059 accessibility, T060 security, T061 performance reviews | T059 to T061 | before G16 |
| T065 analyze, T066 converge | T065, T066 | after G16 |

(T011 and T020 are `[REVIEW]` tasks that end G3 and G5.)

### Group risk notes

- **G4 and G5** (the rule) are the riskiest for correctness: dense tables of edge cases in one file. They are already split at the media boundary; if the implementer cannot hold G5 in one pass, split it at T017/T018.
- **G10** (hook plus publish race) is the riskiest for concurrency. If the reviewer finds a Blocker twice, stop and tell the maintainer rather than adding a third pass.
- **G7** spans two layers (route and `loadDraft`) with 10 files; the files are small and the work is mostly tests. Split at T024/T025 if it grows.
- **G12** mixes code with three manual live checks; the live checks are reports, not code, and can be handed to a person at T046.

## Dependencies and execution order

```text
[checklist gate] ─► G1 ─► G2 ─┬─► G3 (ends T011 review) ──────────────────────────┐
                              └─► G4 ─► G5 (ends T020 review) ────────────────────┴─► G6 ─► G7 ─► [T027]
                                                                                                    │
G2 + T020 cleared ─► G8 (strings, test sweep) ─► G9 (menu, button) ──┐                              │
                                  [T027] + G8 ─► G10 (hook) ─────────┤                              │
                                                  G7 + G9 + G10 ─► G11 (page, topbar e2e, 360 px) ─► ([T040] if needed)
                                                                      ─► G12 (photo trigger, live checks) ─► [T046 MVP]
                                  [T027] ─► G13 (all-cats check, list routes)
                                  G13 + G10 + G12 ─► G14 (list UI) ─► G15 (speed) ─► [T058]
                                  [T058] + [T059 ‖ T060 ‖ T061] ─► G16 (final verification) ─► [T065] ─► [T066]
```

- **Phase 2 is G2 to G7 plus Gate T027** and blocks every story. Stream B of Phase 3 (G8, G9) may start after G2 and T020; stream A (G10 and later) waits for T027.
- **Within a group the task order is fixed** by file ownership. Across groups, the "Needs" line on each card is the rule.
- T021 needs T010, T017 and T020 cleared; that is why G6 needs G3 and G5.
- **G4 and G5 touch the same two files as G2**, so they never run beside G2; they do run beside G3.

### Which stories stand alone

- **US1 and US2 share the topbar signal** (`publishing.ahead`, the hook, the button): G8 to G12. US1 is demonstrable alone after G11 and T041; G12 adds the library trigger and is proved server-side by G4 and G6. **MVP is US1 + US2** (ends at Gate T046).
- **US3 is the list** (G13, G14, G15). Its server half (G13) needs only the core, the adapter and the single-cat route; its UI half needs the topbar's `sync-client.ts` (G10).

### Parallel opportunities (only where files are disjoint)

```text
G3  ‖ G4                (publish.ts versus sync-state files)
G8  ‖ G3, G4, G5, G6, G7   (strings and builder tests versus core and server files)
G9  ‖ G10               (menu and button files versus hook and wiring files)
G13 ‖ G8, G9, G10, G11, G12   (server files versus UI files; G13 itself only after Gate T027)
T059 ‖ T060 ‖ T061      (independent reviews)
```

Two groups that run together share the pnpm gates but no source file; each runs its exit gate
alone before its review, so a red result is always one group's.

## Implementation strategy

**MVP first.** Phases 1 to 4 deliver the topbar signal for text and photo edits, with the check, the
contract and the 360 px decision behind it. Stop at T046 and let the maintainer look at it in a real
browser. Phase 5 adds the list marker and the speed proof; it can ship separately. Phase 6 is the
reviews and the gates.

**Why test first matters most in Phase 2.** Every false "Republish" is a bug the volunteer sees as
noise, and a missed one defeats the feature. The tables in T012, T014 and T016 are the heart of the
work; keep them ahead of the code.

---

## Requirement coverage (traceability)

Every FR and SC has at least one task that builds it and one that proves it.

| Requirement | Tasks |
|---|---|
| FR-001 ahead iff republishing would differ | T012–T017, T021–T022 |
| FR-002 text, blocks, order, styling | T012–T013, T038 |
| FR-003 focal point, description, trim, picture | T014–T015, T021 (edit kinds), T042–T044 |
| FR-004 unused media does not count | T014, T021, T042, T044 |
| FR-005 undo returns to in sync | T012, T014, T033, T038, T044 |
| FR-006 "Republish" + clay dot, both widths | T031–T032, T038, T039 |
| FR-007 in-sync look unchanged | T030, T031, T038 |
| FR-008 not colour alone, announced | T031–T032, T059 |
| FR-009 same menu, note, Republish first, no auto publish | T031–T032, T038 |
| FR-010 list marker beside LIVE | T051–T053 |
| FR-011 draft, never-published, archived show nothing | T021, T033, T038, T049, T051, T053 |
| FR-012 evaluated on open, after save, after photo edit | T025–T026, T033, T035, T036–T037, T042–T043 |
| FR-013 in sync after a republish (topbar and list) | T034–T035, T038, T053 |
| FR-014 detection never writes | T021, T023, T049, T060, T041 (scenario 21) |
| FR-015 cannot tell: today's look, never blocks | T016–T017, T021, T025, T033, T062 (scenario 14) |
| FR-016 pre-feature cats judged from day one | T004, T014, T021 (T-R1a and pre-feature cat) |
| FR-017 "Draft saved" and save states unchanged | T030, T031, T035 (existing tests unedited in meaning) |
| FR-018 label fits 360 px | T039–T040, T046 |
| FR-019 WCAG 2.1 AA (contrast, focus, text alternative) | T031–T032, T051–T053, T059 |
| FR-020 bookkeeping never counts | T012–T013, T018, T021, T041 (scenario 4) |
| FR-021 refusal still shows ahead if content differs | T016–T017, T045 (scenario 10) |
| SC-001 "Republish" within 2 s, each kind of change | Rule per kind (text, order, styling, focal point, description, trim): core tables T012, T014 and adapter edit kinds T021. Topbar reaction after a confirmed save or photo edit: faked-fetch component tests T033, T042. Real browser, timed to 2 s: bio and block reorder at 1440 and 390 px (T038), focal point (T044). Styling, description and trim at 390 and 1440 px: manual timed steps with a recorded table in T045, reviewed at T046 |
| SC-002 no false alarm after publish, in sync within 2 s | Race rules T034–T035 (component, faked fetch); real browser after a republish: T038; by hand: T041 (scenarios 22, 23) |
| SC-003 volunteer can tell from the topbar alone | T044, T045, T046 |
| SC-004 list marks exactly the ahead cats | T049–T050, T053 |
| SC-005 list at most 1 s slower with 50 live cats | T049 (zero-read guard), T055–T058, T061 |
| SC-006 fits and is tappable at 360 px | T039–T040, T046 |
| SC-007 accessibility checks pass in every new state | T038, T053, T059 |

Process requirements: Pre-implementation Gate 1 is the GATE line; Gate 2 is T065; Gate 3 is T066;
ADR-019 is T003; the three Quality Gate reviews are T059 to T061.

## Notes for the maintainer (found while writing this file)

- **Plan says `Topbar.tsx` is not changed, but research R6 ladder step 3** changes the phone bar's side
  padding, which lives there (`PhoneTopbar`, line ~155). T039 allows that single edit only if steps 1 and 2 fail.
  **If step 3 or the `Update` label (T040) is used, the maintainer amends `plan.md` Project Structure**
  (`Topbar.tsx`, and `publish-strings.ts` plus its test for `Update`) **and the contract**
  `contracts/topbar-menu-card.md`; agents do not edit plan.md or the contract on their own.
- **Research R2 says the existing `read-assets` tests pin both behaviours**, but there is no
  `read-assets` test file in `tests/unit/adapters/pipeline/` (only `tests/unit/adapters/gcs/media-store.test.ts`
  mentions it). T056 therefore creates one, and writes the safety-net cases before changing the code.
- **`sync-client.ts` has no test file in the plan.** It is covered through `draft-sync.test.tsx` and
  `ProfileList.test.tsx`; T063 says what to do if coverage shows a gap.
- **Quickstart numbers scenarios 21 to 23 out of order** (22 and 23 are listed before 21); T041 refers
  to them by number only.
- **The session started on `main`**, not the feature branch (T001).
