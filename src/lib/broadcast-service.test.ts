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
  broadcastCreate: vi.fn(),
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
    broadcastLog: { findUnique: mocks.broadcastFindUnique, create: mocks.broadcastCreate },
    $transaction: mocks.transaction,
  },
}));

import { QuotaExceededError } from "./usage";
import { createBroadcast } from "./broadcast-service";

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
    mocks.consumeUsage.mockRejectedValueOnce(new QuotaExceededError("MESSAGES_MONTHLY", BigInt(3000)));

    await expect(createBroadcast(actor, input(5000), key)).rejects.toMatchObject({
      name: "QuotaExceededError",
      feature: "MESSAGES_MONTHLY",
    });

    expect(mocks.consumeUsage).toHaveBeenCalledWith({
      userId: "user-1",
      feature: "MESSAGES_MONTHLY",
      amount: BigInt(5000),
      idempotencyKey: `broadcast-messages:${key}`,
    });
    expect(mocks.broadcastCreate).not.toHaveBeenCalled();
    expect(mocks.broadcastFindUnique).not.toHaveBeenCalled();
    expect(mocks.reserveUsage).not.toHaveBeenCalled();
  });

  it("reuses the same usage key on replay so the committed quota cannot double-charge", async () => {
    const existing = storedBroadcast(2);
    mocks.broadcastFindUnique.mockResolvedValueOnce(null).mockResolvedValueOnce(existing);

    const first = await createBroadcast(actor, input(2), key);
    const replay = await createBroadcast(actor, input(2), key);

    expect(first.idempotent).toBe(false);
    expect(replay.idempotent).toBe(true);
    expect(mocks.consumeUsage).toHaveBeenCalledTimes(2);
    expect(mocks.consumeUsage.mock.calls.map(([call]) => call.idempotencyKey)).toEqual([
      `broadcast-messages:${key}`,
      `broadcast-messages:${key}`,
    ]);
    expect(mocks.broadcastCreate).toHaveBeenCalledTimes(1);
  });

  it("does not bill SKIPPED recipients", async () => {
    mocks.suppressionFindMany.mockResolvedValue([{ jid: recipients(3)[0] }]);

    await createBroadcast(actor, input(3), key);

    expect(mocks.consumeUsage).toHaveBeenCalledWith(expect.objectContaining({ amount: BigInt(2) }));
    expect(mocks.broadcastCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ total: 3, skipped: 1 }),
    }));
  });
});
