# Quickstart: Draft-Ahead-of-Published Indicator

How to prove the feature works, once built. Sign in with the development credentials in
`.env.local` (`.env.example` lists them). Use the fake model; nothing here needs a real one.

## Prerequisites

```bash
pnpm install --frozen-lockfile
STORE=fs MODEL=fake pnpm dev        # http://localhost:3000/builder
```

(Project memory: if the dev server misbehaves locally, start it with `--webpack`.)
Contracts: [sync check](contracts/sync-check.md) · [topbar, menu, card](contracts/topbar-menu-card.md).
Types: [data-model.md](data-model.md).

Set up once: create a cat, give it a name, an age, a sex, a bio and a hero photo with a
description, then press Publish. This is "the live cat" below. Use a 1440 px window for
"desktop" and a 390 px (and again 360 px) window for "phone".

## Scenarios

*Covers* is what `/speckit-converge` looks for.

| # | Do this | Expect | Covers |
|---|---|---|---|
| 1 | Open the live cat. | Desktop: `Published` with a blue dot. Phone: `Live` with a blue dot. Same as before this feature. | US1.1, FR-007, SC-002 |
| 2 | Change the bio by one word and wait for "Draft saved". | Within 2 s of the save: the button reads `Republish` with a clay dot (both widths). | US1.2, FR-006, SC-001 |
| 3 | Change the word back to exactly what it was. | Back to `Published` / `Live` with the blue dot after the save. | US1.4, FR-005 |
| 4 | Type a letter and delete it again, wait for the save. | The button never shows `Republish` (a save with no real change). | FR-020 |
| 5 | Make a real change, then click `Republish` in the menu. | The menu opens first (nothing is published by the tap), its first line says "Your latest changes aren't live yet." and `Republish` is the first item. Choosing it publishes; the button returns to `Published` / `Live` with no reload. | US1.3, US1.7, FR-009, FR-013 |
| 6 | Move the hero photo's focal point (rail card or hero chip) and confirm. | `Republish` with a clay dot, with no other edit. Move it back to the same spot: back to `Published`. | US2.1, US2.4, FR-003 |
| 7 | Rewrite a used photo's description. Then trim or untrim a used video. | Each one: `Republish`. | US2.2, US2.3 |
| 8 | Change the focal point of a photo that is in the library but on no section. | The button stays `Published` / `Live`. | US2.5, FR-004 |
| 9 | Make a photo edit that the server refuses (empty description). | An error as today; the button does not change. | US2.6 |
| 10 | Clear a used photo's description so a republish would be refused, and also change the bio. | `Republish`; choosing it explains the refusal in today's words. Restore the bio but keep the missing description: the button goes to today's look (unknown), never to `Republish`. | FR-015, FR-021 |
| 11 | Open a draft cat, a never-published cat and an archived cat; edit each. | Topbar as today (`Publish`, `Publish`, `Archived`). No clay dot, no `Republish`. | US1.5, US1.6, FR-011 |
| 12 | With a change pending, Unpublish; then Publish again. | After unpublish: draft look. After publish: `Published`. Restore an archived cat whose draft was edited while archived: `Republish`. | Edge cases |
| 13 | Go offline (browser tools), edit, come back online. | While offline the button shows the last state it had; after the save lands it is right. | Edge cases |
| 14 | With the live cat open (do not reload), damage its `published.json` under `DATA_DIR` (delete the `slug` line) and edit the bio. | The topbar shows today's look (unknown), no error appears, editing still works. Put the file back. (A reload would fail to open the cat, as it does today for a damaged live copy.) | FR-015 |
| 15 | Keyboard only: Tab to the button, Enter, ArrowDown, Escape. Then with a screen reader on, make a change. | Visible focus; focus lands on `Republish` first; Escape returns focus to the button; the change is announced once ("Your latest changes aren't live yet."); a save with no change says nothing. | FR-008, FR-019, SC-007 |
| 16 | Make changes to one of three live cats; open the list. | A `changes not live` chip beside `LIVE` on that card only; it appears after the cards have painted. | US3.1, FR-010, SC-004 |
| 17 | Republish that cat; go back to the list. | The chip is gone (also asserted in the end-to-end journey). | US3.2, FR-013 |
| 18 | Edit a draft cat and an archived cat; open the list. | No chip on them. | US3.3, FR-011 |
| 19 | Tab to a card with a chip with a screen reader on. | The cat's name, then "changes not live". | FR-019 |
| 20 | At 360 px, with the live cat ahead. | `Republish` fully visible; Undo, Redo, Preview and the save dot all visible and at least 44 px; no horizontal scroll; the cat's name is shortened with an ellipsis. If not, apply the ladder in research R6 (padding, then bar padding, then the label `Update` with the maintainer's yes). | FR-018, SC-006 |
| 21 | Make the AI helper edit the bio (fake model). | The topbar shows `Republish` after the autosave, like any edit. The helper never publishes. | Out of scope note, Principle VIII |
| 22 | Start a Republish with an edit pending; edit the bio again while it runs. | The button ends at `Republish` (not forced to `Published`). With no second edit it ends at `Published`, never flashing `Republish`. | SC-002 |
| 23 | Make the Republish fail (disconnect, or remove a photo's description). | The button stays `Republish` and today's error shows. | Edge cases |

## Speed check (SC-005)

Run on the production build against a scratch data folder.

```bash
export DATA_DIR=$(mktemp -d)                         # scratch store
STORE=fs MODEL=fake pnpm seed --published 50         # 50 live cats, at most 3 photos each
# Heavy set: in the builder, give 5 of those cats 12 photos each (the gallery maximum).
pnpm build && STORE=fs MODEL=fake pnpm start         # in another terminal
# signed-in cookie from the browser's dev tools, then, 10 times, before and after the change:
curl -s -o /dev/null -H "cookie: <session cookie>" \
  -w '%{time_starttransfer} %{time_total}\n' http://localhost:3000/builder
```

Also record the **single-check latency** (plan budget: p95 at most 1 s on the production store): 10 timed requests to `GET /api/profiles/{id}/sync` for one live cat, with the same cookie (`curl -w '%{time_total}\n'`), and report the median and the worst; with 10 samples, treat the worst as the p95 stand-in and say so. Report the median and the worst of the 10 runs before and after the change, for the seeded set and for the heavy set. **Pass:** the after
numbers are no more than 1 s above the before numbers. Expected: about equal, because
`listProfilesWith` does not change (and a contract test keeps it so). Also record, from a
Playwright run on the same set, the time from navigation to the first chip (planning target
3 s; if missed on the real store, do tasks T056 and T057 (T-perf, research R2): read photo records in parallel in `readAssets`, then re-measure) and repeat once against the dev deployment to see the real store.

## The gates

```bash
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test                       # unit + component + contract, with the coverage thresholds
pnpm build && pnpm test:e2e     # includes tests/e2e/draft-ahead.spec.ts
```

Expected: all green with the thresholds met (core ≥ 95 %, app ≥ 80 %, lines and branches). Also
required before merge: the security, accessibility and performance reviews (plan, Review Gates),
`/speckit-analyze` with no CRITICAL finding, and `/speckit-converge` with nothing left unbuilt.

## Spec coverage check

| Spec item | Where it is proved |
|---|---|
| FR-001–FR-005, FR-020, FR-021 | `sync-state.test.ts`, `draft-sync.test.ts`, scenarios 2–10 |
| FR-006–FR-009, FR-017–FR-019 | `PublishButton.test.tsx`, `Topbar.test.tsx`, e2e, scenarios 1, 5, 15, 20 |
| FR-010, FR-011 | `ProfileList.test.tsx`, contract list tests, scenarios 16–19 |
| FR-012, FR-013 | `draft-sync.test.tsx`, scenarios 2, 5, 12 |
| FR-014 | contract "never writes" tests, scenario 21 |
| FR-015 | route and adapter tests, `draft-sync.test.tsx` (failure → unknown), scenario 14 |
| FR-016 | pre-feature cat test in `draft-sync.test.ts`, fixture characterisation T-R1a |
| SC-001, SC-002 | e2e timing assertions, scenario 2 |
| SC-003 | scenario 6 (label alone tells it) |
| SC-004 | contract list test with a mix, scenario 16 |
| SC-005 | Speed check above and the zero-reads contract test |
| SC-006, SC-007 | e2e at 360 px with `runAxe`, scenarios 15, 20 |
