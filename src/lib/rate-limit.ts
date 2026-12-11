interface BucketEntry {
  timestamps: number[];
}

const globalRateLimit = globalThis as unknown as {
  __rateLimitBuckets?: Map<string, BucketEntry>;
};

const buckets =
  globalRateLimit.__rateLimitBuckets ?? new Map<string, BucketEntry>();
if (!globalRateLimit.__rateLimitBuckets) {
  globalRateLimit.__rateLimitBuckets = buckets;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
): RateLimitResult {
  const now = Date.now();
  const windowStart = now - windowMs;
  const entry = buckets.get(key) ?? { timestamps: [] };
  const active = entry.timestamps.filter((t) => t > windowStart);

  if (active.length >= limit) {
    const oldest = active[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + windowMs - now) / 1000),
    );
    buckets.set(key, { timestamps: active });
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  active.push(now);
  buckets.set(key, { timestamps: active });

  // Opportunistic prune when map grows large
  if (buckets.size > 2000) {
    for (const [k, b] of buckets.entries()) {
      const fresh = b.timestamps.filter((t) => t > windowStart);
      if (fresh.length === 0) buckets.delete(k);
    }
  }

  return {
    allowed: true,
    remaining: Math.max(0, limit - active.length),
    retryAfterSeconds: 0,
  };
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return (
    request.headers.get("x-nf-client-connection-ip") ||
    request.headers.get("x-real-ip") ||
    "127.0.0.1"
  );
}

export function resetRateLimit(keyPrefix?: string): void {
  if (!keyPrefix) {
    buckets.clear();
    return;
  }
  for (const key of buckets.keys()) {
    if (key.startsWith(keyPrefix)) {
      buckets.delete(key);
    }
  }
}
