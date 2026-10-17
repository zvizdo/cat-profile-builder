import type { z } from "zod";
import {
  SyncListResponseSchema,
  SyncResponseSchema,
  type SyncCheck,
} from "@/core/profile/sync-state";

/** The list endpoint's answers: a {@link SyncState} per live cat, keyed by profile id. */
export type ListSyncStates = z.infer<typeof SyncListResponseSchema>["states"];

// The browser's side of the draft-ahead question (feature 003, contracts/sync-check.md §1):
// one read-only GET, its answer parsed with the shared schema. Nothing here ever throws and
// nothing is shown to the volunteer: a question that could not be answered is just `null`
// (FR-015).

/**
 * Asks the server whether republishing this cat would change the live page. Resolves with
 * the answer, or `null` for anything else: a non-200, a network error, an abort, or a body
 * that does not match `SyncResponseSchema`. Never rejects.
 */
export async function fetchSync(id: string, signal: AbortSignal): Promise<SyncCheck | null> {
  try {
    const response = await fetch(`/api/profiles/${id}/sync`, { cache: "no-store", signal });
    if (response.status !== 200) return null;
    const body = SyncResponseSchema.safeParse(await response.json());
    return body.success ? body.data.sync : null;
  } catch {
    return null;
  }
}

/**
 * Asks the server which live cats are ahead of their page, all in one read-only GET. Resolves
 * with the per-cat answers, or `null` for anything else: a non-200, a network error, an
 * abort, or a body that does not match `SyncListResponseSchema`. Never rejects.
 */
export async function fetchListSync(signal: AbortSignal): Promise<ListSyncStates | null> {
  try {
    const response = await fetch("/api/profiles/sync", { cache: "no-store", signal });
    if (response.status !== 200) return null;
    const body = SyncListResponseSchema.safeParse(await response.json());
    return body.success ? body.data.states : null;
  } catch {
    return null;
  }
}
