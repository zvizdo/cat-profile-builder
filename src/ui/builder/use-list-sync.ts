import { useEffect, useState } from "react";
import type { ProfileSummary } from "@/app/actions/_lib/profiles";
import { fetchListSync, type ListSyncStates } from "./sync-client";

// Which live cats on the list are ahead of their page (feature 003, US3; FR-010, FR-015).
// One read-only request after the list has painted, and only if some cat is live; it is
// aborted if the list goes away. A request that fails leaves the answer empty, and an
// empty answer draws nothing and says nothing.

/** The answers by cat id; a cat that is not in it has no answer yet (or none at all). */
export type ListSync = ListSyncStates;

const NONE: ListSync = {};

/**
 * Asks the server once, after mount, which of the listed live cats have changes that are
 * not live, and returns the answer. Returns an empty record until the answer arrives and
 * for good if it never does. Nothing is asked when no listed cat is live.
 */
export function useListSync(profiles: readonly ProfileSummary[]): ListSync {
  const [states, setStates] = useState<ListSync>(NONE);
  const anyLive = profiles.some((profile) => profile.state === "live");

  useEffect(() => {
    if (!anyLive) return;
    const controller = new AbortController();
    void fetchListSync(controller.signal).then((answer) => {
      if (answer !== null && !controller.signal.aborted) setStates(answer);
    });
    return () => controller.abort();
  }, [anyLive]);

  return states;
}
