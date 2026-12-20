import { beforeEach, describe, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => {
  const now = new Date("2026-12-19T00:00:00.000Z");
  const state: { existing: null | Record<string, unknown> } = { existing: null };
  const create = vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
    const job = {
      id: "job-1",
      status: "QUEUED",
      type: data.type,
      recipient: data.recipient,
      whatsappMessageId: data.whatsappMessageId,
      attempts: 0,
      maxAttempts: data.maxAttempts,
      safeErrorCode: null,
      safeErrorMessage: null,
      availableAt: now,
      sentAt: null,
      deliveredAt: null,
      readAt: null,
      failedAt: null,
      cancelledAt: null,
      createdAt: now,
      updatedAt: now,
      requestHash: data.requestHash,
    };
    state.existing = job;
    return job;
  });
  const broadcastUpdateMany = vi.fn(async () => ({ count: 1 }));
  return {
    state,
    create,
    tx: { messageJob: { create }, broadcastLog: { updateMany: broadcastUpdateMany } },
    reserveUsage: vi.fn(async () => undefined),
    releaseReservedUsage: vi.fn(async () => undefined),
    commitReservedUsage: vi.fn(async () => undefined),
    broadcastUpdateMany,
  };
});

vi.mock("./api-auth", () => ({ canAccessSession: vi.fn(async () => true) }));
vi.mock("./billing", () => ({ resolveTenantId: vi.fn(async () => "tenant-1") }));
vi.mock("./usage", () => ({
  reserveUsage: fixture.reserveUsage,
  releaseReservedUsage: fixture.releaseReservedUsage,
  commitReservedUsage: fixture.commitReservedUsage,
}));
vi.mock("./private-media-lifecycle", () => ({ lockPrivateMediaForUse: vi.fn() }));
vi.mock("./remote-media", () => ({ validateRemoteMediaUrl: vi.fn(async (url: string) => url) }));
vi.mock("./prisma", () => ({
  prisma: {
    session: { findUnique: vi.fn(async () => ({ id: "session-db-1", userId: "tenant-1" })) },
    privateMedia: { findFirst: vi.fn() },
    messageJob: { findUnique: vi.fn(async () => fixture.state.existing) },
    $transaction: vi.fn(async (callback: (tx: typeof fixture.tx) => unknown) => callback(fixture.tx)),
  },
}));

import { enqueueMessage } from "./message-job-service";

const base = {
  actor: { id: "user-1", role: "USER" as const },
  operation: "message.contact",
  idempotencyKey: "legacy-key-12345",
  sessionPublicId: "device-1",
  recipient: "628123456789",
  type: "CONTACT" as const,
  contacts: [{ displayName: "Budi", vcard: "BEGIN:VCARD\nFN:Budi\nEND:VCARD" }],
};

describe("legacy durable message jobs", () => {
  beforeEach(() => {
    fixture.state.existing = null;
    vi.clearAllMocks();
    fixture.broadcastUpdateMany.mockResolvedValue({ count: 1 });
  });

  it("stores contact content and reserves quota with the client key", async () => {
    const result = await enqueueMessage(base);

    expect(result.idempotent).toBe(false);
    expect(fixture.create).toHaveBeenCalledTimes(1);
    const data = fixture.create.mock.calls[0][0].data;
    expect(data).toMatchObject({
      type: "CONTACT",
      requestPayload: { contacts: base.contacts },
    });
    expect(fixture.reserveUsage).toHaveBeenCalledWith(expect.objectContaining({
      idempotencyKey: "message-job:message.contact:legacy-key-12345",
    }));
  });

  it("returns the existing job on replay without reserving quota twice", async () => {
    await enqueueMessage(base);
    const replay = await enqueueMessage(base);

    expect(replay.idempotent).toBe(true);
    expect(fixture.create).toHaveBeenCalledTimes(1);
    expect(fixture.reserveUsage).toHaveBeenCalledTimes(1);
  });

  it("rejects a different payload with the same idempotency key", async () => {
    await enqueueMessage(base);

    await expect(enqueueMessage({
      ...base,
      contacts: [{ displayName: "Budi Lain", vcard: "BEGIN:VCARD\nFN:Budi Lain\nEND:VCARD" }],
    })).rejects.toMatchObject({ code: "IDEMPOTENCY_CONFLICT" });
    expect(fixture.create).toHaveBeenCalledTimes(1);
    expect(fixture.reserveUsage).toHaveBeenCalledTimes(1);
  });

  it("stores location and poll payloads without media fields", async () => {
    fixture.state.existing = null;
    await enqueueMessage({
      ...base,
      operation: "message.location",
      type: "LOCATION",
      contacts: undefined,
      location: { degreesLatitude: -6.2, degreesLongitude: 106.8 },
    });
    expect(fixture.create.mock.calls[0][0].data).toMatchObject({
      type: "LOCATION",
      requestPayload: { location: { degreesLatitude: -6.2, degreesLongitude: 106.8 } },
    });

    fixture.state.existing = null;
    fixture.create.mockClear();
    await enqueueMessage({
      ...base,
      operation: "message.poll",
      type: "POLL",
      contacts: undefined,
      poll: { name: "Hari", values: ["Senin", "Selasa"], selectableCount: 1 },
    });
    expect(fixture.create.mock.calls[0][0].data).toMatchObject({
      type: "POLL",
      requestPayload: { poll: { name: "Hari", values: ["Senin", "Selasa"], selectableCount: 1 } },
    });
  });

  it("rejects invalid legacy content before touching quota", async () => {
    await expect(enqueueMessage({ ...base, contacts: [] })).rejects.toMatchObject({ code: "INVALID_MESSAGE_PAYLOAD" });
    expect(fixture.reserveUsage).not.toHaveBeenCalled();
    expect(fixture.create).not.toHaveBeenCalled();
  });

  it("does not insert a broadcast job after its claim is lost", async () => {
    fixture.broadcastUpdateMany.mockResolvedValue({ count: 0 });

    await expect(enqueueMessage({
      ...base,
      operation: "broadcast.execute",
      type: "TEXT",
      text: "Halo pelanggan",
      contacts: undefined,
      skipQuotaReservation: true,
      guardBroadcastClaim: { broadcastId: "broadcast-1", claimToken: "worker-a:claim-a", leaseMs: 30_000 },
    })).rejects.toMatchObject({ code: "BROADCAST_CLAIM_LOST" });
    expect(fixture.create).not.toHaveBeenCalled();
  });
});
