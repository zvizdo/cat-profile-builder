import { describe, expect, it } from "vitest";
import { resolveManifest, type PublicUrls } from "@/core/media/manifest";
import { type MediaAsset } from "@/core/media/schema";
import { buildPublished } from "@/core/profile/published-assembly";
import {
  type Block,
  type ProfileDocument,
  type PublishedDocument,
  type ResolvedMedia,
} from "@/core/profile/schema";
import {
  judgeSync,
  SyncCheckSchema,
  SyncListResponseSchema,
  SyncResponseSchema,
  SyncStateSchema,
} from "@/core/profile/sync-state";
import { photoAsset, PHOTO_ID, videoAsset, VIDEO_ID } from "../media/builders";
import { bio, document, hero, photo, video } from "./builders";

describe("SyncStateSchema", () => {
  it("accepts exactly in_sync, ahead and unknown", () => {
    for (const value of ["in_sync", "ahead", "unknown"]) {
      expect(SyncStateSchema.safeParse(value).success).toBe(true);
    }
    expect(SyncStateSchema.options).toEqual(["in_sync", "ahead", "unknown"]);
  });

  it("refuses not_live", () => {
    expect(SyncStateSchema.safeParse("not_live").success).toBe(false);
  });
});

describe("SyncCheckSchema", () => {
  it("accepts the three states plus not_live", () => {
    for (const value of ["in_sync", "ahead", "unknown", "not_live"]) {
      expect(SyncCheckSchema.safeParse(value).success).toBe(true);
    }
  });

  it("refuses anything else", () => {
    expect(SyncCheckSchema.safeParse("live").success).toBe(false);
  });
});

describe("SyncResponseSchema", () => {
  it("accepts { sync } with a valid check", () => {
    expect(SyncResponseSchema.parse({ sync: "not_live" })).toEqual({ sync: "not_live" });
  });

  it("refuses an extra key, a missing sync and a bad value", () => {
    expect(SyncResponseSchema.safeParse({ sync: "ahead", extra: 1 }).success).toBe(false);
    expect(SyncResponseSchema.safeParse({}).success).toBe(false);
    expect(SyncResponseSchema.safeParse({ sync: "live" }).success).toBe(false);
  });
});

describe("SyncListResponseSchema", () => {
  it("accepts a map of profile ids to states, including an empty one", () => {
    const states = { kx3f7q2m: "ahead", abcdefgh: "in_sync" };
    expect(SyncListResponseSchema.parse({ states })).toEqual({ states });
    expect(SyncListResponseSchema.safeParse({ states: {} }).success).toBe(true);
  });

  it("refuses an extra key and a missing states", () => {
    expect(SyncListResponseSchema.safeParse({ states: {}, extra: 1 }).success).toBe(false);
    expect(SyncListResponseSchema.safeParse({}).success).toBe(false);
  });

  it("refuses keys that are not profile ids", () => {
    expect(SyncListResponseSchema.safeParse({ states: { x: "ahead" } }).success).toBe(false);
    expect(SyncListResponseSchema.safeParse({ states: { ABCDEFGH: "ahead" } }).success).toBe(false);
  });

  it("refuses not_live as a value", () => {
    expect(SyncListResponseSchema.safeParse({ states: { kx3f7q2m: "not_live" } }).success).toBe(
      false,
    );
  });
});

const PUBLISHED_AT = "2026-09-11T09:00:00.000Z";
const EXT = { clean: "jpg", web: "mp4", poster: "jpg" } as const;
const urls: PublicUrls = {
  publicUrl: (pid, mid, kind, rev) =>
    `/media/profiles/${pid}/media/${mid}/${kind}.${rev}.${EXT[kind]}`,
};

function draftDoc(overrides: Partial<ProfileDocument> = {}): ProfileDocument {
  return document({
    age: "3 years",
    sex: "female",
    tagline: "Window queen.",
    blocks: [hero(PHOTO_ID), bio("She likes sun."), photo(PHOTO_ID, "On the sill")],
    ...overrides,
  });
}

/** The live page a publish of `doc` with `assets` would have written. */
function liveOf(doc: ProfileDocument, assets: readonly MediaAsset[]): PublishedDocument {
  return buildPublished(doc, resolveManifest(doc, assets, urls), PUBLISHED_AT);
}

function judge(
  draft: ProfileDocument,
  assets: readonly MediaAsset[],
  live: PublishedDocument,
): string {
  return judgeSync({ draft, assets, live, urls });
}

