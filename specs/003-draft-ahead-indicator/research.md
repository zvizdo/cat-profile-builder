# Research: Draft-Ahead-of-Published Indicator

Each item is *Decision, Rationale, Alternatives*. Code claims cite `file:line` as read on
2026-10-16. Anything not proven by reading is marked **Not verified** and has a test-first task.

A "Route Handler" is a Next.js file `route.ts` that answers one HTTP method. A "Server Action" is
a function the browser calls through Next's own channel.

## R1 — The exact comparison

**Decision.** `judgeSync({ draft, assets, live, urls })` in `src/core/profile/sync-state.ts`:

1. `draft` is the result of `loadProfile` (what `publish` starts from, `publish.ts:58`). `live` is
   the result of `loadPublished` on the stored `published.json`. Both are parsed objects, so
   schema defaults are filled in on both sides. Raw strings are never compared.
2. **Content part.** Compare the draft without `updatedAt` with `live` without `updatedAt`,
   `publishedAt`, `slug` and `media`. (Every other draft key is also a key of the published
   document, because `publish` writes `{ ...doc, publishedAt, slug, media }`, `publish.ts:65`.)
   Different → **`ahead`**.
3. Content equal → try the media part: `resolveManifest(draft, assets, urls)` (`manifest.ts:28`)
   then `buildPublished(draft, manifest, live.publishedAt)`, the same validation `publish` does
   (`live.publishedAt` is only a valid stand-in instant; it is excluded again below). If either
   throws a `RefusedError` or `ProfileInvalidError` (photo processing, no description,
   needs-trim, missing record, a photo in a video slot) → **`unknown`**. Any other error is not
   caught.
4. Manifest built → compare it with `live.media`: the **key sets** must be equal and each entry
   equal, with each `src` and `poster` reduced to its **file identity** (the part from `/profiles/`
   on; see the table). Different → **`ahead`**; equal → **`in_sync`**.

**Equality.** A small structural equality on JSON values, private to `sync-state.ts`: object keys
in any order; arrays in order (block order is content); **a key whose value is `undefined` is the
same as a missing key** (optional `poster` and `durationSeconds` are added by spreading only when
present, `manifest.ts:73-75`, while a parsed value may carry them in another representation); and
manifest key sets are compared, not only the entries that both sides have. Unit tests: key order,
`undefined` versus missing, an extra manifest key on either side, array order.

`checkReadiness` is **not** called. The spec asked to compare "the part that can be compared" when
readiness has problems (FR-015, FR-021). That falls out of steps 2 to 4 without it: a readiness
problem about content (name, age, sex, an empty bio) means content differs from a live page that
was ready when published, so step 2 already says `ahead`; a readiness problem about media makes
`resolveManifest` throw, so step 3 says `unknown`. Calling `checkReadiness` as well would add a
second source of "refused" with no different answer. One case worth a test: a cat published
before the F1 rules (age, sex and hero photo required, `readiness.ts:8-16`) whose content still
equals its live page is `in_sync`, although republishing would be refused. Nothing would change on
the live page, which is what FR-001 asks.

**Why `slug` is excluded.** `slugify(name)` (`slug.ts`) is derived from `name`, which is compared.
Only a change to the `slugify` rule itself could make an unchanged cat differ, and the schema calls
the slug "cosmetic" (`schema.ts:272-273`); the public address uses the trailing id, not the slug
(`slug.ts` header). Excluding it means a future tweak to slugify cannot make every live cat show
"Republish". The spec's FR-020 says "at minimum" `updatedAt` and `publishedAt`, so this is allowed.

**Verified in code: what differs between a freshly published cat's built-now object and its
stored object.**

