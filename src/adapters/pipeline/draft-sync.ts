import "server-only";
import type { Container } from "@/adapters/container";
import { NotFoundError, ProfileInvalidError } from "@/core/errors";
import type { MediaAsset } from "@/core/media/schema";
import { loadProfile, loadPublished } from "@/core/profile/migrations";
import type { ProfileDocument, PublishedDocument } from "@/core/profile/schema";
import { judgeSync, type SyncCheck } from "@/core/profile/sync-state";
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
 * included, propagates: it is not an answer.
 */
export async function checkSync(deps: SyncDeps, pid: string): Promise<SyncCheck> {
  const storedDraft = await deps.profileStore.readDraft(pid);
  if (storedDraft === null) throw new NotFoundError(NO_SUCH_CAT);
  const storedLive = await deps.profileStore.readPublished(pid);
  if (storedLive === null) return "not_live";
  try {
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