describe("judgeSync: content and bookkeeping", () => {
  const assets = [photoAsset()];
  const base = draftDoc();
  const live = liveOf(base, assets);

  it("says in_sync for an unchanged draft", () => {
    expect(judge(base, assets, live)).toBe("in_sync");
  });

  it("ignores a later updatedAt (a save with no change)", () => {
    expect(judge({ ...base, updatedAt: "2026-10-01T00:00:00.000Z" }, assets, live)).toBe("in_sync");
  });

  it("ignores a different publishedAt", () => {
    const other = { ...live, publishedAt: "2026-01-01T00:00:00.000Z" };
    expect(judge(base, assets, other)).toBe("in_sync");
  });

  it("ignores a different slug", () => {
    expect(judge(base, assets, { ...live, slug: "another-slug" })).toBe("in_sync");
  });

  it("says in_sync after a change is undone back to what is live", () => {
    const changed = { ...base, name: "Lottie" };
    expect(judge(changed, assets, live)).toBe("ahead");
    expect(judge({ ...changed, name: base.name }, assets, live)).toBe("in_sync");
  });

  const edits: Array<[string, (doc: ProfileDocument) => ProfileDocument]> = [
    ["bio text", (d) => ({ ...d, blocks: swap(d.blocks, 1, bio("She likes shade.")) })],
    ["block order", (d) => ({ ...d, blocks: [d.blocks[0], d.blocks[2], d.blocks[1]] as Block[] })],
    ["an added block", (d) => ({ ...d, blocks: [...d.blocks, video(VIDEO_ID)] })],
    ["a removed block", (d) => ({ ...d, blocks: d.blocks.slice(0, 2) })],
    ["theme preset", (d) => ({ ...d, theme: { ...d.theme, preset: "night" } })],
    ["theme warmth", (d) => ({ ...d, theme: { ...d.theme, warmth: 0.6 } })],
    ["theme contrast", (d) => ({ ...d, theme: { ...d.theme, contrast: 0.7 } })],
    ["name", (d) => ({ ...d, name: "Lottie" })],
    ["age", (d) => ({ ...d, age: "4 years" })],
    ["sex", (d) => ({ ...d, sex: "male" })],
    ["tagline", (d) => ({ ...d, tagline: "Sun chaser." })],
    ["a caption", (d) => ({ ...d, blocks: swap(d.blocks, 2, photo(PHOTO_ID, "In the sun")) })],
  ];
  it.each(edits)("says ahead when %s changes", (_name, edit) => {
    expect(judge(edit(base), [photoAsset(), videoAsset()], live)).toBe("ahead");
  });

  it("does not mutate the draft, the live page or the assets", () => {
    const draftCopy = structuredClone(base);
    const liveCopy = structuredClone(live);
    const assetsCopy = structuredClone(assets);
    judge({ ...base, name: "Lottie" }, assets, live);
    judge(base, assets, live);
    expect(base).toEqual(draftCopy);
    expect(live).toEqual(liveCopy);
    expect(assets).toEqual(assetsCopy);
  });
});

function swap(blocks: Block[], at: number, block: Block): Block[] {
  return blocks.map((existing, index) =>
    index === at ? ({ ...block, id: existing.id } as Block) : existing,
  );
}

function entryOf(live: PublishedDocument, id: string): ResolvedMedia {
  const entry = live.media[id];
  if (entry === undefined) throw new Error(`no manifest entry ${id}`);
  return entry;
}

function withEntry(
  live: PublishedDocument,
  id: string,
  change: Partial<ResolvedMedia>,
): PublishedDocument {
  return { ...live, media: { ...live.media, [id]: { ...entryOf(live, id), ...change } } };
}

