import { z } from "zod";
import { ProfileIdSchema } from "./schema";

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
