import "server-only";
import type { Container } from "@/adapters/container";
import { NotFoundError, ProfileInvalidError } from "@/core/errors";
import type { MediaAsset } from "@/core/media/schema";
import { loadProfile, loadPublished } from "@/core/profile/migrations";
import type { ProfileDocument, PublishedDocument } from "@/core/profile/schema";
import { judgeSync, type SyncCheck, type SyncState } from "@/core/profile/sync-state";
import { readAssets } from "./read-assets";

// The draft-ahead check for one cat (feature 003, FR-003, FR-004, FR-014): the adapter only
// orders the reads — draft, photo records, live page — and hands them to core's `judgeSync`.
// It writes nothing, and holds no rule about what counts as a difference.

/** What the check takes from the container. */
export type SyncDeps = Pick<Container, "profileStore" | "mediaStore" | "logger">;

/** The no-such-cat sentence, the same one publishing uses. */
const NO_SUCH_CAT = "There's no cat with that id.";

/**
 * The answer for data already in hand: `not_live` when there is no live page, otherwise
 * core's judgement of the draft, its photo records and the live page. Pure apart from asking
 * the media store for public URLs; reads and writes nothing.
 */
export function judgeLive(
  deps: SyncDeps,
  draft: ProfileDocument,
  assets: readonly MediaAsset[],
  live: PublishedDocument | null,
): SyncCheck {
  if (live === null) return "not_live";
  return judgeSync({ draft, assets, live, urls: deps.mediaStore });
}

/**
 * Whether republishing cat `pid` now would change its live page. `not_live` for a draft or
 * archived cat; `unknown` when the stored draft or live copy fails its schema (logged, paths
 * only); a missing cat is `NotFoundError`. Anything else that goes wrong, a store outage
 * included, propagates: it is not an answer. An abort (`signal`) is checked before each read
 * and rejects with the signal's reason, so a browser that left costs no further reads.
 */
export async function checkSync(
  deps: SyncDeps,
  pid: string,
  signal?: AbortSignal,
): Promise<SyncCheck> {
  signal?.throwIfAborted();
  const storedDraft = await deps.profileStore.readDraft(pid);
  if (storedDraft === null) throw new NotFoundError(NO_SUCH_CAT);
  signal?.throwIfAborted();
  const storedLive = await deps.profileStore.readPublished(pid);
  if (storedLive === null) return "not_live";
  try {
    signal?.throwIfAborted();
    const draft = loadProfile(storedDraft);
    const assets = await readAssets(deps, pid);
    return judgeLive(deps, draft, assets, loadPublished(storedLive));
  } catch (error) {
    if (!(error instanceof ProfileInvalidError)) throw error;
    deps.logger.warn(
      { pid, paths: error.paths },
      "draft-ahead check: stored page failed validation",
    );
    return "unknown";
  }
}

/** How many cats are judged at the same time (contracts/sync-check.md section 2). */
const POOL_SIZE = 6;

/**
 * The state of every live cat, keyed by profile id: one `profileStore.list()` call, then
 * {@link checkSync} for each live cat, at most {@link POOL_SIZE} at a time. A draft or
 * archived cat has no key, and neither has one that stopped being live since the listing.
 * A cat that vanishes between the listing and its check is left out, like `not_live`. The
 * first other failure rejects the whole call and no further cat is started; so does an abort
 * (`signal`): it rejects with the signal's reason, never a partial answer. Writes nothing.
 */
export async function checkAllSync(
  deps: SyncDeps,
  signal?: AbortSignal,
): Promise<Record<string, SyncState>> {
  const pids = (await deps.profileStore.list())
    .filter((row) => row.state === "live")
    .map((row) => row.pid);
  const states: Record<string, SyncState> = {};
  let next = 0;
  let failed = false;
  async function worker(): Promise<void> {
    while (!failed && signal?.aborted !== true) {
      const pid = pids[next++];
      if (pid === undefined) return;
      try {
        const answer = await checkSync(deps, pid, signal);
        if (answer !== "not_live") states[pid] = answer;
      } catch (error) {
        if (error instanceof NotFoundError) continue;
        failed = true;
        throw error;
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(POOL_SIZE, pids.length) }, worker));
  signal?.throwIfAborted();
  return states;
}
