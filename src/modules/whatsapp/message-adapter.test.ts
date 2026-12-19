import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  followUpFindFirst: vi.fn(),
  followUpUpdateMany: vi.fn(),
  orderFindFirst: vi.fn(),
  sendMessage: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    followUpJob: { findFirst: mocks.followUpFindFirst, updateMany: mocks.followUpUpdateMany },
    catalogOrder: { findFirst: mocks.orderFindFirst },
  },
}));
vi.mock("./manager", () => ({
  waManager: {
    getInstance: () => ({
      status: "CONNECTED",
      socket: { sendMessage: mocks.sendMessage },
    }),
    startSession: vi.fn(),
  },
}));
vi.mock("@/lib/rate-limit", () => ({
  checkPersistentRateLimit: async () => ({ success: true }),
}));
vi.mock("@/lib/private-media-storage", () => ({ loadPrivateMediaObject: vi.fn() }));
vi.mock("@/lib/remote-media", () => ({
  buildRemoteMediaContent: vi.fn(),
  fetchRemoteMediaBuffer: vi.fn(),
  remoteMediaFromRequestPayload: () => null,
}));
vi.mock("@/lib/webhook", () => ({ onMessageSent: async () => undefined }));
vi.mock("@/lib/whatsapp-message", () => ({ buildQuotedMessage: vi.fn() }));
vi.mock("@/lib/logger", () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

import { dispatchQueuedMessage } from "./message-adapter";

function job() {
  return {
    id: "job-1",
    tenantId: "tenant-1",
    sessionId: "session-db-1",
    operation: "followup.execute",
    type: "TEXT",
    text: "Pengingat order",
    recipient: "6281234567890@s.whatsapp.net",
    requestPayload: {},
    whatsappMessageId: "WA-1",
    media: null,
    caption: null,
    session: { sessionId: "device-1" },
  } as never;
}

describe("dispatchQueuedMessage catalog-order follow-up", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.followUpFindFirst.mockResolvedValue({
      id: "followup-1",
      trigger: "CATALOG_ORDER",
      catalogOrderId: "order-1",
    });
    mocks.followUpUpdateMany.mockResolvedValue({ count: 1 });
  });

  it("cancels the follow-up instead of leaving it SENT when the order is paid", async () => {
    mocks.orderFindFirst.mockResolvedValue({
      status: "PAID",
      expiresAt: new Date(Date.now() + 60_000),
    });

    await expect(dispatchQueuedMessage(job())).rejects.toMatchObject({ code: "ORDER_SETTLED" });

    expect(mocks.followUpUpdateMany).toHaveBeenCalledWith({
      where: { id: "followup-1", tenantId: "tenant-1", status: "SENT" },
      data: { status: "CANCELLED", reasonCode: "ORDER_SETTLED", sentAt: null },
    });
    expect(mocks.sendMessage).not.toHaveBeenCalled();
  });

  it("marks ORDER_EXPIRED when the hold window already passed", async () => {
    mocks.orderFindFirst.mockResolvedValue({
      status: "PENDING_PAYMENT",
      expiresAt: new Date(Date.now() - 60_000),
    });

    await expect(dispatchQueuedMessage(job())).rejects.toMatchObject({ code: "ORDER_SETTLED" });
    expect(mocks.followUpUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { status: "CANCELLED", reasonCode: "ORDER_EXPIRED", sentAt: null },
      }),
    );
    expect(mocks.sendMessage).not.toHaveBeenCalled();
  });
});
