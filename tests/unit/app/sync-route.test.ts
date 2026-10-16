import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { dynamic as listDynamic, GET as listGET } from "@/app/api/profiles/sync/route";
import { dynamic, GET } from "@/app/api/profiles/[id]/sync/route";
import { fixedClock } from "../../fakes/clock";
import { memoryLogger } from "../../fakes/logger";
import { createMemoryMediaStore } from "../../fakes/media-store";
import { createMemoryProfileStore } from "../../fakes/profile-store";

// The `GET /api/profiles/[id]/sync` wiring (T023): the route resolves the async params and
// hands the container, the request and the id to `getSync`. The answers themselves are
// pinned in tests/contract/server-boundary.sync.test.ts.

const container = {
  profileStore: createMemoryProfileStore(),
  mediaStore: createMemoryMediaStore({ publicBase: "/media" }),
  clock: fixedClock("2026-09-10T12:00:00.000Z"),
  logger: memoryLogger(),
  readSession: async () => ({ sub: "shelter" as const, iat: 0, exp: 4_102_444_800 }),
};

vi.mock("@/adapters/container", () => ({ getContainer: () => container }));

describe("GET /api/profiles/[id]/sync", () => {
  it("is never cached", () => {
    expect(dynamic).toBe("force-dynamic");
  });

  it("reaches getSync with the path id: an unknown cat is a 404", async () => {
    const id = "abcdefgh";
    const request = new NextRequest(`http://localhost:3000/api/profiles/${id}/sync`);
    const response = await GET(request, { params: Promise.resolve({ id }) });
    expect(response.status).toBe(404);
  });
});

describe("GET /api/profiles/sync", () => {
  it("is never cached", () => {
    expect(listDynamic).toBe("force-dynamic");
  });

  it("reaches getAllSync: no cats is 200 with an empty states object", async () => {
    const response = await listGET(new NextRequest("http://localhost:3000/api/profiles/sync"));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ states: {} });
  });
});
