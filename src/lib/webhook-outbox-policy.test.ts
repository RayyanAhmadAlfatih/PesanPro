import { describe, expect, it } from "vitest";
import { buildWebhookEventKey, calculateWebhookBackoffMs, WEBHOOK_DEFAULT_MAX_ATTEMPTS } from "./webhook-outbox";

describe("webhook outbox policy", () => {
  it("derives a stable bounded event key from an explicit business identity", () => {
    const first = buildWebhookEventKey("message.status", "device-a", { status: "READ" }, "job-1:READ");
    const second = buildWebhookEventKey("message.status", "device-a", { ignored: true }, "job-1:READ");
    expect(first).toBe(second);
    expect(first.length).toBeLessThanOrEqual(191);
  });

  it("uses deterministic exponential backoff with bounded jitter", () => {
    const delays = [1, 2, 3, 4, 5].map((attempt) => calculateWebhookBackoffMs(attempt, "delivery-1"));
    expect(delays).toEqual([1, 2, 3, 4, 5].map((attempt) => calculateWebhookBackoffMs(attempt, "delivery-1")));
    expect(delays[0]).toBeGreaterThanOrEqual(48_000);
    expect(delays[4]).toBeGreaterThan(delays[0]);
    expect(calculateWebhookBackoffMs(99, "delivery-1")).toBeLessThanOrEqual(36 * 60_000);
  });

  it("keeps retrying for at least one hour across the default attempts", () => {
    const window = Array.from({ length: WEBHOOK_DEFAULT_MAX_ATTEMPTS - 1 }, (_, i) => calculateWebhookBackoffMs(i + 1, "delivery-1"))
      .reduce((sum, delay) => sum + delay, 0);
    expect(window).toBeGreaterThanOrEqual(60 * 60_000);
    // Even endpoints created with the old default of 8 attempts clear 1 hour.
    const oldWindow = Array.from({ length: 7 }, (_, i) => calculateWebhookBackoffMs(i + 1, "delivery-1"))
      .reduce((sum, delay) => sum + delay, 0);
    expect(oldWindow).toBeGreaterThanOrEqual(60 * 60_000);
  });
});

