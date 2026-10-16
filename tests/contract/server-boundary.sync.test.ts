import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { publish, archive } from "@/adapters/pipeline/publish";
import { getSync } from "@/app/api/_lib/sync";
import { INTERNAL_MESSAGE } from "@/app/api/_lib/respond";
import { SyncResponseSchema } from "@/core/profile/sync-state";
import { photoAsset } from "../unit/core/media/builders";
import { bio, document, hero } from "../unit/core/profile/builders";
import { pipelineDeps } from "../unit/adapters/pipeline/helpers";
import { errorOf } from "./boundary.helpers";

// `GET /api/profiles/{id}/sync` (T023; contracts/sync-check.md → section 1 and "Denials"):
// run against the memory stores. Every denial is asserted, and so is the promise that the
// check writes nothing and the body carries state words only.

const PID = "kx3f7q2m";
const SESSION = { sub: "shelter" as const, iat: 0, exp: 4_102_444_800 };
const HERO = photoAsset({ id: "media2aa", fileName: "window.jpg" });
const NAME = "Charlotte-the-secret-name";

function deps(signedIn = true) {
  return {
    ...pipelineDeps(),
    config: { PUBLIC_BASE_URL: "https://cats.example.org" },
    readSession: async () => (signedIn ? SESSION : null),
  };
}
type Deps = ReturnType<typeof deps>;

const call = (d: Deps, id: string) =>
  getSync(d, new NextRequest(`http://localhost:3000/api/profiles/${id}/sync`), id);

function doc(name = NAME) {
  return document({
    id: PID,
    name,
    age: "3 years",
    sex: "female",
    blocks: [hero(), bio("Purrs.")],
  });
}

async function seed(d: Deps, name = NAME) {
  const document_ = doc(name);
  await d.profileStore.writeDraft(PID, document_, {
    name,
    line: "",
    thumbnail: null,
    updatedAt: document_.updatedAt,
  });
  await d.mediaStore.writeAsset(PID, HERO.id, HERO);
  return document_;
}

/** Every method of the stores, the sync check must touch none that writes. */
function writeSpies(d: Deps) {
  return [
    vi.spyOn(d.profileStore, "writePublished"),
    vi.spyOn(d.profileStore, "writeDraft"),
    vi.spyOn(d.mediaStore, "writeAsset"),
    vi.spyOn(d.profileStore, "archive"),
    vi.spyOn(d.profileStore, "restore"),
    vi.spyOn(d.profileStore, "deletePublished"),
  ];
}

/** Every read, to prove a denied request never reached a store. */
function readSpies(d: Deps) {
  return [
    vi.spyOn(d.profileStore, "readDraft"),
    vi.spyOn(d.profileStore, "readPublished"),
    vi.spyOn(d.profileStore, "exists"),
    vi.spyOn(d.profileStore, "list"),
    vi.spyOn(d.mediaStore, "listMedia"),
    vi.spyOn(d.mediaStore, "readAsset"),
  ];
}

async function answerOf(response: Response) {
  expect(response.status).toBe(200);
  const raw: unknown = await response.json();
  return { raw, sync: SyncResponseSchema.parse(raw).sync };
}

describe("GET /api/profiles/{id}/sync — denials", () => {
  it("signed out: 401, the shared body, and no store call", async () => {
    const d = deps(false);
    const spies = [...readSpies(d), ...writeSpies(d)];
    const response = await call(d, PID);
    expect(response.status).toBe(401);
    expect((await errorOf(response)).code).toBe("unauthorized");
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });

  it.each(["x", "ABCDEFGH", "abcdefghi"])("bad id %j: 400 and no store call", async (id) => {
    const d = deps();
    const spies = [...readSpies(d), ...writeSpies(d)];
    const response = await call(d, id);
    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe("invalid");
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });

  it("unknown id: 404", async () => {
    const response = await call(deps(), PID);
    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
  });

  it("store outage: 500 with the generic message, no detail, and no writes", async () => {
    const d = deps();
    await seed(d);
    const spies = writeSpies(d);
    d.profileStore.readDraft = async () => {
      throw new Error("bucket exploded: secret-detail-123");
    };
    const response = await call(d, PID);
    expect(response.status).toBe(500);
    const text = await response.clone().text();
    expect(text).not.toContain("secret-detail-123");
    expect(await errorOf(response)).toEqual({ code: "internal", message: INTERNAL_MESSAGE });
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });
});

describe("GET /api/profiles/{id}/sync — answers", () => {
  it("a draft cat and an archived cat are not_live, never ahead", async () => {
    const d = deps();
    await seed(d);
    expect((await answerOf(await call(d, PID))).sync).toBe("not_live");
    await publish(d, { profileId: PID });
    await archive(d, { profileId: PID });
    expect((await answerOf(await call(d, PID))).sync).toBe("not_live");
  });

  it("a live cat is in_sync, then ahead after an edit, and the body is exactly one key", async () => {
    const d = deps();
    await seed(d);
    expect(await publish(d, { profileId: PID })).toMatchObject({ published: true });
    const spies = writeSpies(d);
    const first = await answerOf(await call(d, PID));
    expect(first.sync).toBe("in_sync");
    expect(first.raw).toEqual({ sync: "in_sync" });
    await seed(d, "Lottie-new-name");
    spies.forEach((spy) => spy.mockClear());
    const second = await answerOf(await call(d, PID));
    expect(second.sync).toBe("ahead");
    expect(JSON.stringify(second.raw)).not.toMatch(/Lottie|Charlotte|media2aa/);
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });

  it("a live cat whose photo details cannot be built is unknown", async () => {
    const d = deps();
    await seed(d);
    await publish(d, { profileId: PID });
    await d.mediaStore.deleteMedia(PID, HERO.id);
    expect((await answerOf(await call(d, PID))).sync).toBe("unknown");
  });

  it("a corrupt published.json is unknown with status 200", async () => {
    const d = deps();
    await seed(d);
    await d.profileStore.writePublished(PID, { nonsense: true });
    expect((await answerOf(await call(d, PID))).sync).toBe("unknown");
  });

  it("the strict schema rejects an extra field", () => {
    expect(SyncResponseSchema.safeParse({ sync: "ahead", name: NAME }).success).toBe(false);
  });
});
