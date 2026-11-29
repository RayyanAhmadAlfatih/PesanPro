import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findMany: vi.fn(),
  findFirst: vi.fn(),
  updateMany: vi.fn(),
  transaction: vi.fn(),
  deleteObject: vi.fn(),
  releaseQuota: vi.fn(),
  messageJobCount: vi.fn(),
  scheduledMessageCount: vi.fn(),
  broadcastLogCount: vi.fn(),
  campaignVersionCount: vi.fn(),
  autoReplyCount: vi.fn(),
}));

vi.mock("./prisma", () => ({
  prisma: {
    privateMedia: { findMany: mocks.findMany },
    $transaction: mocks.transaction,
  },
}));
vi.mock("./private-media-storage", () => ({ deletePrivateMediaObject: mocks.deleteObject }));
vi.mock("./storage-quota", () => ({ releaseStorageQuota: mocks.releaseQuota }));
vi.mock("./logger", () => ({ logger: { error: vi.fn() } }));

import { activePrivateMediaReferenceCounts, purgeExpiredPrivateMedia } from "./private-media-lifecycle";

function tx() {
  return {
    privateMedia: { findFirst: mocks.findFirst, updateMany: mocks.updateMany },
    messageJob: { count: mocks.messageJobCount },
    scheduledMessage: { count: mocks.scheduledMessageCount },
    broadcastLog: { count: mocks.broadcastLogCount },
    campaignVersion: { count: mocks.campaignVersionCount },
    autoReply: { count: mocks.autoReplyCount },
  };
}

const media = {
  id: "media-1",
  storagePath: "private/media-1.png",
  storedName: "media-1.png",
  uploaderId: "user-1",
  sessionId: "session-db-1",
  sizeBytes: BigInt(10),
};

describe("private media lifecycle", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findMany.mockResolvedValue([media]);
    mocks.findFirst.mockResolvedValue(media);
    mocks.updateMany.mockResolvedValue({ count: 1 });
    mocks.deleteObject.mockResolvedValue(undefined);
    mocks.releaseQuota.mockResolvedValue(undefined);
    mocks.messageJobCount.mockResolvedValue(0);
    mocks.scheduledMessageCount.mockResolvedValue(0);
    mocks.broadcastLogCount.mockResolvedValue(0);
    mocks.campaignVersionCount.mockResolvedValue(0);
    mocks.autoReplyCount.mockResolvedValue(0);
    mocks.transaction.mockImplementation(async (operation: (client: unknown) => unknown) => operation(tx()));
  });

  it("counts only enabled auto-reply rules as active media references", async () => {
    const counts = await activePrivateMediaReferenceCounts(
      tx() as unknown as Parameters<typeof activePrivateMediaReferenceCounts>[0],
      "media-1",
    );

    expect(mocks.autoReplyCount).toHaveBeenCalledWith({
      where: { mediaId: "media-1", deletedAt: null, isEnabled: true },
    });
    expect(counts.autoReplies).toBe(0);
  });

  it("purges expired media when only a disabled auto-reply rule references it", async () => {
    const result = await purgeExpiredPrivateMedia(new Date("2026-11-29T00:00:00.000Z"));

    expect(mocks.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        autoReplies: { none: { deletedAt: null, isEnabled: true } },
      }),
    }));
    expect(result).toEqual({ deleted: 1 });
    expect(mocks.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: "DELETED" }),
    }));
    expect(mocks.deleteObject).toHaveBeenCalledTimes(1);
  });

  it("keeps expired media when an enabled auto-reply rule still references it", async () => {
    mocks.autoReplyCount.mockResolvedValue(1);

    const result = await purgeExpiredPrivateMedia(new Date("2026-11-29T00:00:00.000Z"));

    expect(result).toEqual({ deleted: 0 });
    expect(mocks.updateMany).not.toHaveBeenCalled();
    expect(mocks.deleteObject).not.toHaveBeenCalled();
  });
});
