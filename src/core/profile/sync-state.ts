import { z } from "zod";
import { ProfileInvalidError, RefusedError } from "../errors";
import { resolveManifest, type PublicUrls } from "../media/manifest";
import { type MediaAsset } from "../media/schema";
import { buildPublished } from "./published-assembly";
import {
  ProfileIdSchema,
  type ProfileDocument,
  type PublishedDocument,
  type ResolvedMedia,
} from "./schema";

// Wire types of the draft-ahead indicator (specs/003-draft-ahead-indicator/data-model.md).
// Nothing here is stored: these shapes exist only in memory and on the wire.

/** The three-state result for a live cat: republishing would change nothing, something, or we cannot tell. */
export const SyncStateSchema = z.enum(["in_sync", "ahead", "unknown"]);

/** See {@link SyncStateSchema}. */
export type SyncState = z.infer<typeof SyncStateSchema>;

/** What the adapter and the single-cat endpoint answer: a {@link SyncState}, or `not_live` for a draft or archived cat. */
export const SyncCheckSchema = z.enum([...SyncStateSchema.options, "not_live"]);

/** See {@link SyncCheckSchema}. */
export type SyncCheck = z.infer<typeof SyncCheckSchema>;

/** The single-cat sync endpoint's answer, validated on both sides. */
export const SyncResponseSchema = z.strictObject({ sync: SyncCheckSchema });

/** The list sync endpoint's answer: one {@link SyncState} per live cat, keyed by profile id. */
export const SyncListResponseSchema = z.strictObject({
  states: z.record(ProfileIdSchema, SyncStateSchema),
});

/** What {@link judgeSync} needs: the draft, its media records, the live page and the URL maker. */
export interface JudgeSyncInput {
  readonly draft: ProfileDocument;
  readonly assets: readonly MediaAsset[];
  readonly live: PublishedDocument;
  readonly urls: PublicUrls;
}

/**
 * Whether republishing now would change the live page. Pure: reads nothing, writes nothing,
 * mutates nothing. Compares the content of the draft with the live page (leaving out the
 * bookkeeping keys `updatedAt`, `publishedAt` and `slug`); when content is equal, builds the
 * page a publish would write and compares its media manifest by file identity.
 */
export function judgeSync(input: JudgeSyncInput): SyncState {
  const { draft, live } = input;
  if (!sameJson(contentOfDraft(draft), contentOfLive(live))) return "ahead";
  const built = tryBuild(input);
  if (built === null) return "unknown";
  return sameJson(byFileIdentity(built.media), byFileIdentity(live.media)) ? "in_sync" : "ahead";
}

/**
 * The page a publish would write, or `null` when publish would refuse or fail validation
 * (`RefusedError`, `ProfileInvalidError`). Any other error is not caught: it is a bug or an
 * outage, not an answer.
 */
function tryBuild({ draft, assets, urls, live }: JudgeSyncInput): PublishedDocument | null {
  try {
    return buildPublished(draft, resolveManifest(draft, assets, urls), live.publishedAt);
  } catch (error) {
    if (error instanceof RefusedError || error instanceof ProfileInvalidError) return null;
    throw error;
  }
}

/** The manifest with each `src` and `poster` reduced to {@link fileKey}, so only the file counts. */
function byFileIdentity(media: Record<string, ResolvedMedia>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(media).map(([id, entry]) => [
      id,
      {
        ...entry,
        src: fileKey(entry.src),
        poster: entry.poster === undefined ? undefined : fileKey(entry.poster),
      },
    ]),
  );
}

/**
 * The identity of a derived file: the path from `/profiles/` on, so a legacy absolute `https:`
 * URL and the same-origin `/media/profiles/...` path of one file are equal. A URL without that
 * segment is kept whole.
 */
function fileKey(url: string): string {
  const at = url.indexOf("/profiles/");
  return at === -1 ? url : url.slice(at);
}

function contentOfDraft(draft: ProfileDocument): Record<string, unknown> {
  return omit(draft, ["updatedAt"]);
}

function contentOfLive(live: PublishedDocument): Record<string, unknown> {
  return omit(live, ["updatedAt", "publishedAt", "slug", "media"]);
}

function omit(value: object, keys: readonly string[]): Record<string, unknown> {
  return Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key)));
}

/**
 * Structural equality on parsed JSON values: object keys in any order, arrays in order, and a
 * key whose value is `undefined` the same as a missing key.
 */
function sameJson(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) || Array.isArray(b)) return sameArray(a, b);
  if (isRecord(a) && isRecord(b)) return sameRecord(a, b);
  return Object.is(a, b);
}

function sameArray(a: unknown, b: unknown): boolean {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  return a.every((item, index) => sameJson(item, b[index]));
}

function sameRecord(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  const keys = new Set([...definedKeys(a), ...definedKeys(b)]);
  for (const key of keys) {
    if (!sameJson(a[key], b[key])) return false;
  }
  return true;
}

function definedKeys(value: Record<string, unknown>): string[] {
  return Object.keys(value).filter((key) => value[key] !== undefined);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
