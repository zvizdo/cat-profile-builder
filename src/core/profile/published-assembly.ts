import { parseOrThrow } from "../errors";
import {
  PublishedDocumentSchema,
  type MediaId,
  type ProfileDocument,
  type PublishedDocument,
  type ResolvedMedia,
} from "./schema";
import { slugify } from "./slug";

/**
 * Builds the published page from a draft: the draft plus `publishedAt`, the slug of its
 * current name and the media manifest, validated as a whole. Shared by `publish` (which
 * writes the result) and the draft-ahead check (which compares it), so both always agree on
 * what a republish would produce. Throws a `ProfileInvalidError` when the result fails
 * `PublishedDocumentSchema`; never mutates its inputs.
 */
export function buildPublished(
  doc: ProfileDocument,
  media: Record<MediaId, ResolvedMedia>,
  publishedAt: string,
): PublishedDocument {
  return parseOrThrow(PublishedDocumentSchema, {
    ...doc,
    publishedAt,
    slug: slugify(doc.name),
    media,
  });
}