| Thing | Differs for an unchanged cat? | Evidence | Handling |
|---|---|---|---|
| `publishedAt` | Yes, always (the clock) | `publish.ts:64` | Excluded |
| `updatedAt` | Yes after any save, even with no real change | Draft route stamps it on every save, `api/_lib/draft.ts:56-57`; published copy holds the value from publish time | Excluded |
| `slug` | No while `slugify` is unchanged | `publish.ts:62`, `slug.ts` | Excluded (above) |
| Key order | Not relied on | Zod output order is not asserted anywhere; `offline-mirror.ts:99` relies on "fixed key order" only for same-process objects | Order-insensitive equality |
| Schema defaults (`theme.preset/warmth/contrast`, asset `focal`) | No: both sides are parsed | `schema.ts:134-138`, `media/schema.ts:65`; `migrate` returns its input unchanged at v1, `migrations.ts:31-39` | Compare parsed values |
| Parse is idempotent (parse of an already-parsed document is itself) | Yes, idempotent | Only `.default()` appears in the profile and media schemas; no `transform`, `preprocess` or `catch` (grep of `schema.ts`, `rich-text.ts`, `media/schema.ts`) | A characterisation test publishes `tests/fixtures/maximal-document.json` and asserts `in_sync` |
| Media URLs | No, for post-F23 manifests: `publicUrl(MEDIA_ROUTE, derivedName(pid, mid, kind, rev))` is a pure function of ids and the rev | `fs/media-store.ts:172-173`, `gcs/media-store.ts:239-240`, `core/media/paths.ts:40-58` | Compared as file identity |
| Media URLs of a manifest published **before F23** | **Possibly**: such a manifest may hold `https://…bucket…/profiles/…` while built-now gives `/media/profiles/…` for the same file | `schema.ts:238-246` ("kept only for a manifest published before F23"); ADR-015 amendment 2026-09-12 | `fileKey(url)` = the path from `/profiles/` on; two URLs naming the same pid, mid, kind and rev are equal. **Not verified** that any such manifest exists in the real store (task below) |
| Media entry `alt`, `focal`, `width`, `height`, `durationSeconds`, `poster`, `kind` | Only when the record changed | `manifest.ts:56-77` | Compared as they are |
| Media not used on the page | Not in the manifest at all | `referencedMediaIds` `schema.ts:148-151`, `manifest.ts:35` | FR-004 holds for free |
| A trimmed or untrimmed video | `web` rev (in `src`) and `durationSeconds` change | `manifest.ts:69-76` | Falls out of the media compare |
| Photo records that fail validation | Skipped and logged by `readAssets`; page then shows "missing" | `read-assets.ts:19-31` | Same function used, so `resolveManifest` throws "missing from the library" → `unknown` |
| A field added to the schema later, absent from an old live file | Parsed default fills it if it has one; an optional field with no default would differ | `schema.ts` | Accepted: a republish would add it |

**Not verified (tasks, test-first).**

- T-R1a: a characterisation test per fixture builder in `tests/unit/core/profile/builders.ts` and
  `tests/fixtures/maximal-document.json`: `publish` then `checkSync` must say `in_sync`, for every
  block type.
- T-R1b: list the real store's published files and look for `"src": "https://` in any `media`
  entry. If none exist, `fileKey` still stays (it is five lines and the schema still allows
  them); if some exist, add one fixture for them to `sync-state.test.ts`.
- T-R1c: a unit test that two `parse` passes over each fixture are equal (the idempotence claim
  above is read from the schema, not run).
- T-R1d: a bio typed into and deleted again: run the editor's output (`fromTiptap`,
  `BioEditor.tsx`, which suppresses identical output but may turn an emptied paragraph into `[]`
  or an empty paragraph) through the draft schema and assert `in_sync` against the live copy that
  held the same text. Add the same check for each rich-text field that is edited through
  `fromTiptap`. If the two representations differ, the fix is in the normalisation, not in the
  comparison.

**Alternatives.**

- *Compare raw bytes of `published.json` with a fresh serialisation.* Rejected: needs the same
  key order, the same `publishedAt`, and breaks on any whitespace or schema default change.
- *Keep a fingerprint of the published page and a "last changed" stamp.* Rejected by the spec
  (FR-016) and in R2(b).
- *Assemble the draft into a published-shaped object just to compare its content.* Rejected: it
  only reproduces the draft (Principle VII); `buildPublished` is kept for the full comparison.
- *Call `checkReadiness` first and branch on it.* Rejected above: no different answer.
- *Compare `slug`.* Rejected: see above.

## R2 — The profile list (US3, SC-005, FR-010)

**What the store layer does per read.** `ProfileStore.list()` is one listing call and reads no
document (`ports/profile-store.ts:68-71`). An exact check of one cat reads `draft.json` (1 object
read), `published.json` (1), the list of media ids (`listMedia`, 1 listing call,
`gcs/media-store.ts:227-237`) and one `asset.json` per photo record, **one after another**
(`read-assets.ts:21-23`, a `for` loop with `await`). With *n* = 10 photo records that is 13 calls
per cat, about 650 calls for 50 cats. Within a cat the calls are not parallel today; across cats
they can be.

