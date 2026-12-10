// In-memory sliding-window rate limiter with exponential lockout for sign-in attempts.
// Pure and framework-free so it lives in `src/core/` and is deterministically testable
// with an injected clock.

/** Outcome of checking whether a sign-in attempt may proceed. */
export type RateLimitCheck = { blocked: false } | { blocked: true; retryAfterMs: number };

/** Configuration for {@link createSignInRateLimiter}. */
export interface SignInRateLimiterOptions {
  /** Sliding window over which failed attempts accumulate (default: 15 minutes). */
  windowMs?: number;
  /** Per-key failure count in the window that triggers lockout (default: 5). */
  maxFailures?: number;
  /** Global failure count across all keys that triggers lockout (default: 20). */
  globalMaxFailures?: number;
  /** Initial lockout duration upon reaching the threshold (default: 30 seconds). */
  baseLockoutMs?: number;
  /** Upper bound on exponential lockout duration (default: 15 minutes). */
  maxLockoutMs?: number;
  /** Maximum distinct client keys kept in memory before evicting stale entries. */
  maxKeys?: number;
}

/** Tracks failed sign-in attempts per client key and globally. */
export interface SignInRateLimiter {
  check(key: string, nowMs: number): RateLimitCheck;
  recordFailure(key: string, nowMs: number): void;
  recordSuccess(key: string): void;
  reset(): void;
}

interface Bucket {
  failures: number[];
  lockedUntil: number;
}

interface LimiterPolicy {
  windowMs: number;
  threshold: number;
  baseLockoutMs: number;
  maxLockoutMs: number;
}

const DEFAULT_WINDOW_MS = 15 * 60_000;
const DEFAULT_MAX_FAILURES = 5;
const DEFAULT_GLOBAL_MAX_FAILURES = 20;
const DEFAULT_BASE_LOCKOUT_MS = 30_000;
const DEFAULT_MAX_LOCKOUT_MS = 15 * 60_000;
const DEFAULT_MAX_KEYS = 1000;

function prune(bucket: Bucket, nowMs: number, windowMs: number): void {
  const cutoff = nowMs - windowMs;
  bucket.failures = bucket.failures.filter((ts) => ts > cutoff);
  if (bucket.lockedUntil <= nowMs) {
    bucket.lockedUntil = 0;
  }
}

function recordInBucket(bucket: Bucket, nowMs: number, policy: LimiterPolicy): void {
  prune(bucket, nowMs, policy.windowMs);
  bucket.failures.push(nowMs);
  if (bucket.failures.length >= policy.threshold) {
    const excess = bucket.failures.length - policy.threshold;
    const lockoutMs = Math.min(policy.maxLockoutMs, policy.baseLockoutMs * 2 ** excess);
    bucket.lockedUntil = Math.max(bucket.lockedUntil, nowMs + lockoutMs);
  }
}

function evictIfNeeded(
  entries: Map<string, Bucket>,
  nowMs: number,
  windowMs: number,
  maxKeys: number,
): void {
  if (entries.size < maxKeys) return;
  for (const [k, bucket] of entries) {
    prune(bucket, nowMs, windowMs);
    if (bucket.failures.length === 0 && bucket.lockedUntil === 0) {
      entries.delete(k);
    }
  }
  while (entries.size >= maxKeys) {
    const oldest = entries.keys().next().value;
    if (oldest === undefined) break;
    entries.delete(oldest);
  }
}

function resolveConfig(options: SignInRateLimiterOptions) {
  const windowMs = options.windowMs ?? DEFAULT_WINDOW_MS;
  const baseLockoutMs = options.baseLockoutMs ?? DEFAULT_BASE_LOCKOUT_MS;
  const maxLockoutMs = options.maxLockoutMs ?? DEFAULT_MAX_LOCKOUT_MS;
  const maxKeys = options.maxKeys ?? DEFAULT_MAX_KEYS;
  const keyPolicy: LimiterPolicy = {
    windowMs,
    threshold: options.maxFailures ?? DEFAULT_MAX_FAILURES,
    baseLockoutMs,
    maxLockoutMs,
  };
  const globalPolicy: LimiterPolicy = {
    windowMs,
    threshold: options.globalMaxFailures ?? DEFAULT_GLOBAL_MAX_FAILURES,
    baseLockoutMs,
    maxLockoutMs,
  };
  return { windowMs, maxKeys, keyPolicy, globalPolicy };
}

/**
 * Creates a sliding-window sign-in rate limiter with exponential lockout. Tracks both
 * per-key (client IP) and global failures so IP rotation cannot bypass brute-force protection.
 */
export function createSignInRateLimiter(options: SignInRateLimiterOptions = {}): SignInRateLimiter {
  const { windowMs, maxKeys, keyPolicy, globalPolicy } = resolveConfig(options);
  const entries = new Map<string, Bucket>();
  const globalBucket: Bucket = { failures: [], lockedUntil: 0 };

  return {
    check(key: string, nowMs: number): RateLimitCheck {
      prune(globalBucket, nowMs, windowMs);
      const entry = entries.get(key);
      if (entry !== undefined) {
        prune(entry, nowMs, windowMs);
        if (entry.failures.length === 0 && entry.lockedUntil === 0) entries.delete(key);
      }
      const lockedUntil = Math.max(globalBucket.lockedUntil, entry?.lockedUntil ?? 0);
      return lockedUntil > nowMs
        ? { blocked: true, retryAfterMs: lockedUntil - nowMs }
        : { blocked: false };
    },
    recordFailure(key: string, nowMs: number): void {
      let entry = entries.get(key);
      if (entry === undefined) {
        evictIfNeeded(entries, nowMs, windowMs, maxKeys);
        entry = { failures: [], lockedUntil: 0 };
        entries.set(key, entry);
      }
      recordInBucket(entry, nowMs, keyPolicy);
      recordInBucket(globalBucket, nowMs, globalPolicy);
    },
    recordSuccess(key: string): void {
      entries.delete(key);
    },
    reset(): void {
      entries.clear();
      globalBucket.failures = [];
      globalBucket.lockedUntil = 0;
    },
  };
}
