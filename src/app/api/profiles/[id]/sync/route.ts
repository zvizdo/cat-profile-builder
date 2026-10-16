import type { NextRequest } from "next/server";
import { getContainer } from "@/adapters/container";
import { getSync } from "@/app/api/_lib/sync";

/** Never cached: the answer changes with every save (contracts/sync-check.md). */
export const dynamic = "force-dynamic";

/** `GET /api/profiles/{id}/sync` — whether republishing would change the live page. */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  return getSync(getContainer(), request, (await params).id);
}