| Option | Cost on the list | Meets FR-001 rule? | FR-016 (old cats)? | Verdict |
|---|---|---|---|---|
| (a) Exact check per live cat **in `listProfiles`** | About 650 sequential-within-cat reads added to the request the list waits for. Even at 30 ms per read and 8 cats at a time that is 7 rounds × 0.4 s ≈ 2.8 s of added latency (estimate, not measured). | Yes | Yes | Rejected: breaks SC-005 on the production store. |
| (b) Stored stamp compared at publish | Free on the list | **No.** A stamp moves on every save, so a save with no change (FR-020) and an undo back to live (FR-005) show a false marker; a media edit must also bump it, so every write path must remember to. Cats published before the feature have no recorded stamp (FR-016); a "treat as in sync until next publish" fallback is exactly what the brainstorm removed. | **No** | Rejected: cannot satisfy FR-016, FR-020 and FR-005 together. |
| (c) **Exact check, run lazily after the list paints** | The list's own request is unchanged, so its first paint cannot get slower. The work moves to a second, background request. | Yes (same `judgeSync`) | Yes | **Chosen.** |

**Decision.** (c). `ProfileList` renders from `listProfiles` as it does today. After mount, if the
list has at least one live cat, a hook calls `GET /api/profiles/sync` once. The handler lists the
cats (one listing call), keeps those whose state is `live`, and runs `checkSync` on each with at
most **6 at a time**, then answers `{ states: { [pid]: "in_sync" | "ahead" | "unknown" } }`
(contracts/sync-check.md). `checkSync` already turns the typed "document is corrupt" case into
`unknown` for that one cat, so a damaged cat never costs the others (FR-015). Anything else (a
store outage) is **not** caught per cat: the request fails with the shared 500 and the list shows
no chips, exactly as the single-cat endpoint answers the same failure. The handler passes
`request.signal` so the server stops starting new cats once the browser has gone. Cards show the
chip for `ahead` only.

