import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { judgeLive, checkAllSync, checkSync } from "@/adapters/pipeline/draft-sync";
import { setAltText, setFocalPoint } from "@/adapters/pipeline/edit-asset";
import { finalizeUpload } from "@/adapters/pipeline/finalize-upload";
import { archive, publish } from "@/adapters/pipeline/publish";
import { trimVideo } from "@/adapters/pipeline/trim-video";
import { NotFoundError } from "@/core/errors";
import type { MediaAsset } from "@/core/media/schema";
import { loadProfile, loadPublished } from "@/core/profile/migrations";
import { ProfileDocumentSchema, type ProfileDocument } from "@/core/profile/schema";
import { photoAsset, videoAsset } from "../../core/media/builders";
import {
  bio,
  day,
  document,
  gallery,
  hero,
  needs,
  photo,
  quote,
  video,
} from "../../core/profile/builders";
import { fixture, pipelineDeps, type PipelineDeps } from "./helpers";
import { PROBE_2S, TRANSCODED_2S, TRANSCODED_TRIM } from "./video.helpers";

// The single-cat sync check (feature 003, FR-003, FR-004, FR-014, FR-016): the adapter reads
// the draft, the photo records and the live page, in that order, and asks core whether a
// republish would change anything. It writes nothing, and a store that cannot be read is an
// outage, not an answer.

const PID = "kx3f7q2m";
const PUBLIC_BASE_URL = "https://cats.example.org";
const MID = "mmmmmmm2";

const PHOTO = photoAsset({ id: "media2aa", fileName: "window.jpg" });
const PHOTO_B = photoAsset({ id: "media2ab", fileName: "nap.jpg" });
const PHOTO_C = photoAsset({ id: "media2ac", fileName: "sun.jpg" });
const CLIP = videoAsset({ id: "video2aa", fileName: "rain.mov" });
const LIBRARY = [PHOTO, PHOTO_B, PHOTO_C, CLIP];

const READY = document({
  id: PID,
  age: "3 years",
  sex: "female",
  blocks: [hero(), bio("She purrs at the kettle.")],
});

type Deps = PipelineDeps & { config: { PUBLIC_BASE_URL: string } };

function deps(): Deps {
  return { ...pipelineDeps(), config: { PUBLIC_BASE_URL } };
}

async function seed(d: Deps, doc: ProfileDocument, assets: readonly MediaAsset[] = LIBRARY) {
  await writeDraft(d, doc);
  for (const asset of assets) await d.mediaStore.writeAsset(doc.id, asset.id, asset);
}

async function writeDraft(d: Deps, doc: ProfileDocument) {
  await d.profileStore.writeDraft(doc.id, doc, {
    name: doc.name,
    line: "",
    thumbnail: null,
    updatedAt: doc.updatedAt,
  });
}

/** Seeds, publishes for real, and checks. */
async function publishAndCheck(d: Deps, doc: ProfileDocument, assets?: readonly MediaAsset[]) {
  await seed(d, doc, assets);
  const result = await publish(d, { profileId: doc.id });
  expect(result).toMatchObject({ published: true });
  return checked(d, doc.id);
}

/** Spies on every method of the stores that writes or moves something. */
function spyOnWrites(d: Deps) {
  return [
    vi.spyOn(d.profileStore, "writePublished"),
    vi.spyOn(d.profileStore, "writeDraft"),
    vi.spyOn(d.mediaStore, "writeAsset"),
    vi.spyOn(d.profileStore, "archive"),
    vi.spyOn(d.profileStore, "restore"),
    vi.spyOn(d.profileStore, "deletePublished"),
  ];
}

/** `checkSync`, proving it wrote nothing: no write method gained a call while it ran. */
async function checked(d: Deps, pid: string) {
  const spies = spyOnWrites(d);
  const before = spies.map((spy) => spy.mock.calls.length);
  const answer = await checkSync(d, pid);
  expect(spies.map((spy) => spy.mock.calls.length)).toEqual(before);
  return answer;
}

function expectNoWrites(spies: ReturnType<typeof spyOnWrites>) {
  for (const spy of spies) expect(spy).not.toHaveBeenCalled();
}

