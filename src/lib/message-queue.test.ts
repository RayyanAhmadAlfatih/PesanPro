import { describe, expect, it } from "vitest";
import { calculateMessageRetryDelay, MESSAGE_MAX_ATTEMPTS } from "./message-queue-policy";
import { classifyMessageDispatchError, MessageJobError } from "./message-job-errors";

describe("message queue retry policy", () => {
  it("uses capped exponential backoff", () => {
    expect(calculateMessageRetryDelay(1, () => 0)).toBe(30_000);
    expect(calculateMessageRetryDelay(2, () => 0)).toBe(60_000);
    expect(calculateMessageRetryDelay(20, () => 0)).toBe(10 * 60_000);
  });

  it("adds bounded positive jitter", () => {
    expect(calculateMessageRetryDelay(1, () => 1)).toBe(36_000);
  });

  it("keeps retrying transient failures for at least 30 minutes", () => {
    const window = Array.from({ length: MESSAGE_MAX_ATTEMPTS - 1 }, (_, i) => calculateMessageRetryDelay(i + 1, () => 0))
      .reduce((sum, delay) => sum + delay, 0);
    expect(MESSAGE_MAX_ATTEMPTS).toBe(8);
    expect(window).toBeGreaterThanOrEqual(30 * 60_000);
  });

  it("distinguishes retryable and permanent dispatch errors", () => {
    expect(classifyMessageDispatchError(new Error("device disconnected")).retryable).toBe(true);
    expect(classifyMessageDispatchError(new Error("rate limit exceeded")).retryable).toBe(true);
    expect(classifyMessageDispatchError(new Error("network timeout")).retryable).toBe(true);
    expect(classifyMessageDispatchError(new Error("invalid recipient jid")).retryable).toBe(false);
    const known = new MessageJobError("KNOWN", "Safe", 422, false);
    expect(classifyMessageDispatchError(known)).toBe(known);
  });
});
