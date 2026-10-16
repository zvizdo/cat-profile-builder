import { describe, expect, it } from "vitest";
import {
  SyncCheckSchema,
  SyncListResponseSchema,
  SyncResponseSchema,
  SyncStateSchema,
} from "@/core/profile/sync-state";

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