*Why one batch request, not one request per card.* It keeps the browser to one round trip, lets
the server bound its own concurrency (6, below Cloud Run's 50 per instance and well below the
store client's limits), and needs no per-card state machine.

*Why a Route Handler and not a Server Action.* See R4: Server Actions are dispatched one at a time
per browser, so the check would queue behind "New cat" or "Delete".

*Why no streaming (`Suspense` with a promise passed to a client component).* It would make
`BuilderPage` hold a pending promise across the server/client seam and change `ProfileList`'s
props. The hook is simpler and the effect is the same.

**How SC-005 will be measured** (quickstart "Speed check"):

1. Seed 50 live cats with the real pipeline: `pnpm seed --published 50` against a scratch
   `DATA_DIR` (`scripts/seed.ts`), store `fs`, production build (`pnpm build && pnpm start`).
   The seed gives each cat at most 3 photos (`photosFor(i, 1 + (i % 3))`, `scripts/seed.ts`; about 6 reads per cat), but the estimate above
   assumes about 10. So the measurement has two sets: the seeded one, and a **heavy** one in which
   5 of the 50 cats are given 12 photos (the gallery maximum, `FIELD_LIMITS.galleryPhotos`) through
   the builder's upload. Report both. The list's first paint does not depend on photo count (it
   reads none); the marker arrival time does.
2. Time to first byte and to load of `/builder` before the change and after it: 10 runs each
   with `curl -s -o /dev/null -w '%{time_starttransfer} %{time_total}\n'` (signed-in cookie),
   report the median and the worst. Pass: after − before ≤ 1 s. Expected: about 0, because
   `listProfilesWith` is not changed.
3. A contract test keeps that true over time: `listProfilesWith` is run over a store wrapper that
   counts calls, and `readDraft`, `readPublished`, `listMedia` and `readAsset` must be called 0
   times (`tests/contract/server-boundary.profiles.test.ts`).
4. Marker arrival (informational, planning target ≤ 3 s): a Playwright measure from navigation to
   the first chip on the same seeded set; and once on the dev deployment to see the real store.
   **Decision if the 3 s target is missed on the real store:** task T-perf (tasks T056 and T057; T055 decides): make `readAssets`
   read its records in parallel with `Promise.all`, keeping `mid` order and its rule that one
   invalid record is logged and skipped while a store failure propagates (existing
   `read-assets` tests pin both); re-measure. This also speeds the builder open and publish. If
   it is still missed, raise it with the maintainer with the numbers; the first paint and SC-005
   are not at risk either way.

**Alternative worth a real answer: reuse the single-cat endpoint from the list, with a small
client-side pool.** It would drop `GET /api/profiles/sync`, `SyncListResponseSchema` and
`checkAllSync`, at the cost of a per-card state map and a client pool. The batch endpoint is kept
because it removes more than it adds: the server already knows which cats are live from `list()`
(one listing call), so the browser needs no id list and the server needs no id-list validation;
one round trip instead of 50 through the proxy (each runs the session check) and Cloud Run; one
place that bounds concurrency (6) instead of the browser guessing; and the whole list is answered
together, so chips do not trickle in. The extra is about 15 lines (the pool) and one schema. The
difference is small; if review prefers the per-cat design it is a contained change, because both
use the same `checkSync`.

**Alternatives.** (a) and (b) above. *A cheap pre-filter* (skip cats whose draft is older than
their publish): rejected, a save refreshes `updatedAt` without changing content, and a photo edit
does not touch the draft at all.

## R3 — When to re-check on the client, and how races are avoided

**Decision.** `use-draft-sync.ts`, called by `usePublishing`, holds `sync: SyncState` and
re-checks only while `publication.state === "live"`:

| Trigger | Signal in existing code | Why this signal |
|---|---|---|
| Builder opens | Not a fetch: `loadDraft` returns `sync` (R5) | Free; the data is already in hand |
| After each draft save | `state.save` turns `{ status: "saved", savedAt }` with a new `savedAt` (`use-document.ts:250-258`; a save for an older document leaves the state dirty, so it never fires for a stale save) | Exactly "after each draft save" (FR-012); includes the offline retry, so reconnecting brings the state up to date |
| After each confirmed photo-record change | The library's `assets` array gets a new identity (`setAssets` in `editWith`, `use-media-library.ts:104`; also on trim start, upload landing, enhance) | No change needed in `use-media-library.ts`; extra checks on uploads are harmless and cheap |
| After a restore | `restore` success in `movesOf` (`use-publishing.ts:156-162`) | The archived cat's draft may have been edited while archived, so the restored page can be ahead |
| After a successful publish | See "Publish race" below | The draft was flushed first (`use-publishing.ts:105`), so the live copy was just built from it, unless the volunteer kept editing during the call |
| After unpublish or archive | State is no longer `live`; the signal is hidden by `ahead = live && sync === "ahead"` | Nothing to fetch |

**Races, kept simple.** One `AbortController` and one counter. A new trigger aborts the request in
flight and starts another; a response is applied only if it belongs to the latest request and the
component is still mounted. So an old answer can never overwrite a newer one. A check issued after
a save reflects that save (the browser only asks after the save's response) and after a photo edit
reflects it (the library state changes only after the action's response, so the server already
holds it). Between a keystroke and the save nothing changes (spec edge case). No timers, no
debounce: the autosave already coalesces keystrokes to at most one save a second.

**Publish race.** `usePublishCall` is: edit pending, flush (`:105`; the save lands and starts a
check that reads the *old* live file), publish action, success (`:110-113`). If success simply set
`in_sync`, two orders go wrong: an older `ahead` answer landing after it, or an edit saved during
the call (its check answered first) being hidden by it. The rule: on publish success the hook
(1) bumps the request counter and aborts any check in flight, so no older answer can land;
(2) tests whether the document is still the one that was flushed (the `session.state.doc`
identity captured when `flush()` resolved, compared with the current one); (3) if unchanged, sets
`in_sync` with no fetch; if it changed, runs a fresh check at once (the server's draft may be
newer than the page that was published, so the answer can truly be `ahead`). A publish that fails
or is refused changes nothing: the state stays `ahead` (spec edge case "Republish fails").

**Failure rule.** `fetchSync` returns `null` for any non-200, network error, bad body or abort.
`null` → `unknown` (today's look), except that while `navigator.onLine === false` the last known
value is kept (spec "Offline"). `not_live` → `unknown`.

**Impact on existing tests (known, handle in the task list; checked in the files).** The spies
answer every URL with the save stamp, so a sync call gets a body that fails the sync schema
(`null`, then `unknown`; harmless but it hides intent) and also counts as a call:
- `tests/component/builder/PublishButton.test.tsx`: default `:39`; count `:218`;
  `mock.calls[0]` at `:219`, `:273`; implementation swap `:228`.
- `tests/component/builder/Builder.test.tsx`: default `:33`; "no fetch on open" `:171` (stays true,
  open makes no fetch); counts `:175`, `:197`; `mock.calls[0]` `:176`, `:198`; swaps `:203`, `:223`.
- `tests/component/builder/OfflineNotice.test.tsx`: default `:38`; counts `:86`, `:106`, `:137`,
  `:151`, `:171`, `:175`, `:184`, `:187`; swaps `:95-102`, `:147`, `:158`, `:167`, `:179`.
- `tests/component/builder/autosave.test.ts:351,362` drive `sendDraft` directly: unaffected.

Fix: give each spy a URL-aware default (a sync URL answers `{ sync: "in_sync" }`) and make the
counting assertions count only the `PUT` calls to `/draft`. Do not weaken what they assert. Both
`loadDraft` mocks need the new field: `tests/component/builder/pages.test.tsx:~20` and
`tests/component/profile/pages.test.tsx:~23`.

**Alternatives.** *Polling* — rejected (Principle VII, spec says no live updates). *Debounced
check* — rejected: the autosave already debounces. *A sequence number sent to the server* —
rejected: abort plus latest-wins gives the same guarantee without a protocol field.

## R4 — Where the check lives, its schemas, and how errors map

**Decision.** Two **Route Handlers**, read-only `GET`:

- `GET /api/profiles/{id}/sync` → `{ sync: "in_sync" | "ahead" | "unknown" | "not_live" }`
- `GET /api/profiles/sync` → `{ states: Record<ProfileId, "in_sync" | "ahead" | "unknown"> }`

Schemas (`SyncStateSchema`, `SyncCheckSchema`, `SyncResponseSchema`, `SyncListResponseSchema`) are
defined once in `src/core/profile/sync-state.ts` and used by the handlers (typing) and by the
client (parsing). Handler logic lives in `src/app/api/_lib/sync.ts` (like `_lib/draft.ts`), the
`route.ts` files only call it; both set `export const dynamic = "force-dynamic"` like
`src/app/api/carousel/route.ts:5` instead of relying on the default. Details in contracts/sync-check.md.

**Why not a Server Action** (the brief suggested one). Next.js 16 docs state: "Next.js dispatches
Server Actions one at a time per client … do not rely on `Promise.all` to parallelize Server
Actions … use a Route Handler for non-mutation requests"
(`node_modules/next/dist/docs/01-app/02-guides/server-actions.md:26-30`). A check as an action
would wait behind a photo edit or a publish, and each of those would wait behind a slow check.
The check never mutates anything, and there is precedent for a Route Handler here: the draft
save uses one so a `keepalive` request still lands (`api/_lib/draft.ts:10-13`). Route Handlers in this version are dynamic by default
for `GET` (docs `route.md`, change log row "v15.0.0-RC … default caching for GET handlers was
changed from static to dynamic"), and these read cookies anyway. The client also sends
`cache: "no-store"`. Principle VI treats both seams the same: the handlers validate the id and
return typed, schema-checked bodies. The proxy matcher `"/api/profiles/:path*"` (`src/proxy.ts:29`)
already guards both paths; each handler still re-checks the session itself
(`requireSession`, ADR-011).

**Error mapping.** The shared error body (`{ error: { code, message } }`,
`src/app/api/_lib/respond.ts`) is used for real errors; expected conditions are 200 answers.

| Situation | Answer | Client does |
|---|---|---|
| No session | 401 `unauthorized` | `unknown` |
| Id not 8 chars of `[a-z2-7]` | 400 `invalid` | `unknown` |
| No cat with that id | 404 `not_found` | `unknown` |
| Cat is a draft or archived | 200 `not_live` | `unknown` (not shown) |
| Live copy unreadable (fails its schema) or draft unreadable | 200 `unknown`, logged at `warn` with the failing paths | nothing special |
| Content equal, photo details cannot be built | 200 `unknown` | nothing special |
| Store outage or any other unexpected failure | 500 `internal`, generic message, detail in the log | `unknown` (or last known when offline) |
| List: one cat's documents are corrupt | Others are answered; that cat is `unknown` (typed case, `warn` log) | nothing special |
| List: store outage on any cat | 500 `internal` for the whole request (narrowest-catch rule; same as the single-cat answer) | no chips |

Failing to check never reaches the volunteer as a message: there is no toast for it (FR-015). It
cannot block editing or publishing because nothing waits on it.

**Alternatives.** *A Server Action* — above. *One endpoint with `?ids=`* — would need list
validation and gives the server nothing it does not already know from `list()`.
*Returning `ahead: boolean`* — loses the third state. *Batch versus per-cat endpoint* — see R2.

## R5 — The first answer when the builder opens

**Decision.** `loadDraftWith` (`app/actions/_lib/profiles.ts:183-202`) already reads the draft,
every photo record and, through `publication()` (`:171-180`), the live copy. It returns the new
field `sync: SyncCheck` computed by `judgeLive` from data it already holds. `publication()` already runs `loadPublished`
on the live copy (`:178`); it is changed to hand back that parsed `PublishedDocument` too, so the
copy is read once and parsed once, and `judgeLive` takes the parsed value. `BuilderIdPage`
(`[id]/page.tsx:~51-58`) passes the field to `<Builder initialSync=…>`.

**Who pays for it.** `loadDraft` has other callers that do not need the answer: the builder
page's `generateMetadata` (`:~12-16`; so the builder page already runs `loadDraft` twice, noted
and not changed here) and the preview page with its `generateMetadata` (`preview/page.tsx:21,53`).
So the judgement is opt-in: `loadDraft(id, { withSync: true })`, passed only by `BuilderIdPage`'s
render call. Without it `sync` is `"unknown"` and no judging work is done.

**Why.** FR-012 asks for evaluation at open. This costs no extra request and no flash of the
wrong state on first paint. A failure inside the judgement is caught as `unknown` and cannot fail
`loadDraft` (FR-015): the only exceptions caught are the two typed ones from R1; a corrupt live
copy already fails `loadDraft` today, in `publication()` (`:178`), before the judgement runs. 
**Alternative.** A client fetch on mount — rejected: an extra request and a flash.

## R6 — Presentation, accessibility and the 360 px question

**Label and dot.** `PublishMenu.tsx:34-43` maps `live` to "Published" and compact to "Live". With
`ahead` the label is "Republish" in both (`:164`) and the dot `bg-clay` instead of `bg-blue`
(`:181`). Archived keeps "Archived". The menu's accessible name stays the in-sync word
("Published"/"Live"), so the menu keeps one stable name and the trigger's name carries the news.

**Not colour alone (FR-008).** The word changes. The trigger gets `aria-describedby` pointing at a
visually hidden "Your latest changes aren't live yet.", read when it takes focus. When the state
changes from in sync to ahead (or back), a polite live region (`aria-live="polite"`, deliberately
**not** `role="status"`, because the builder keeps exactly one status announcer per turn,
`Topbar.tsx:162-166`, and 70 existing tests query that role) announces "Your latest changes aren't
live yet." or "Your page is up to date." Only on a change, never on the first paint, so a save with
no change says nothing.

**Menu (FR-009).** When ahead the menu shows the note as its first line and puts Republish first;
the other items keep today's order after it. The phone's save line (`note`, `PublishMenu.tsx:130-135`)
stays, below the new note. In sync it is exactly today's menu (`PublishButton.tsx:46-51`).

**Contrast (FR-019).** Computed from `src/ui/tokens.css` with the WCAG formula: clay `#A4552A` on
card `#FFFFFF` 5.37:1, on paper `#F6F4F0` 4.89:1 (both pass 4.5:1 for text and 3:1 for the dot);
on paper-deep `#E9E6E1` 4.31:1 (fails for text, so no clay text goes there). The topbar is
`bg-card`. The list chip sits over a photo, so it carries its own ground: `bg-card`, clay text and
a clay hairline drawn inside the box (so it adds no height: the Badge has no border and the chip must be the same height, asserted by a bounding-box check in the end-to-end journey), same radius as the Badge. Visible focus is unchanged (blue outline on
the trigger, `Button.tsx` secondary; blue outline on the card link).

**List chip text alternative.** The card link is named by the cat alone on purpose
(`ProfileCard.tsx:49`), so a screen reader would not hear anything inside it. The chip's text is
"changes not live" and the link gets `aria-describedby` pointing at it, so it is read after the
name. The chip is plain text, not an icon, so it also reads for sighted keyboard users.

**360 px (FR-018, SC-006).** Estimate, **not measured**: the phone bar has 16 px padding each side,
the 6 px save dot, undo and redo (44 + 6 + 44), Preview (44), four 4 px gaps, then the button. The
button is the dense size (`px-16`, 13 px text, 6 px dot, `gap-8`, 1 px borders): about 72 px for
"Live" and about 108 px for "Republish". That leaves the name roughly 56 px at 360 px (about 6 or 7
letters, truncated with an ellipsis) against roughly 126 px at 390 px today. Every control stays
visible because the name is the only element that shrinks (`min-w-0 flex-1 truncate`,
`Topbar.tsx:159`), and the compact trigger is `shrink-0` (`PublishMenu.tsx:176`). Task: measure
with Playwright at 360, 375 and 390 px (bounding boxes of all six controls inside the viewport, no
horizontal page scroll, each tappable control at least 44 px). Decision rule (always ends in a choice). *Fits* means: all six bar controls fully inside the
viewport, each tappable control at least 44 px, no horizontal page scroll, at 360, 375 and 390 px.
Try in order and stop at the first that fits: (1) as designed; (2) the compact trigger's
horizontal padding `px-16` to `px-12`; (3) additionally the phone bar's side padding `px-16` to
`px-12`; (4) the phone label becomes `Update` with the same clay dot (still announced and
described as "Your latest changes aren't live yet.", FR-018 allows a shorter understandable
label). Step 4 needs the maintainer's yes at the human checkpoint before it ships; steps 1 to 3
do not.

**Alternatives.** *Banner or extra row* — rejected by the brainstorm (always-visible button only).
*`role="status"` on the live region* — rejected above. *Clay text on the label* — rejected: the
word already carries the meaning; a coloured label would also lower contrast on hover states.

## R7 — Test strategy (Principle II and III)

Write each list item first, run it, see it fail for the right reason, then implement.

**Unit, core** — `tests/unit/core/profile/sync-state.test.ts` (builders from
`tests/unit/core/profile/builders.ts` and `tests/unit/core/media/builders.ts`; the "live" side is
built by `buildPublished` exactly as `publish` does, so the table cannot drift from `publish`):

- Same content, later `updatedAt` (save with no change) → `in_sync`. Different `publishedAt`
  → `in_sync`. Different `slug` only → `in_sync`.
- Change then change back to exactly what is live (undo) → `in_sync`.
- Bio text, block order, add and remove block, theme preset, warmth, contrast, name, age, sex,
  tagline, a caption → each `ahead`.
- Focal point, alt text, a video's trim (new `web` rev and `durationSeconds`), a replaced or
  enhanced photo (block now names another id), a poster that appears → each `ahead`.
- A photo record edited but not on the page → `in_sync` (FR-004).
- Live `media` keys in another order → `in_sync`. Legacy `https://…/profiles/…` URL for the same
  file → `in_sync`; same URL with another rev → `ahead`.
- Content differs and media is unbuildable (processing, no alt, needs-trim, missing record, a photo
  in a video slot) → `ahead` (FR-021). Content equal and media unbuildable → `unknown`.
- Readiness problem that does not change content, content equal → `in_sync`.
- Denial: an error that is not `RefusedError` or `ProfileInvalidError` thrown from `urls.publicUrl`
  propagates (narrow catch). `judgeSync` never mutates its inputs.

`published-assembly.test.ts`: `buildPublished` equals what `publish` writes; refuses (throws) the
same inputs.

**Unit, adapter** — `tests/unit/adapters/pipeline/draft-sync.test.ts` with `pipelineDeps()`:
`not_live` for draft and archived; publish then check → `in_sync` for the fixture documents (T-R1a);
every edit kind through the real `setFocalPoint`/`setAltText`/`trimVideo` → `ahead`; a live copy
that fails its schema → `unknown` and a warn log; a store that throws → rejects; reads never
write (spy on `writePublished`, `writeDraft`, `writeAsset`); list: only live cats, never more than
6 in flight (store with a delay), one cat with a corrupt document → `unknown` and the rest answered; a store that throws for any cat → the whole call rejects and no more cats are started; an aborted signal stops new cats.
A "pre-feature cat" test writes a `published.json` through the old `publish` code path fixture
(no new field exists, so it is the same file) and asserts it is judged, with no migration.

**Unit, app/ui** — `tests/unit/app/sync-route.test.ts` (wiring, modelled on
`tests/unit/app/draft-route.test.ts`); `tests/unit/app/proxy.test.ts` (both paths guarded);
`tests/unit/ui/publish-strings.test.ts` (the four strings).

**Contract** — `tests/contract/server-boundary.sync.test.ts` (helpers in
`tests/contract/boundary.helpers.ts`): 401 without a session; 400 for a bad id; 404 unknown cat;
200 `not_live`; 200 each state, validated by strict schemas so an extra field fails; list
answers only live cats; nothing written. `server-boundary.profiles.test.ts`: `loadDraft` returns
`sync` (all four values) and `listProfilesWith` reads no document (SC-005 guard).

**Component** — `PublishButton.test.tsx`: in sync unchanged (existing assertions untouched);
ahead: names "Republish" (desktop) and "Republish" (compact), dot class `bg-clay`, no blue;
`unknown`, draft and archived show none; menu opens with the note and Republish first, then the
rest; keyboard: Enter and Space open, focus lands on Republish, ArrowDown/ArrowUp/Home/End/Escape
as today, Escape returns focus to the trigger; describedby text present; live region speaks only on
a change. `Topbar.test.tsx`: both layouts. `PublishMenu` takes a new `ahead` prop and shows its note above the existing `note`; tested with and without the phone save line. `draft-sync.test.tsx` through `<Builder>` with
`fetch` faked: no fetch on open; fetch after a landed save; fetch after a library edit; out-of-order
responses (first slow, second fast: the second wins and the first is ignored); abort on a newer
trigger; failure → `unknown`; offline keeps last known; publish success → `in_sync` with no fetch;
restore → fetch; never fetches for draft or archived; **slow check then publish** (the old `ahead` answer arrives after publish succeeded and is ignored; state stays `in_sync`); **edit during publish** (state is not forced to `in_sync`; a fresh check runs and shows `ahead`); a **refused or failed republish** leaves `ahead`. `ProfileList.test.tsx`: chip only for
`ahead` live cats; text "changes not live"; `aria-describedby` wiring; no chip for draft,
archived, `unknown`, or a failed fetch; one fetch after mount, none when no cat is live; the
list renders before the fetch resolves; a failed fetch shows no chips.

**End-to-end, one journey** — `tests/e2e/draft-ahead.spec.ts` (helpers `tests/e2e/_lib`: `newCat`,
`upload`, `signIn`, `runAxe`, `publishedOnDisk`): build and publish a cat; at 1440 px "Published";
change the bio → "Republish" with a clay dot within 2 s; undo → "Published"; move a focal point →
"Republish"; republish → "Published"; open the list → chip appears for a changed cat and not for
a synced one; at 360 px the button is inside the viewport with every control reachable and no
horizontal scroll; the chip has the same height as the `LIVE` badge; back on the list after republishing, **the chip is gone** (FR-013, list part); `runAxe` in both states.

## R8 — Is an ADR needed?

**Decision.** Yes, one: **ADR-019, "Draft-ahead is judged by rebuilding and comparing, not by a
stored stamp"**. It records: the rule (rebuild what `publish` would write, compare with the stored
live file ignoring `updatedAt`, `publishedAt`, `slug`); the three states and the unknown rule; why
no fingerprint (FR-016); that the list uses the same rule lazily after paint; the Route Handler
choice and the Server Action sequential-dispatch fact; and the rejected alternatives (stored
stamp, per-cat check in `listProfiles`, polling). It belongs under "the publishing model" in the
constitution's list of decisions that qualify. Writing it, and adding its line to
`references/project/adr/README.md`, is a task; this plan does not write it.
