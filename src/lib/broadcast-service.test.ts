import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Role } from "@prisma/client";

const mocks = vi.hoisted(() => ({
  canAccessSession: vi.fn(),
  resolveTenantId: vi.fn(),
  requireEntitlement: vi.fn(),
  sessionFindUnique: vi.fn(),
  prepareSnapshots: vi.fn(),
  validatePackage: vi.fn(),
  validateTemplate: vi.fn(),
  hashCanonicalJson: vi.fn(),
  consumeUsage: vi.fn(),
  reserveUsage: vi.fn(),
  commitReservedUsage: vi.fn(),
  releaseReservedUsage: vi.fn(),
  lockMedia: vi.fn(),
  suppressionFindMany: vi.fn(),
  contactFindMany: vi.fn(),
  broadcastFindUnique: vi.fn(),
  broadcastFindFirst: vi.fn(),
  broadcastCreate: vi.fn(),
  broadcastUpdateMany: vi.fn(),
  broadcastUpdate: vi.fn(),
  recipientFindMany: vi.fn(),
  recipientUpdateMany: vi.fn(),
  messageJobFindMany: vi.fn(),
  messageJobUpdateMany: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("./api-auth", () => ({ canAccessSession: mocks.canAccessSession }));
vi.mock("./billing", () => ({
  resolveTenantId: mocks.resolveTenantId,
  requireEntitlement: mocks.requireEntitlement,
}));
vi.mock("./broadcast-policy", () => ({ prepareRecipientDataSnapshots: mocks.prepareSnapshots }));
vi.mock("./package-policy", () => ({ validateBroadcastPackageLimits: mocks.validatePackage }));
vi.mock("./broadcast-template", () => ({ validateBroadcastTemplate: mocks.validateTemplate }));
vi.mock("./canonical-json", () => ({ hashCanonicalJson: mocks.hashCanonicalJson }));
vi.mock("./message-job-service", () => ({
  IdempotencyConflictError: class IdempotencyConflictError extends Error {
    name = "IdempotencyConflictError";
  },
}));
vi.mock("./private-media-lifecycle", () => ({ lockPrivateMediaForUse: mocks.lockMedia }));
vi.mock("./usage", () => ({
  QuotaExceededError: class QuotaExceededError extends Error {
    name = "QuotaExceededError";
    constructor(public readonly feature: string, public readonly limit: bigint) {
      super("Quota exceeded");
    }
  },
  consumeUsage: mocks.consumeUsage,
  reserveUsage: mocks.reserveUsage,
  commitReservedUsage: mocks.commitReservedUsage,
  releaseReservedUsage: mocks.releaseReservedUsage,
}));
vi.mock("./prisma", () => ({
  prisma: {
    session: { findUnique: mocks.sessionFindUnique },
    suppressionEntry: { findMany: mocks.suppressionFindMany },
    contact: { findMany: mocks.contactFindMany },
    broadcastLog: {
      findUnique: mocks.broadcastFindUnique,
      findFirst: mocks.broadcastFindFirst,
      create: mocks.broadcastCreate,
      updateMany: mocks.broadcastUpdateMany,
      update: mocks.broadcastUpdate,
    },
    broadcastRecipient: { findMany: mocks.recipientFindMany, updateMany: mocks.recipientUpdateMany },
    messageJob: { findMany: mocks.messageJobFindMany, updateMany: mocks.messageJobUpdateMany },
    $transaction: mocks.transaction,
  },
}));

import { Prisma } from "@prisma/client";
import { QuotaExceededError } from "./usage";
import { cancelBroadcast, createBroadcast } from "./broadcast-service";

const actor = { id: "user-1", role: "USER" as Role };
const key = "broadcast-key-12345";

function recipients(count: number) {
  return Array.from({ length: count }, (_, index) => `62${String(index).padStart(11, "0")}@s.whatsapp.net`);
}

function input(count: number) {
  return {
    sessionId: "device-1",
    recipients: recipients(count),
    message: "Halo pelanggan",
    delayMinMs: 2000,
    delayMaxMs: 3000,
    requireOptIn: false,
  };
}

function storedBroadcast(total: number, skipped = 0) {
  return {
    id: "broadcast-1",
    tenantId: "owner-1",
    sessionId: "device-1",
    sessionDbId: "session-db-1",
    createKey: key,
    requestHash: "hash-1",
    name: null,
    message: "Halo pelanggan",
    mediaId: null,
    mediaType: null,
    total,
    skipped,
    enqueued: 0,
    failed: 0,
    cancelled: 0,
    status: "QUEUED",
    delayMinMs: 2000,
    delayMaxMs: 3000,
    jitterSeed: "seed",
    requireOptIn: false,
    safeErrorCode: null,
    safeErrorMessage: null,
    startedAt: null,
    pausedAt: null,
    completedAt: null,
    cancelledAt: null,
    failedAt: null,
    createdAt: new Date("2026-11-29T00:00:00.000Z"),
    updatedAt: new Date("2026-11-29T00:00:00.000Z"),
    recipients: [],
  };
}

describe("createBroadcast message quota", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.canAccessSession.mockResolvedValue(true);
    mocks.resolveTenantId.mockResolvedValue("owner-1");
    mocks.requireEntitlement.mockResolvedValue({});
    mocks.sessionFindUnique.mockResolvedValue({ id: "session-db-1", userId: "owner-1", sessionId: "device-1" });
    mocks.validateTemplate.mockImplementation((message: string) => ({ source: message, variables: [] }));
    mocks.validatePackage.mockReturnValue(null);
    mocks.hashCanonicalJson.mockReturnValue("hash-1");
    mocks.prepareSnapshots.mockImplementation((items: Array<{ recipient: string }>) => items.map((item, position) => ({
      position,
      jid: item.recipient,
      status: "PENDING",
      variables: {},
    })));
    mocks.suppressionFindMany.mockResolvedValue([]);
    mocks.contactFindMany.mockResolvedValue([]);
    mocks.consumeUsage.mockResolvedValue({ idempotent: false });
    mocks.reserveUsage.mockResolvedValue({ idempotent: false });
    mocks.commitReservedUsage.mockResolvedValue({});
    mocks.releaseReservedUsage.mockResolvedValue({});
    mocks.lockMedia.mockResolvedValue(undefined);
    mocks.broadcastFindUnique.mockResolvedValue(null);
    mocks.broadcastCreate.mockImplementation(async ({ data }: { data: { total: number; skipped: number } }) =>
      storedBroadcast(data.total, data.skipped));
    mocks.transaction.mockImplementation(async (operation: (tx: unknown) => unknown) => operation({
      broadcastLog: { create: mocks.broadcastCreate },
    }));
  });

  it("rejects a 5000-recipient broadcast against a 3000 quota before creating a log", async () => {
    mocks.reserveUsage.mockRejectedValueOnce(new QuotaExceededError("MESSAGES_MONTHLY", BigInt(3000)));

    await expect(createBroadcast(actor, input(5000), key)).rejects.toMatchObject({
      name: "QuotaExceededError",
      feature: "MESSAGES_MONTHLY",
    });

    expect(mocks.reserveUsage).toHaveBeenCalledWith({
      userId: "user-1",
      feature: "MESSAGES_MONTHLY",
      amount: BigInt(5000),
      idempotencyKey: `broadcast-messages:${key}`,
    });
    expect(mocks.broadcastCreate).not.toHaveBeenCalled();
    expect(mocks.commitReservedUsage).not.toHaveBeenCalled();
  });

  it("returns existing broadcast on replay without reserving or charging quota again", async () => {
    const existing = storedBroadcast(2);
    mocks.broadcastFindUnique.mockResolvedValueOnce(null).mockResolvedValueOnce(existing);

    const first = await createBroadcast(actor, input(2), key);
    const replay = await createBroadcast(actor, input(2), key);

    expect(first.idempotent).toBe(false);
    expect(replay.idempotent).toBe(true);
    expect(mocks.reserveUsage).toHaveBeenCalledTimes(1);
    // Create commits once; the replay settles again so a reservation whose
    // commit previously failed cannot leak (usage layer makes it idempotent).
    expect(mocks.commitReservedUsage).toHaveBeenCalledTimes(2);
    expect(mocks.commitReservedUsage).toHaveBeenLastCalledWith({
      userId: "user-1",
      feature: "MESSAGES_MONTHLY",
      idempotencyKey: `broadcast-messages:${key}`,
      amount: BigInt(2),
    });
    expect(mocks.broadcastCreate).toHaveBeenCalledTimes(1);
  });

  it("releases reserved quota when broadcast creation fails", async () => {
    mocks.broadcastCreate.mockRejectedValueOnce(new Error("DB error"));

    await expect(createBroadcast(actor, input(2), key)).rejects.toThrow("DB error");

    expect(mocks.reserveUsage).toHaveBeenCalledTimes(1);
    expect(mocks.commitReservedUsage).not.toHaveBeenCalled();
    expect(mocks.releaseReservedUsage).toHaveBeenCalledWith({
      userId: "user-1",
      feature: "MESSAGES_MONTHLY",
      idempotencyKey: `broadcast-messages:${key}`,
    });
  });

  it("does not bill SKIPPED recipients", async () => {
    mocks.suppressionFindMany.mockResolvedValue([{ jid: recipients(3)[0] }]);

    await createBroadcast(actor, input(3), key);

    expect(mocks.reserveUsage).toHaveBeenCalledWith(expect.objectContaining({ amount: BigInt(2) }));
    expect(mocks.commitReservedUsage).toHaveBeenCalledTimes(1);
    expect(mocks.broadcastCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ total: 3, skipped: 1 }),
    }));
  });
  it("settles unsettled quota on replay after the post-create commit failed", async () => {
    mocks.commitReservedUsage.mockRejectedValueOnce(new Error("commit failed"));
    await expect(createBroadcast(actor, input(2), key)).rejects.toThrow("commit failed");

    mocks.broadcastFindUnique.mockResolvedValue(storedBroadcast(2));
    const replay = await createBroadcast(actor, input(2), key);

    expect(replay.idempotent).toBe(true);
    expect(mocks.reserveUsage).toHaveBeenCalledTimes(1);
    expect(mocks.commitReservedUsage).toHaveBeenCalledTimes(2);
    expect(mocks.releaseReservedUsage).not.toHaveBeenCalled();
  });

  it("does not release a shared reservation when its own create fails", async () => {
    // Concurrent create with the same key holds the reservation; this
    // attempt only shared it, so releasing would let the winner send free.
    mocks.reserveUsage.mockResolvedValue({ idempotent: true });
    mocks.broadcastCreate.mockRejectedValueOnce(new Error("DB error"));

    await expect(createBroadcast(actor, input(2), key)).rejects.toThrow("DB error");
    expect(mocks.releaseReservedUsage).not.toHaveBeenCalled();
  });

  it("releases its own fresh reservation on a raced key conflict", async () => {
    const conflict = new Prisma.PrismaClientKnownRequestError("unique", {
      code: "P2002",
      clientVersion: "test",
    });
    mocks.broadcastCreate.mockRejectedValueOnce(conflict);
    mocks.broadcastFindUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ ...storedBroadcast(2), requestHash: "hash-other" });

    await expect(createBroadcast(actor, input(2), key)).rejects.toMatchObject({
      name: "IdempotencyConflictError",
    });
    expect(mocks.releaseReservedUsage).toHaveBeenCalledWith({
      userId: "user-1",
      feature: "MESSAGES_MONTHLY",
      idempotencyKey: `broadcast-messages:${key}`,
    });
  });
});

