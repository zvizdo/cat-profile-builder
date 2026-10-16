import { describe, expect, it } from "vitest";
import { ProfileInvalidError } from "@/core/errors";
import { buildPublished } from "@/core/profile/published-assembly";
import { PublishedDocumentSchema, type MediaId, type ResolvedMedia } from "@/core/profile/schema";
import { slugify } from "@/core/profile/slug";
import { bio, document, hero, video } from "./builders";

const PUBLISHED_AT = "2026-09-11T09:00:00.000Z";

function entry(kind: "photo" | "video" = "photo"): ResolvedMedia {
  return {
    kind,
    src: `/media/profiles/kx3f7q2m/media/media2aa/${kind === "photo" ? "clean.0123456789.jpg" : "web.0123456789.mp4"}`,
    alt: "Charlotte on the sill.",
    focal: { x: 50, y: 50 },
    width: 800,
    height: 600,
  };
}

describe("buildPublished", () => {
  it("returns the draft plus publishedAt, the slug of the name and the manifest", () => {
    const doc = document({ name: "Charlotte O'Neil" });
    const media: Record<MediaId, ResolvedMedia> = { media2aa: entry() };
    const result = buildPublished(doc, media, PUBLISHED_AT);
    expect(result).toEqual({
      ...doc,
      publishedAt: PUBLISHED_AT,
      slug: slugify(doc.name),
      media,
    });
    expect(PublishedDocumentSchema.safeParse(result).success).toBe(true);
  });

  it("accepts a media key that no block needs", () => {
    const doc = document({ blocks: [hero(null), bio()] });
    const result = buildPublished(doc, { media2aa: entry() }, PUBLISHED_AT);
    expect(Object.keys(result.media)).toEqual(["media2aa"]);
  });

  it("throws ProfileInvalidError when a block names a media id missing from the manifest", () => {
    const doc = document({ blocks: [hero("media2aa"), bio()] });
    expect(() => buildPublished(doc, {}, PUBLISHED_AT)).toThrow(ProfileInvalidError);
  });

  it("throws ProfileInvalidError when a video section points at a photo entry", () => {
    const doc = document({ blocks: [hero(null), video("media2aa")] });
    expect(() => buildPublished(doc, { media2aa: entry("photo") }, PUBLISHED_AT)).toThrow(
      ProfileInvalidError,
    );
  });

  it("throws ProfileInvalidError for a publishedAt that is not a date", () => {
    expect(() => buildPublished(document({ blocks: [bio()] }), {}, "yesterday")).toThrow(
      ProfileInvalidError,
    );
  });

  it("does not mutate the draft or the manifest", () => {
    const doc = document();
    const media: Record<MediaId, ResolvedMedia> = { media2aa: entry() };
    const docBefore = structuredClone(doc);
    const mediaBefore = structuredClone(media);
    buildPublished(doc, media, PUBLISHED_AT);
    expect(doc).toEqual(docBefore);
    expect(media).toEqual(mediaBefore);
  });
});
