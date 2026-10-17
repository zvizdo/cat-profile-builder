import type { NextRequest } from "next/server";
import type { Container } from "@/adapters/container";
import { checkAllSync, checkSync, type SyncDeps } from "@/adapters/pipeline/draft-sync";
import { requireSession } from "@/app/api/_lib/session";
import { respond } from "@/app/api/_lib/respond";
import { parseOrThrow } from "@/core/errors";
import { ProfileIdSchema } from "@/core/profile/schema";
import type { SyncListResponseSchema, SyncResponseSchema } from "@/core/profile/sync-state";
import type { z } from "zod";

// The single-cat draft-ahead check (`GET /api/profiles/{id}/sync`, contracts/sync-check.md
// section 1). Read-only: it answers one state word and never writes.

/** What the check needs from the container; the session is re-checked here (ADR-011). */
export type SyncRouteDeps = SyncDeps & Pick<Container, "readSession">;

// A browser that left (a superseded check, a closed tab) is normal: `499`, logged at debug,
// never at error. Everything else takes the one error shape.
function failed(deps: SyncRouteDeps, request: NextRequest, error: unknown): Response {
  if (request.signal.aborted) {
    deps.logger.debug({}, "sync check: client went away");
    return new Response(null, { status: 499 });
  }
  return respond(error, deps.logger);
}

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
    const body: z.infer<typeof SyncResponseSchema> = {
      sync: await checkSync(deps, pid, request.signal),
    };
    return Response.json(body);
  } catch (error) {
    return failed(deps, request, error);
  }
}

/**
 * Answers `{ states }` for every live cat (`GET /api/profiles/sync`, contracts/sync-check.md
 * section 2): one key per live cat, none for a draft or an archived cat. `request.signal`
 * goes to the check, so no new cat is started once the browser is gone (then `499`, no body). A store outage on
 * any cat, or on the listing, is the generic `500` with no partial answer; `401` comes first.
 */
export async function getAllSync(deps: SyncRouteDeps, request: NextRequest): Promise<Response> {
  try {
    await requireSession(request, deps.readSession);
    const body: z.infer<typeof SyncListResponseSchema> = {
      states: await checkAllSync(deps, request.signal),
    };
    return Response.json(body);
  } catch (error) {
    return failed(deps, request, error);
  }
}
