import type { NextRequest } from "next/server";
import { getContainer } from "@/adapters/container";
import { getAllSync } from "@/app/api/_lib/sync";

/** Never cached: the answers change with every save (contracts/sync-check.md). */
export const dynamic = "force-dynamic";

/** `GET /api/profiles/sync` — whether republishing would change each live cat's page. */
export async function GET(request: NextRequest): Promise<Response> {
  return getAllSync(getContainer(), request);
}