describe("cancelBroadcast queued jobs", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.resolveTenantId.mockResolvedValue("owner-1");
  });

  it("cancels queued and orphaned jobs without touching sent jobs", async () => {
    const tx = {
      broadcastLog: { updateMany: vi.fn().mockResolvedValue({ count: 1 }), update: vi.fn() },
      broadcastRecipient: {
        findMany: vi.fn().mockResolvedValue([
          { id: "recipient-1", messageJobId: "job-1" },
          { id: "recipient-2", messageJobId: null },
        ]),
        updateMany: vi.fn().mockResolvedValue({ count: 2 }),
      },
      messageJob: {
        findMany: vi.fn().mockResolvedValue([{ id: "job-1" }, { id: "job-orphan" }]),
        updateMany: vi.fn().mockResolvedValue({ count: 2 }),
      },
    };
    mocks.transaction.mockImplementationOnce(async (fn: (transaction: unknown) => unknown) => fn(tx));
    mocks.broadcastFindFirst.mockResolvedValue(storedBroadcast(2));

    await cancelBroadcast(actor, "broadcast-1");

    expect(tx.messageJob.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        status: "QUEUED",
        OR: expect.arrayContaining([
          expect.objectContaining({ operation: "broadcast.execute" }),
          expect.objectContaining({ id: { in: ["job-1"] } }),
        ]),
      }),
    }));
    expect(tx.messageJob.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ["job-1", "job-orphan"] }, status: "QUEUED" },
      data: expect.objectContaining({ status: "CANCELLED" }),
    });
    expect(tx.broadcastRecipient.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: "CANCELLED" }),
    }));
    expect(tx.broadcastLog.update).toHaveBeenCalledWith({
      where: { id: "broadcast-1" },
      data: { cancelled: { increment: 2 } },
    });
  });
});
