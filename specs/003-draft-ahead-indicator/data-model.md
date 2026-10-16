# Data Model: Draft-Ahead-of-Published Indicator

**Nothing new is stored.** No field is added to `draft.json`, `published.json` or a media
`asset.json`, so there is no schema change, no migration and no round-trip test to add
(Principle VI). Every type below exists only in memory or on the wire. Cats published before this
feature are judged by the same code from the first request (FR-016).

Files: `src/core/profile/sync-state.ts` (types, wire schemas, `judgeSync`),
`src/core/profile/published-assembly.ts` (the page assembly shared with `publish`).

## SyncState (the three-state result)

```ts
export const SyncStateSchema = z.enum(["in_sync", "ahead", "unknown"]);
export type SyncState = z.infer<typeof SyncStateSchema>;
```

| Value | Means | Topbar | List |
|---|---|---|---|
| `in_sync` | Republishing now would write a page equal to the live one (ignoring bookkeeping) | Today's look | No marker |
| `ahead` | Republishing now would write a different page; or the page's own content already differs and the photo details cannot be built (FR-021) | "Republish" + clay dot | "changes not live" chip |
| `unknown` | Content equal but photo details cannot be built (FR-015); or the check could not be completed | Today's look | No marker |

`SyncState` describes a **live** cat only. It is not stored for drafts, never-published or
archived cats (spec, Key Entities).

## SyncCheck (what the adapter and the single-cat endpoint answer)

```ts
export const SyncCheckSchema = z.enum([...SyncStateSchema.options, "not_live"]);
export type SyncCheck = z.infer<typeof SyncCheckSchema>;
```

`not_live` means "this cat is a draft or archived; nothing to judge". The core function never
returns it; the adapter does when `published.json` does not exist.

## Wire shapes (validated on both sides, see contracts/sync-check.md)

```ts
export const SyncResponseSchema = z.strictObject({ sync: SyncCheckSchema });
export const SyncListResponseSchema = z.strictObject({
  states: z.record(ProfileIdSchema, SyncStateSchema),
});
```

`loadDraft` gains one field on the existing `LoadedDraft` (`app/actions/_lib/profiles.ts`):
`sync: SyncCheck`, judged only when the caller passes `{ withSync: true }` (the builder page's
render call); otherwise it is `"unknown"` and nothing is judged.

## What is compared

Inputs of `judgeSync` (all already validated; the core never reads a store):

| Input | Type | Source |
|---|---|---|
| `draft` | `ProfileDocument` | `loadProfile(readDraft)` |
| `assets` | `readonly MediaAsset[]` | `readAssets` (the same function `publish` uses) |
| `live` | `PublishedDocument` | `loadPublished(readPublished)` |
| `urls` | `PublicUrls` (`Pick<MediaStore, "publicUrl">`) | the injected media store |

Left out of the comparison (bookkeeping, FR-020), applied to the draft and the live copy alike:

| Key | Why |
|---|---|
| `updatedAt` | Refreshed on every save, with or without a real change |
| `publishedAt` | The moment of the last publish |
| `slug` | Derived from `name`, which is compared; cosmetic (research R1) |

Everything else of the draft is content and is compared: `schemaVersion`, `id`, `name`, `age`,
`sex`, `tagline`, `blocks` (order included), `theme`. The **media manifest** is compared last,
entry by entry, and only when it can be built.

Media entry (`ResolvedMedia`, `schema.ts:254-266`) fields compared: `kind`, `src`, `poster`,
`alt`, `focal`, `width`, `height`, `durationSeconds`. `src` and `poster` are reduced to **file
identity**, the path from `/profiles/` on (`/media/profiles/{pid}/media/{mid}/{kind}.{rev}.{ext}`),
so a legacy absolute `https:` URL for the same file is equal. Media not referenced by any block is
not in the manifest and is never compared (FR-004).

Equality: structural, key-order-insensitive, array-order-sensitive, on parsed values. A key whose
value is `undefined` equals a missing key. The manifest key sets must be equal, not only the
entries both sides have.

## Decision table

| Content (everything but media and bookkeeping) | Manifest | Result |
|---|---|---|
| differs | any (not even built) | `ahead` |
| equal | cannot be built (`RefusedError`, `ProfileInvalidError`) | `unknown` |
| equal | built, differs | `ahead` |
| equal | built, equal | `in_sync` |

Other outcomes of the adapter, outside the table: not live → `not_live` (not a `SyncState`);
live copy or draft fails its schema (`ProfileInvalidError`) → `unknown`; store failure → the call
rejects, in the list endpoint too (R4).

## Signatures

```ts
// published-assembly.ts (shared with publish)
export function buildPublished(
  doc: ProfileDocument,
  media: Record<MediaId, ResolvedMedia>,
  publishedAt: string,
): PublishedDocument; // parseOrThrow(PublishedDocumentSchema, { ...doc, publishedAt, slug: slugify(doc.name), media })

// sync-state.ts (pure)
export function judgeSync(input: {
  draft: ProfileDocument;
  assets: readonly MediaAsset[];
  live: PublishedDocument;
  urls: PublicUrls;
}): SyncState;

// adapters/pipeline/draft-sync.ts (orders reads, no rules)
export function judgeLive(deps: SyncDeps, draft: ProfileDocument, assets: readonly MediaAsset[],
  live: PublishedDocument | null): SyncCheck;       // used by loadDraft, which already holds the parsed data
export function checkSync(deps: SyncDeps, pid: string): Promise<SyncCheck>;
export function checkAllSync(deps: SyncDeps, signal?: AbortSignal): Promise<Record<string, SyncState>>;
// SyncDeps = Pick<Container, "profileStore" | "mediaStore" | "logger">
```

## Client state (in memory, per builder session)

| Name | Type | Owner | Notes |
|---|---|---|---|
| `sync` | `SyncState` | `use-draft-sync.ts`, exposed by `usePublishing` | Starts from `initialSync` (`not_live` → `unknown`) |
| `ahead` | `boolean` | `usePublishing` | `publication.state === "live" && sync === "ahead"`; the only value the UI components read |
| in-flight request | `AbortController` | `use-draft-sync.ts` | Latest wins; a publish success also bumps and aborts |
| flushed document | identity of `session.state.doc` when `flush()` resolved | `use-publishing.ts` | Decides whether publish success may set `in_sync` directly |

List: `Record<ProfileId, SyncState>` in `use-list-sync.ts`, empty until the one fetch answers.

## State transitions (client)

```text
open (server)        → in_sync | ahead | unknown | not_live(→unknown)
draft saved          → fetch → in_sync | ahead | unknown        (live only)
photo record changed → fetch → in_sync | ahead | unknown        (live only)
publish ok           → abort in-flight; doc unchanged since flush → in_sync (no fetch)
                       doc changed during the call → fetch
restore ok           → fetch → in_sync | ahead | unknown
unpublish / archive  → hidden (publication.state is not live); value kept but unused
fetch failed         → unknown   (offline: keep last value)
```
