import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findMany: vi.fn(),
  findFirst: vi.fn(),
  updateMany: vi.fn(),
  transaction: vi.fn(),
  deleteObject: vi.fn(),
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
    mocks.messageJobCount.mockResolvedValue(0);
    mocks.scheduledMessageCount.mockResolvedValue(0);
    mocks.broadcastLogCount.mockResolvedValue(0);
    mocks.campaignVersionCount.mockResolvedValue(0);
    mocks.autoReplyCount.mockResolvedValue(0);
    mocks.transaction.mockImplementation(async (operation: (client: unknown) => unknown) => operation(tx()));
  });

  it("menghitung aturan auto-reply yang dimatikan sebagai pemakaian aktif", async () => {
    const counts = await activePrivateMediaReferenceCounts(
      tx() as unknown as Parameters<typeof activePrivateMediaReferenceCounts>[0],
      "media-1",
    );

    expect(mocks.autoReplyCount).toHaveBeenCalledWith({
      where: { mediaId: "media-1", deletedAt: null },
    });
    expect(counts.autoReplies).toBe(0);
  });

  it("menghitung pesan terjadwal sebagai pemakaian sampai 24 jam setelah jadwal", async () => {
    const now = new Date("2026-12-11T00:00:00.000Z");
    await activePrivateMediaReferenceCounts(
      tx() as unknown as Parameters<typeof activePrivateMediaReferenceCounts>[0],
      "media-1",
      now,
    );

    expect(mocks.scheduledMessageCount).toHaveBeenCalledWith({
      where: {
        mediaId: "media-1",
        status: { in: ["ACTIVE", "FAILED"] },
        nextRunAt: { gte: new Date("2026-12-10T00:00:00.000Z") },
      },
    });
  });

  it("menghapus media kedaluwarsa yang tidak dirujuk apa pun", async () => {
    const now = new Date("2026-12-11T00:00:00.000Z");
    const result = await purgeExpiredPrivateMedia(now);

    expect(mocks.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        autoReplies: { none: { deletedAt: null } },
        scheduledMessages: {
          none: {
            status: { in: ["ACTIVE", "FAILED"] },
            nextRunAt: { gte: new Date("2026-12-10T00:00:00.000Z") },
          },
        },
      }),
    }));
    expect(result).toEqual({ deleted: 1 });
    expect(mocks.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: "DELETED" }),
    }));
    expect(mocks.deleteObject).toHaveBeenCalledTimes(1);
  });

  it("menahan penghapusan saat aturan auto-reply yang dimatikan masih memakai medianya", async () => {
    mocks.autoReplyCount.mockResolvedValue(1);

    const result = await purgeExpiredPrivateMedia(new Date("2026-11-29T00:00:00.000Z"));

    expect(result).toEqual({ deleted: 0 });
    expect(mocks.updateMany).not.toHaveBeenCalled();
    expect(mocks.deleteObject).not.toHaveBeenCalled();
  });

  it("mengulang batch sampai backlog habis, bukan berhenti di 100 pertama", async () => {
    const item = (id: string) => ({ ...media, id, storagePath: `private/${id}.png` });
    mocks.findMany
      .mockResolvedValueOnce([item("media-1"), item("media-2")])
      .mockResolvedValueOnce([item("media-3")]);
    mocks.findFirst.mockImplementation(async ({ where }: { where: { id: string } }) => item(where.id));

    const result = await purgeExpiredPrivateMedia(new Date("2026-12-11T00:00:00.000Z"), 2);

    expect(result).toEqual({ deleted: 3 });
    expect(mocks.findMany).toHaveBeenCalledTimes(2);
    expect(mocks.deleteObject).toHaveBeenCalledTimes(3);
  });

  it("menahan penghapusan saat pesan terjadwal masih di dalam jendela 24 jam", async () => {
    mocks.scheduledMessageCount.mockResolvedValue(1);

    const result = await purgeExpiredPrivateMedia(new Date("2026-11-29T00:00:00.000Z"));

    expect(result).toEqual({ deleted: 0 });
    expect(mocks.deleteObject).not.toHaveBeenCalled();
  });
});
