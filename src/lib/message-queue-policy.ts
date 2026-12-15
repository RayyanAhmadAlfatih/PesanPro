export const MESSAGE_MAX_ATTEMPTS = 8;

export function calculateMessageRetryDelay(attempt: number, random = Math.random): number {
  const normalizedAttempt = Math.max(1, Math.floor(attempt));
  // 30s, 1m, 2m, 4m, 8m, then capped at 10m. Across 8 attempts a transient
  // failure (device offline, rate limit) keeps retrying for ~35 minutes
  // instead of giving up after ~30 seconds.
  const baseMs = Math.min(10 * 60_000, 30_000 * (2 ** (normalizedAttempt - 1)));
  const jitter = Math.floor(baseMs * 0.2 * Math.max(0, Math.min(1, random())));
  return baseMs + jitter;
}
