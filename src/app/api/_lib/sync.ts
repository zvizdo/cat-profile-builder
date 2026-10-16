import type { NextRequest } from "next/server";
import type { Container } from "@/adapters/container";
import { checkSync, type SyncDeps } from "@/adapters/pipeline/draft-sync";
import { requireSession } from "@/app/api/_lib/session";
import { respond } from "@/app/api/_lib/respond";
import { parseOrThrow } from "@/core/errors";
import { ProfileIdSchema } from "@/core/profile/schema";
import type { SyncResponseSchema } from "@/core/profile/sync-state";
import type { z } from "zod";

// The single-cat draft-ahead check (`GET /api/profiles/{id}/sync`, contracts/sync-check.md
// section 1). Read-only: it answers one state word and never writes.

/** What the check needs from the container; the session is re-checked here (ADR-011). */
export type SyncRouteDeps = SyncDeps & Pick<Container, "readSession">;

/**
 * Answers `{ sync }` for the cat at `id`. Errors take the one shape: `401` without a session
 * and `400` for a bad id, both before any store call; `404` for an unknown cat; anything
 * unexpected, a store outage included, is the generic `500` with the detail only in the log.
 */
export async function getSync(
  deps: SyncRouteDeps,
  request: NextRequest,
  id: string,
): Promise<Response> {
  try {
    await requireSession(request, deps.readSession);
    const pid = parseOrThrow(ProfileIdSchema, id);
    const body: z.infer<typeof SyncResponseSchema> = { sync: await checkSync(deps, pid) };
    return Response.json(body);
  } catch (error) {
    return respond(error, deps.logger);
  }
}
