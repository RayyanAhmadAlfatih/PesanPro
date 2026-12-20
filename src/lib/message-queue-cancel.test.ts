import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findFirst: vi.fn(),
  jobUpdateMany: vi.fn(),
  attemptUpdate: vi.fn(),
  recipientUpdateMany: vi.fn(),
  deliveryUpsert: vi.fn(),
  outboxEvent: vi.fn(),
  settleQuota: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("./prisma", () => ({
  prisma: {
    messageJob: { findFirst: mocks.findFirst, updateMany: mocks.jobUpdateMany },
    $transaction: mocks.transaction,
  },
}));
vi.mock("./message-job-service", () => ({ settleMessageQuota: mocks.settleQuota }));
vi.mock("./webhook-outbox", () => ({ createWebhookOutboxEvent: mocks.outboxEvent }));
vi.mock("./logger", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

import { failMessageJob } from "./message-queue";
import { MessageJobError } from "./message-job-errors";

const job = {
  id: "job-1",
  idempotencyKey: "recipient-1",
  attempts: 1,
  maxAttempts: 5,
  claimToken: "worker-a:claim-a",
  requestedById: "user-1",
  quotaReservationKey: "broadcast-prepaid:recipient-1",
  tenantId: "tenant-1",
  sessionId: "session-db-1",
  recipient: "628123456789@s.whatsapp.net",
  whatsappMessageId: "WA-1",
  session: { sessionId: "device-1" },
} as never;

describe("cancelled broadcast message jobs", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findFirst.mockResolvedValue({ id: "job-1" });
    mocks.jobUpdateMany.mockResolvedValue({ count: 1 });
    mocks.attemptUpdate.mockResolvedValue({ id: "attempt-1" });
    mocks.recipientUpdateMany.mockResolvedValue({ count: 1 });
    mocks.settleQuota.mockResolvedValue(undefined);
    mocks.transaction.mockImplementation(async (operation: (tx: unknown) => unknown) => operation({
      messageJob: { updateMany: mocks.jobUpdateMany },
      messageJobAttempt: { update: mocks.attemptUpdate },
      broadcastRecipient: { updateMany: mocks.recipientUpdateMany },
      messageDeliveryEvent: { upsert: mocks.deliveryUpsert },
    }));
  });

  it("marks the job and recipient cancelled without a delivery-failure event", async () => {
    const result = await failMessageJob(job, new MessageJobError("BROADCAST_CANCELLED", "Cancelled before delivery", 409, false));

    expect(result.retrying).toBe(false);
    expect(mocks.jobUpdateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: "CANCELLED", failedAt: null }),
    }));
    expect(mocks.recipientUpdateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        OR: [
          { messageJobId: "job-1", status: { in: ["ENQUEUED", "PENDING", "CLAIMED"] } },
          { id: "recipient-1", status: { in: ["ENQUEUED", "PENDING", "CLAIMED"] } },
        ],
      },
      data: expect.objectContaining({ status: "CANCELLED" }),
    }));
    expect(mocks.deliveryUpsert).not.toHaveBeenCalled();
    expect(mocks.outboxEvent).not.toHaveBeenCalled();
  });
});
