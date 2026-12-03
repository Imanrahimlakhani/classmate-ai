type Bucket = {
  count: number;
  resetAt: number;
};

const buckets = new Map<string, Bucket>();

export interface RateLimitOptions {
  windowMs?: number;
  max?: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
}

export function checkRateLimit(
  key: string,
  options: RateLimitOptions = {},
): RateLimitResult {
  const windowMs = options.windowMs ?? 60_000;
  const max = options.max ?? 30;
  const now = Date.now();

  const existing = buckets.get(key);
  if (!existing || now >= existing.resetAt) {
    const resetAt = now + windowMs;
    buckets.set(key, { count: 1, resetAt });
    return { allowed: true, remaining: max - 1, resetAt };
  }

  if (existing.count >= max) {
    return { allowed: false, remaining: 0, resetAt: existing.resetAt };
  }

  existing.count += 1;
  buckets.set(key, existing);
  return {
    allowed: true,
    remaining: max - existing.count,
    resetAt: existing.resetAt,
  };
}

export function rateLimitByUidOrIp(
  uid: string | undefined,
  ip: string | undefined,
  options?: RateLimitOptions,
): RateLimitResult {
  const key = uid ? `uid:${uid}` : `ip:${ip ?? "unknown"}`;
  return checkRateLimit(key, options);
}

/** @deprecated Use checkRateLimit / rateLimitByUidOrIp */
export function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
): { ok: boolean; remaining: number; retryAfterMs: number } {
  const result = checkRateLimit(key, { max: limit, windowMs });
  return {
    ok: result.allowed,
    remaining: result.remaining,
    retryAfterMs: result.allowed ? 0 : Math.max(0, result.resetAt - Date.now()),
  };
}