import { SyncResponseSchema, type SyncCheck } from "@/core/profile/sync-state";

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
