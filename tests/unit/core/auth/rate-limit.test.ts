import { describe, expect, it } from "vitest";
import { createSignInRateLimiter } from "@/core/auth/rate-limit";

const SEC = 1_000;
const MIN = 60_000;
const T0 = 1_700_000_000_000;

describe("createSignInRateLimiter", () => {
  it("allows attempts below the threshold and locks out exponentially from failure 5", () => {
    const limiter = createSignInRateLimiter();
    for (let i = 0; i < 4; i++) {
      expect(limiter.check("1.2.3.4", T0 + i * SEC)).toEqual({ blocked: false });
      limiter.recordFailure("1.2.3.4", T0 + i * SEC);
    }
    expect(limiter.check("1.2.3.4", T0 + 4 * SEC)).toEqual({ blocked: false });

    // 5th failure triggers 30s base lockout
    limiter.recordFailure("1.2.3.4", T0 + 4 * SEC);
    expect(limiter.check("1.2.3.4", T0 + 4 * SEC + 1)).toEqual({
      blocked: true,
      retryAfterMs: 30 * SEC - 1,
    });
    // Another IP is unaffected
    expect(limiter.check("5.6.7.8", T0 + 5 * SEC)).toEqual({ blocked: false });

    // After 30s lockout expires, 6th failure triggers 60s lockout (2x)
    const afterFirst = T0 + 4 * SEC + 30 * SEC;
    expect(limiter.check("1.2.3.4", afterFirst)).toEqual({ blocked: false });
    limiter.recordFailure("1.2.3.4", afterFirst);
    expect(limiter.check("1.2.3.4", afterFirst + 100)).toEqual({
      blocked: true,
      retryAfterMs: 60 * SEC - 100,
    });
  });

  it("caps exponential lockout at maxLockoutMs", () => {
    const limiter = createSignInRateLimiter({
      maxFailures: 2,
      baseLockoutMs: 10 * SEC,
      maxLockoutMs: 30 * SEC,
    });
    limiter.recordFailure("ip", T0);
    limiter.recordFailure("ip", T0 + 1); // 10s
    limiter.recordFailure("ip", T0 + 2); // 20s
    limiter.recordFailure("ip", T0 + 3); // 40s -> capped at 30s
    expect(limiter.check("ip", T0 + 3)).toEqual({ blocked: true, retryAfterMs: 30 * SEC });
  });

  it("slides failures out of the window once expired", () => {
    const limiter = createSignInRateLimiter({ windowMs: 15 * MIN });
    for (let i = 0; i < 4; i++) limiter.recordFailure("1.2.3.4", T0 + i * SEC);
    // Past the 15-minute window: old failures expire and key is pruned
    const later = T0 + 16 * MIN;
    expect(limiter.check("1.2.3.4", later)).toEqual({ blocked: false });
    limiter.recordFailure("1.2.3.4", later);
    expect(limiter.check("1.2.3.4", later + 1)).toEqual({ blocked: false });
  });

  it("clears per-key failures on success and resets all state on reset()", () => {
    const limiter = createSignInRateLimiter();
    for (let i = 0; i < 4; i++) limiter.recordFailure("1.2.3.4", T0 + i * SEC);
    limiter.recordSuccess("1.2.3.4");
    limiter.recordFailure("1.2.3.4", T0 + 10 * SEC);
    expect(limiter.check("1.2.3.4", T0 + 11 * SEC)).toEqual({ blocked: false });

    for (let i = 0; i < 5; i++) limiter.recordFailure("1.2.3.4", T0 + 20 * SEC + i);
    expect(limiter.check("1.2.3.4", T0 + 21 * SEC).blocked).toBe(true);
    limiter.reset();
    expect(limiter.check("1.2.3.4", T0 + 21 * SEC)).toEqual({ blocked: false });
  });

  it("enforces a global threshold even when client keys rotate", () => {
    const limiter = createSignInRateLimiter({
      maxFailures: 5,
      globalMaxFailures: 3,
      baseLockoutMs: 30 * SEC,
    });
    limiter.recordFailure("ip-1", T0);
    limiter.recordFailure("ip-2", T0 + 100);
    limiter.recordFailure("ip-3", T0 + 200);
    expect(limiter.check("ip-4", T0 + 300)).toEqual({
      blocked: true,
      retryAfterMs: 30 * SEC - 100,
    });
  });

  it("evicts expired and oldest entries when maxKeys is reached", () => {
    const limiter = createSignInRateLimiter({ maxKeys: 2, windowMs: 10 * SEC, maxFailures: 2 });
    limiter.recordFailure("k1", T0);
    limiter.recordFailure("k2", T0 + 1000);
    // Still within window: adding k3 evicts oldest (k1)
    limiter.recordFailure("k3", T0 + 2000);
    // k1 was evicted so a single new failure does not lock it out
    limiter.recordFailure("k1", T0 + 3000);
    expect(limiter.check("k1", T0 + 3001)).toEqual({ blocked: false });

    // After window passes, expired keys are pruned before inserting new keys
    limiter.recordFailure("k4", T0 + 20 * SEC);
    expect(limiter.check("k4", T0 + 20 * SEC + 1)).toEqual({ blocked: false });
  });
});
