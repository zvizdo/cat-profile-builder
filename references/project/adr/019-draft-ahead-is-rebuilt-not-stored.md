# ADR-019: Draft-ahead is judged by rebuilding and comparing, not by a stored stamp

**Status**: accepted · **Date**: 2026-10-16

## Context

Feature `003-draft-ahead-indicator` shows a volunteer when a live cat's draft has moved ahead of
its published page, so they know to republish. Every live cat must be judged, including cats
published before this feature existed (FR-016). Nothing may be written by the check itself
(FR-014).

This is a decision about the publishing model in the constitution's sense (Engineering Standards
→ Documentation and decision records): a stored stamp would change what is saved on publish and
on every edit path, and would need a migration.

## Decision

**The rule.** Rebuild what `publish` would write from the draft and its photo records, and
compare it with the stored live file (`published.json`). Both sides are parsed objects, so schema
defaults are filled in on both. The comparison ignores `updatedAt`, `publishedAt` and `slug`
(`slug` follows `name`, which is compared, and the schema calls it cosmetic). Equality ignores
key order and treats an `undefined` value as a missing key; arrays keep their order. Media are
compared by key set and entry, with each `src` and `poster` reduced to its file identity (the
part from `/profiles/` on), so a manifest published before F23 does not look different.

**Three states, and the unknown rule.**

- `in_sync`: content and media both equal.
- `ahead`: content differs, or the rebuilt media differ from the live media.
- `unknown`: the media part cannot be built (`RefusedError` or `ProfileInvalidError`, for example a
  photo still processing), or a document fails its schema. Any other error is not caught as a
  state. The signal is shown for `ahead` only; `unknown` looks like today.

A fourth answer, `not_live`, is returned by the single-cat check for a draft or archived cat.

**No stored fingerprint.** No stamp, hash or flag is kept. A stamp moves on every save, so a
save with no change (FR-020) or an undo back to the live content (FR-005) would show a false
marker; cats published before the feature have no stamp (FR-016). Nothing is migrated.

**The list uses the same rule, lazily.** `listProfiles` stays as it is and reads no documents.
After the list paints, one request to `GET /api/profiles/sync` judges the live cats, at most 6 at
a time. A damaged cat answers `unknown` and does not cost the others; a store outage fails the
whole request and the list shows no marker.

**Route Handlers, not Server Actions.** Two read-only `GET` handlers:
`/api/profiles/{id}/sync` and `/api/profiles/sync`. The installed Next.js docs say Server Actions
are dispatched one at a time per client and name a Route Handler for non-mutation requests
(`node_modules/next/dist/docs/01-app/02-guides/server-actions.md`, "Sequential dispatch on the
client"). A check as an action would wait behind a photo edit or a publish, and each of those
behind a slow check. Both handlers set `export const dynamic = "force-dynamic"`, as
`src/app/api/carousel/route.ts` does, and each re-checks the session itself (ADR-011).

## Consequences

- No schema change and no migration. Old and new live cats are judged the same way.
- Each exact check reads the draft, the live file, the media listing and one record per photo
  (about 13 reads for a cat with 10 photos). That is why the list does it after paint, not inside
  `listProfiles`.
- The result is only as good as the idempotence of parsing: if a schema field is added later with
  no default, an older live file differs until the cat is republished. This is accepted.
- A cat published before the readiness rules, whose content still equals its live page, is
  `in_sync` although republishing would be refused. Nothing on the live page would change.

## Alternatives rejected

- **A stored stamp compared at publish.** Cannot satisfy FR-016, FR-020 and FR-005 together, and
  every write path must remember to move it.
- **An exact check per cat inside `listProfiles`.** About 650 reads added to the request the list
  waits for for 50 cats with 10 photos each (an estimate, not measured). It would break the list's
  first-paint target (SC-005).
- **Polling.** The spec asks for no live updates; the check runs on open and after the volunteer's
  own changes.
- **A Server Action.** Queued behind other actions on the client, as above.
- **Comparing the raw bytes of `published.json`.** Needs the same key order and `publishedAt`, and
  breaks on any whitespace or default change.
