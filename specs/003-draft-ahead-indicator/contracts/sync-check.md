# Contract: The sync check

The one new seam of this feature (Principle VI): a read-only question from the browser, an
answer made of state words. Everything below is checked by
`tests/contract/server-boundary.sync.test.ts` (strict schemas, so an extra field fails),
`tests/unit/app/sync-route.test.ts` (wiring) and, for the pure rule, the unit tests of
`src/core/profile/sync-state.ts`.

Decision record: [ADR-019](../../../references/project/adr/019-draft-ahead-is-rebuilt-not-stored.md)
(to be written, a task). Why Route Handlers and not Server Actions: [research R4](../research.md).

Both `route.ts` files export `dynamic = "force-dynamic"` (as `src/app/api/carousel/route.ts:5`). Both endpoints are `GET`, never write, are covered by the proxy matcher `"/api/profiles/:path*"`
and **also** re-check the session in the handler (`requireSession`, ADR-011). Neither takes a
body or a query. Neither response is cacheable (`cache: "no-store"` on the client; no cache
headers asked for).

## 1. One cat

`GET /api/profiles/{id}/sync`

| Part | Rule |
|---|---|
| `id` | `ProfileIdSchema`: 8 characters of `[a-z2-7]`. Validated with `parseOrThrow` before any store call |
| Success | `200` `{ "sync": "in_sync" \| "ahead" \| "unknown" \| "not_live" }` (`SyncResponseSchema`) |
| Body | Exactly one key. No document text, no names, no media ids (state words only) |

| Situation | Status | Body |
|---|---|---|
| Signed in, cat live | 200 | `{ sync: "in_sync" \| "ahead" \| "unknown" }` |
| Signed in, cat is a draft or archived | 200 | `{ sync: "not_live" }` |
| Live copy or draft fails its schema | 200 | `{ sync: "unknown" }`, a `warn` log naming the failing paths only |
| Content equal, photo details cannot be built | 200 | `{ sync: "unknown" }` |
| No session | 401 | `{ error: { code: "unauthorized", message } }` |
| Bad id | 400 | `{ error: { code: "invalid", message } }` |
| No cat with that id | 404 | `{ error: { code: "not_found", message } }` |
| Store failure or anything unexpected | 500 | `{ error: { code: "internal", message: INTERNAL_MESSAGE } }`, detail only in the log |
| Browser goes away (`request.signal` aborted) | 499 | Empty; logged at `debug`, not as an error |

Reads performed (for cost reasoning): `readDraft`, `readPublished`, `listMedia` and one
`readAsset` per photo record. Writes performed: none.

## 2. Every live cat (for the list)

`GET /api/profiles/sync`

| Part | Rule |
|---|---|
| Input | None. The handler lists cats itself (`profileStore.list()`, one listing call) and keeps `state === "live"` |
| Success | `200` `{ "states": { "<profile id>": "in_sync" \| "ahead" \| "unknown" } }` (`SyncListResponseSchema`), one key per live cat, none for drafts or archived cats |
| Concurrency | At most 6 cats are judged at a time |
| One cat's documents are corrupt | That cat is `"unknown"` (typed `ProfileInvalidError`, `warn` log); `200` for all |
| A cat vanishes between the listing and its check | Left out of `states`, like `not_live`; `200` for the rest |
| Store outage on any cat | The whole request fails: `500` shared error body, no partial answer, the browser shows no chips. Only the narrow typed case above is caught |
| Browser goes away | `request.signal` is passed to `checkAllSync`; no new cat is started once it aborts, and the request answers `499` with an empty body, logged at `debug` (never a partial `200`) |
| No session | 401, shared error body |
| `list()` itself fails | 500, shared error body |

## 3. The builder's first answer

`loadDraft` (the existing Server Action's logic, `loadDraftWith`) returns `sync: SyncCheck`
beside `document`, `assets`, `state` and `url`, **only when the caller passes `{ withSync: true }`** (the builder page's render call; the preview page and `generateMetadata` calls do not, and get `"unknown"` with no judging work). Computed in memory from data it has already read;
no extra store read. A failure of the judgement itself becomes `"unknown"` and never fails
`loadDraft`.

## 4. What the browser does with the answer

`fetchSync(id, signal)` and `fetchListSync(signal)` in `src/ui/builder/sync-client.ts`:

- parse the body with the schema (`safeParse`, no `as`);
- return the value, or `null` for a non-200, a network error, an abort or a body that fails the
  schema;
- `null` is treated as `unknown` (or "keep the last value" while `navigator.onLine === false`).

Nothing in the UI shows an error message for a failed check (FR-015).

## Denials the tests must assert

- Signed out → 401 and **no store call** happens.
- Bad id (`"x"`, `"ABCDEFGH"`, 9 characters) → 400 and no store call.
- Unknown id → 404.
- A draft cat and an archived cat → `not_live`, never `ahead`.
- Corrupt `published.json` → `unknown`, status 200.
- A store that throws for any cat in the list → 500 and no partial `states` (outage denial).
- `writePublished`, `writeDraft`, `writeAsset`, `archive`, `restore`, `deletePublished` are
  never called by either endpoint (FR-014).
- The list response contains no key for a draft or archived cat.