describe("judgeSync: equality edge cases", () => {
  const assets = [photoAsset(), videoAsset()];
  const base = draftDoc({ blocks: [hero(PHOTO_ID), bio("Hi."), video(VIDEO_ID)] });
  const live = liveOf(base, assets);

  it("ignores the order of keys in a manifest entry and in the manifest", () => {
    const reorder = (entry: object): object => Object.fromEntries(Object.entries(entry).reverse());
    const media = Object.fromEntries(
      Object.entries(live.media)
        .reverse()
        .map(([id, entry]) => [id, reorder(entry)]),
    );
    expect(judge(base, assets, { ...live, media } as PublishedDocument)).toBe("in_sync");
  });

  it("treats an undefined poster or durationSeconds like a missing one", () => {
    const photoLive = withEntry(live, PHOTO_ID, { poster: undefined, durationSeconds: undefined });
    expect(judge(base, assets, photoLive)).toBe("in_sync");
    const noPoster = [photoAsset(), videoAsset({ revisions: { web: "e5f6a7b8c9" } })];
    const noPosterLive = liveOf(base, noPoster);
    expect(judge(base, noPoster, withEntry(noPosterLive, VIDEO_ID, { poster: undefined }))).toBe(
      "in_sync",
    );
  });

  it("says ahead for an extra manifest key on the live side", () => {
    const extra = { ...live, media: { ...live.media, media2zz: entryOf(live, PHOTO_ID) } };
    expect(judge(base, assets, extra)).toBe("ahead");
  });

  it("says ahead for an extra key inside an entry on the built side", () => {
    const stripped = withEntry(live, VIDEO_ID, { durationSeconds: undefined, poster: undefined });
    expect(judge(base, assets, stripped)).toBe("ahead");
  });

  it("says ahead when the same blocks sit in another order inside a block", () => {
    const g = draftDoc({
      blocks: [
        hero(PHOTO_ID),
        { id: "blockaaaaaad", type: "gallery", mediaIds: [PHOTO_ID, VIDEO_ID] },
      ],
    });
    const gLive = liveOf(g, assets);
    const flipped = draftDoc({
      blocks: [
        hero(PHOTO_ID),
        { id: "blockaaaaaad", type: "gallery", mediaIds: [VIDEO_ID, PHOTO_ID] },
      ],
    });
    expect(judge(g, assets, gLive)).toBe("in_sync");
    expect(judge(flipped, assets, gLive)).toBe("ahead");
  });
});

describe("judgeSync: media", () => {
  const assets = [photoAsset(), videoAsset()];
  const base = draftDoc({ blocks: [hero(PHOTO_ID), bio("Hi."), video(VIDEO_ID)] });
  const live = liveOf(base, assets);

  it("says ahead when the focal point changed", () => {
    expect(judge(base, [photoAsset({ focal: { x: 20, y: 30 } }), videoAsset()], live)).toBe(
      "ahead",
    );
  });

  it("says ahead when the alt text changed", () => {
    const edited = photoAsset({ alt: { text: "A different description.", source: "volunteer" } });
    expect(judge(base, [edited, videoAsset()], live)).toBe("ahead");
  });

  it("says ahead when a video is trimmed (new web rev, new duration)", () => {
    const trimmed = videoAsset({
      durationSeconds: 6,
      revisions: { web: "ffffffffff", poster: "0123456789" },
    });
    expect(judge(base, [photoAsset(), trimmed], live)).toBe("ahead");
  });

  it("says ahead when a photo was enhanced (new clean rev)", () => {
    expect(
      judge(base, [photoAsset({ revisions: { clean: "0000000000" } }), videoAsset()], live),
    ).toBe("ahead");
  });

  it("says ahead when a block now names another photo", () => {
    const other = draftDoc({ blocks: [hero("media2az"), bio("Hi."), video(VIDEO_ID)] });
    const otherAssets = [photoAsset(), photoAsset({ id: "media2az" }), videoAsset()];
    expect(judge(other, otherAssets, live)).toBe("ahead");
  });

  it("says ahead when a poster appears", () => {
    const noPoster = [photoAsset(), videoAsset({ revisions: { web: "e5f6a7b8c9" } })];
    const before = liveOf(base, noPoster);
    expect(judge(base, noPoster, before)).toBe("in_sync");
    expect(judge(base, assets, before)).toBe("ahead");
  });

  it("says in_sync when a photo record is edited but no block uses it", () => {
    const unused = photoAsset({ id: "media2zz", focal: { x: 1, y: 1 } });
    expect(judge(base, [...assets, unused], live)).toBe("in_sync");
  });

  it("says in_sync when a photo is edited and then edited back to the live values", () => {
    const edited = photoAsset({ focal: { x: 20, y: 30 } });
    expect(judge(base, [edited, videoAsset()], live)).toBe("ahead");
    expect(judge(base, [photoAsset(), videoAsset()], live)).toBe("in_sync");
  });

  const legacy = (rev: string): string =>
    `https://cdn.example.com/profiles/kx3f7q2m/media/${PHOTO_ID}/clean.${rev}.jpg`;

  it("says in_sync for a legacy absolute URL naming the same file", () => {
    expect(judge(base, assets, withEntry(live, PHOTO_ID, { src: legacy("a1b2c3d4e5") }))).toBe(
      "in_sync",
    );
  });

  it("says ahead for a legacy absolute URL naming another rev", () => {
    expect(judge(base, assets, withEntry(live, PHOTO_ID, { src: legacy("9999999999") }))).toBe(
      "ahead",
    );
  });
});