describe("checkSync — not live", () => {
  it("answers not_live for a draft cat and for an archived cat, never ahead", async () => {
    const d = deps();
    await seed(d, READY);
    const draftSpies = spyOnWrites(d);
    expect(await checked(d, PID)).toBe("not_live");
    expectNoWrites(draftSpies);
    draftSpies.forEach((spy) => spy.mockRestore());
    await publish(d, { profileId: PID });
    await archive(d, { profileId: PID });
    const archivedSpies = spyOnWrites(d);
    expect(await checked(d, PID)).toBe("not_live");
    expectNoWrites(archivedSpies);
  });

  it("rejects with not_found for a cat that does not exist", async () => {
    await expect(checkSync(deps(), PID)).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("checkSync — T-R1a: a real publish is in_sync, for every block type", () => {
  const BASE = [hero(), bio("She purrs at the kettle.")];
  const DAY = day([
    { mediaId: "media2aa", caption: "Morning sunbeam." },
    { mediaId: "media2ab", caption: "Noon nap." },
    { mediaId: "media2ac", caption: "Night watch." },
  ]);
  const cases: Array<[string, ProfileDocument["blocks"]]> = [
    ["hero and bio", BASE],
    ["photo", [...BASE, photo()]],
    ["gallery", [...BASE, gallery()]],
    ["video", [...BASE, video()]],
    ["day", [...BASE, DAY]],
    ["needs", [...BASE, needs()]],
    ["quote", [...BASE, quote()]],
  ];
  for (const [name, blocks] of cases) {
    it(`${name}`, async () => {
      const d = deps();
      const doc = document({ id: PID, age: "3 years", sex: "female", blocks });
      expect(await publishAndCheck(d, doc)).toBe("in_sync");
    });
  }

  it("every block type at once", async () => {
    const d = deps();
    const doc = document({
      id: PID,
      age: "3 years",
      sex: "female",
      blocks: [...BASE, photo(), gallery(), video(), DAY, needs(), quote()],
    });
    expect(await publishAndCheck(d, doc)).toBe("in_sync");
  });

  it("the maximal document fixture", async () => {
    const d = deps();
    const doc = ProfileDocumentSchema.parse(
      JSON.parse(readFileSync("tests/fixtures/maximal-document.json", "utf8")),
    );
    const videoIds = new Set(doc.blocks.flatMap((b) => (b.type === "video" ? [b.mediaId] : [])));
    const ids = new Set(
      doc.blocks.flatMap((b) => {
        if (b.type === "gallery") return b.mediaIds;
        if (b.type === "day") return b.scenes.flatMap((s) => (s.mediaId ? [s.mediaId] : []));
        return "mediaId" in b && b.mediaId ? [b.mediaId] : [];
      }),
    );
    const assets = [...ids].map((id) =>
      videoIds.has(id) ? videoAsset({ id }) : photoAsset({ id }),
    );
    expect(await publishAndCheck(d, doc, assets)).toBe("in_sync");
  });
});

describe("checkSync — a cat published before this feature (FR-016)", () => {
  function literal(): unknown {
    return JSON.parse(readFileSync("tests/fixtures/published-pre-feature.json", "utf8"));
  }

  async function seedPreFeature(d: Deps) {
    const live = loadPublished(literal());
    const { publishedAt: _p, slug: _s, media: _m, ...draft } = live;
    await seed(d, loadProfile(draft), [PHOTO]);
    await d.profileStore.writePublished(PID, literal());
    return loadProfile(draft);
  }

  it("is in_sync with a matching draft, and ahead after one edit, with no migration step", async () => {
    const d = deps();
    const draft = await seedPreFeature(d);
    expect(await checked(d, PID)).toBe("in_sync");
    await writeDraft(d, { ...draft, name: "Lottie" });
    expect(await checked(d, PID)).toBe("ahead");
  });
});

describe("checkSync — every edit kind, through the real functions (US2)", () => {
  async function liveCat() {
    const d = deps();
    const doc = document({
      id: PID,
      age: "3 years",
      sex: "female",
      blocks: [hero(), bio("She purrs at the kettle.")],
    });
    expect(await publishAndCheck(d, doc)).toBe("in_sync");
    return d;
  }

  it("a moved focal point on a used photo is ahead; on an unused photo it is in_sync (FR-004)", async () => {
    const d = await liveCat();
    await setFocalPoint(d, { profileId: PID, mediaId: "media2ac", focal: { x: 10, y: 20 } });
    expect(await checked(d, PID)).toBe("in_sync");
    await setFocalPoint(d, { profileId: PID, mediaId: "media2aa", focal: { x: 10, y: 20 } });
    expect(await checked(d, PID)).toBe("ahead");
  });

  it("edited alt text on a used photo is ahead; on an unused photo it is in_sync", async () => {
    const d = await liveCat();
    await setAltText(d, { profileId: PID, mediaId: "media2ac", text: "A sunny patch." });
    expect(await checked(d, PID)).toBe("in_sync");
    await setAltText(d, { profileId: PID, mediaId: "media2aa", text: "A cat at the glass." });
    expect(await checked(d, PID)).toBe("ahead");
  });

  it("an edit and then the edit undone is in_sync", async () => {
    const d = await liveCat();
    await setFocalPoint(d, { profileId: PID, mediaId: "media2aa", focal: { x: 10, y: 20 } });
    expect(await checked(d, PID)).toBe("ahead");
    await setFocalPoint(d, { profileId: PID, mediaId: "media2aa", focal: { x: 50, y: 50 } });
    expect(await checked(d, PID)).toBe("in_sync");
    await setAltText(d, { profileId: PID, mediaId: "media2aa", text: "Something else." });
    expect(await checked(d, PID)).toBe("ahead");
    await setAltText(d, {
      profileId: PID,
      mediaId: "media2aa",
      text: "Charlotte on a windowsill.",
    });
    expect(await checked(d, PID)).toBe("in_sync");
  });

  async function liveClip(inPage: boolean) {
    const d: Deps = {
      ...pipelineDeps(
        [{ text: "A cat on a step." }, { text: "A cat mid-jump." }, { text: "A cat on a step." }],
        {
          probe: PROBE_2S,
          transcode: [TRANSCODED_2S, TRANSCODED_TRIM, TRANSCODED_2S],
        },
      ),
      config: { PUBLIC_BASE_URL },
    };
    await d.mediaStore.putOriginal(PID, MID, fixture("clip-2s.mp4"));
    await finalizeUpload(d, {
      profileId: PID,
      mediaId: MID,
      fileName: "clip.mp4",
      declaredType: "video/mp4",
    });
    const doc = document({
      id: PID,
      age: "3 years",
      sex: "female",
      blocks: inPage ? [hero(), bio("Hello."), video(MID)] : [hero(), bio("Hello.")],
    });
    expect(await publishAndCheck(d, doc, [PHOTO])).toBe("in_sync");
    return d;
  }

  it("a trimmed clip on the page is ahead", async () => {
    const d = await liveClip(true);
    await trimVideo(d, { profileId: PID, mediaId: MID, start: 0, end: 1 });
    expect(await checked(d, PID)).toBe("ahead");
  });

  it("a clip trimmed and then trimmed back to the whole clip is in_sync", async () => {
    // The manifest names the web file by its content revision, so a second trim that
    // produces the very same bytes as the live one is the same file again.
    const d = await liveClip(true);
    await trimVideo(d, { profileId: PID, mediaId: MID, start: 0, end: 1 });
    expect(await checked(d, PID)).toBe("ahead");
    await trimVideo(d, { profileId: PID, mediaId: MID, start: 0, end: 2 });
    expect(await checked(d, PID)).toBe("in_sync");
  });

  it("a trimmed clip that is not on the page is in_sync", async () => {
    const d = await liveClip(false);
    await trimVideo(d, { profileId: PID, mediaId: MID, start: 0, end: 1 });
    expect(await checked(d, PID)).toBe("in_sync");
  });
});

describe("checkSync — stored data that fails its schema", () => {
  it("a corrupt draft on a cat that is not live is not_live, with nothing logged", async () => {
    const d = deps();
    await d.profileStore.writeDraft(
      PID,
      { ...READY, name: 42 },
      { name: "x", line: "", thumbnail: null, updatedAt: READY.updatedAt },
    );
    expect(await checked(d, PID)).toBe("not_live");
    expect(d.logger.entries).toEqual([]);
  });

  it("a live copy that fails its schema is unknown, with one warn naming paths only", async () => {
    const d = deps();
    await publishAndCheck(d, READY);
    const live = await d.profileStore.readPublished(PID);
    await d.profileStore.writePublished(PID, { ...(live as object), slug: "SECRET VALUE" });
    expect(await checked(d, PID)).toBe("unknown");
    const warns = d.logger.entries.filter((e) => e.level === "warn");
    expect(warns).toHaveLength(1);
    expect(warns[0]?.fields).toEqual({ pid: PID, paths: "slug" });
    expect(JSON.stringify(warns)).not.toContain("SECRET VALUE");
  });

  it("a draft that fails its schema is unknown", async () => {
    const d = deps();
    await publishAndCheck(d, READY);
    await d.profileStore.writeDraft(
      PID,
      { ...READY, name: 42 },
      { name: "x", line: "", thumbnail: null, updatedAt: READY.updatedAt },
    );
    expect(await checked(d, PID)).toBe("unknown");
    expect(d.logger.entries.filter((e) => e.level === "warn")).toHaveLength(1);
  });
});

describe("checkSync — a store outage is an outage, not an answer", () => {
  const OUTAGE = new Error("store is down");

  async function live() {
    const d = deps();
    await publishAndCheck(d, READY);
    return d;
  }

  it("rejects when readDraft throws", async () => {
    const d = await live();
    const spies = spyOnWrites(d);
    vi.spyOn(d.profileStore, "readDraft").mockRejectedValue(OUTAGE);
    await expect(checkSync(d, PID)).rejects.toBe(OUTAGE);
    expectNoWrites(spies);
  });

  it("rejects when readPublished throws", async () => {
    const d = await live();
    const spies = spyOnWrites(d);
    vi.spyOn(d.profileStore, "readPublished").mockRejectedValue(OUTAGE);
    await expect(checkSync(d, PID)).rejects.toBe(OUTAGE);
    expectNoWrites(spies);
  });

  it("rejects when listMedia throws", async () => {
    const d = await live();
    const spies = spyOnWrites(d);
    vi.spyOn(d.mediaStore, "listMedia").mockRejectedValue(OUTAGE);
    await expect(checkSync(d, PID)).rejects.toBe(OUTAGE);
    expectNoWrites(spies);
  });

  it("rejects when readAsset throws", async () => {
    const d = await live();
    const spies = spyOnWrites(d);
    vi.spyOn(d.mediaStore, "readAsset").mockRejectedValue(OUTAGE);
    await expect(checkSync(d, PID)).rejects.toBe(OUTAGE);
    expectNoWrites(spies);
  });
});

describe("judgeLive", () => {
  it("answers not_live when there is no live page", async () => {
    const d = deps();
    expect(judgeLive(d, READY, [PHOTO], null)).toBe("not_live");
  });

  it("answers what checkSync answers over the same data", async () => {
    const d = deps();
    await publishAndCheck(d, READY);
    const live = loadPublished(await d.profileStore.readPublished(PID));
    expect(judgeLive(d, READY, [PHOTO], live)).toBe("in_sync");
    expect(judgeLive(d, { ...READY, name: "Lottie" }, [PHOTO], live)).toBe("ahead");
    await writeDraft(d, { ...READY, name: "Lottie" });
    expect(await checked(d, PID)).toBe("ahead");
  });
});

describe("checkAllSync (T047)", () => {
  const OUTAGE = new Error("store is down");

  function cat(n: number): ProfileDocument {
    return document({
      id: `cat${"abcdefghijklmnop"[n]}${"qqqq"}`.padEnd(8, "q"),
      age: "3 years",
      sex: "female",
      blocks: [hero(), bio("She purrs at the kettle.")],
    });
  }

  /** Seeds `count` cats and publishes each; every cat shares the one photo record set. */
  async function liveCats(d: Deps, count: number) {
    const docs = Array.from({ length: count }, (_, n) => cat(n));
    for (const doc of docs) {
      await seed(d, doc);
      await publish(d, { profileId: doc.id });
    }
    return docs;
  }

  const pause = () => new Promise((resolve) => setTimeout(resolve, 5));

  it("judges and returns only live cats: no key for a draft or an archived cat", async () => {
    const d = deps();
    const [a, b, c, e] = await liveCats(d, 4);
    await archive(d, { profileId: e!.id });
    await seed(d, cat(10));
    await writeDraft(d, { ...b!, name: "Lottie" });
    const spies = spyOnWrites(d);
    const result = await checkAllSync(d);
    expect(result).toEqual({ [a!.id]: "in_sync", [b!.id]: "ahead", [c!.id]: "in_sync" });
    expectNoWrites(spies);
  });

  /** Wraps every per-cat read so `onRead(pid)` runs first; the wrapped read then waits `gate`. */
  function wrapReads(d: Deps, onRead: (pid: string) => Promise<void>) {
    const wrap = <T extends object>(store: T, method: keyof T) => {
      const original = (store[method] as (...args: string[]) => Promise<unknown>).bind(store);
      vi.spyOn(store, method as never).mockImplementation((async (
        pid: string,
        ...rest: string[]
      ) => {
        await onRead(pid);
        return original(pid, ...rest);
      }) as never);
    };
    wrap(d.profileStore, "readDraft");
    wrap(d.profileStore, "readPublished");
    wrap(d.mediaStore, "listMedia");
    wrap(d.mediaStore, "readAsset");
  }

  it("never has more than 6 cats in flight across all their reads, and does use all 6", async () => {
    const d = deps();
    const docs = await liveCats(d, 14);
    // Calibrate: how many reads one cat's whole check makes.
    let perCat = 0;
    wrapReads(d, async () => void (perCat += 1));
    const rows = await d.profileStore.list();
    vi.spyOn(d.profileStore, "list").mockResolvedValue(rows.slice(0, 1));
    await checkAllSync(d);
    vi.restoreAllMocks();
    expect(perCat).toBeGreaterThan(3);
    const reads = new Map<string, number>();
    let peak = 0;
    wrapReads(d, async (pid) => {
      reads.set(pid, (reads.get(pid) ?? 0) + 1);
      const active = [...reads.values()].filter((n) => n < perCat).length;
      peak = Math.max(peak, active);
      await pause();
    });
    const result = await checkAllSync(d);
    expect(Object.keys(result)).toHaveLength(docs.length);
    expect(peak).toBe(6);
  });

  it("a cat with a corrupt document is unknown while the others are answered", async () => {
    const d = deps();
    const [a, b, c] = await liveCats(d, 3);
    await d.profileStore.writeDraft(
      b!.id,
      { ...b!, name: 42 },
      { name: "x", line: "", thumbnail: null, updatedAt: b!.updatedAt },
    );
    expect(await checkAllSync(d)).toEqual({
      [a!.id]: "in_sync",
      [b!.id]: "unknown",
      [c!.id]: "in_sync",
    });
  });

  it("a store that throws for one cat rejects the whole call and starts no further cat", async () => {
    const d = deps();
    const docs = await liveCats(d, 14);
    const readDraft = d.profileStore.readDraft.bind(d.profileStore);
    const started: string[] = [];
    const running: Promise<unknown>[] = [];
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    vi.spyOn(d.profileStore, "readDraft").mockImplementation(async (pid) => {
      started.push(pid);
      if (pid === docs[0]!.id) throw OUTAGE;
      const run = gate.then(() => readDraft(pid));
      running.push(run);
      return run;
    });
    const spies = spyOnWrites(d);
    await expect(checkAllSync(d)).rejects.toBe(OUTAGE);
    release();
    await Promise.all(running);
    await new Promise((resolve) => setImmediate(resolve));
    expect(started).toHaveLength(6);
    expectNoWrites(spies);
  });

  it("list() failing rejects", async () => {
    const d = deps();
    vi.spyOn(d.profileStore, "list").mockRejectedValue(OUTAGE);
    await expect(checkAllSync(d)).rejects.toBe(OUTAGE);
  });

  it("an already-aborted signal starts no cat and rejects", async () => {
    const d = deps();
    await liveCats(d, 3);
    const readDraft = vi.spyOn(d.profileStore, "readDraft");
    const reason = new Error("gone");
    await expect(checkAllSync(d, AbortSignal.abort(reason))).rejects.toBe(reason);
    expect(readDraft).not.toHaveBeenCalled();
  });

  it("aborting mid-way stops new cats from starting and rejects, never a partial answer", async () => {
    const d = deps();
    await liveCats(d, 14);
    const controller = new AbortController();
    const readDraft = d.profileStore.readDraft.bind(d.profileStore);
    const started: string[] = [];
    vi.spyOn(d.profileStore, "readDraft").mockImplementation(async (pid) => {
      started.push(pid);
      if (started.length === 3) controller.abort();
      await pause();
      return readDraft(pid);
    });
    await expect(checkAllSync(d, controller.signal)).rejects.toBeDefined();
    expect(started).toHaveLength(3);
  });

  it("leaves out a cat whose draft vanished after the listing; the others are answered", async () => {
    const d = deps();
    const [a, b, c] = await liveCats(d, 3);
    const readDraft = d.profileStore.readDraft.bind(d.profileStore);
    vi.spyOn(d.profileStore, "readDraft").mockImplementation(async (pid) =>
      pid === b!.id ? null : readDraft(pid),
    );
    expect(await checkAllSync(d)).toEqual({ [a!.id]: "in_sync", [c!.id]: "in_sync" });
  });

  it("leaves out a cat that stopped being live after the listing (a race with unpublish)", async () => {
    const d = deps();
    const [a] = await liveCats(d, 1);
    await seed(d, cat(5));
    const rows = await d.profileStore.list();
    vi.spyOn(d.profileStore, "list").mockResolvedValue(
      rows.map((row) => ({ ...row, state: "live" as const })),
    );
    expect(await checkAllSync(d)).toEqual({ [a!.id]: "in_sync" });
  });
});
