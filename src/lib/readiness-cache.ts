import { collectReadinessSnapshot } from "@/lib/operations";

export const READINESS_CACHE_MS = 5_000;

type ReadinessResult =
  | { snapshot: Awaited<ReturnType<typeof collectReadinessSnapshot>> }
  | { error: true };

let cached: { result: ReadinessResult; expiresAt: number } | null = null;
let pending: Promise<ReadinessResult> | null = null;

export async function readReadinessResult(): Promise<ReadinessResult> {
  const now = Date.now();
  if (cached && cached.expiresAt > now) return cached.result;
  if (pending) return pending;

  pending = (async (): Promise<ReadinessResult> => {
    try {
      return { snapshot: await collectReadinessSnapshot() };
    } catch {
      return { error: true };
    }
  })().then((result) => {
    cached = { result, expiresAt: Date.now() + READINESS_CACHE_MS };
    return result;
  }).finally(() => {
    pending = null;
  });
  return pending;
}

/** Clear the short-lived process-local cache for tests or an operator restart. */
export function resetReadinessCache() {
  cached = null;
  pending = null;
}
