import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";

const mocks = vi.hoisted(() => ({
  subscriptionFindUnique: vi.fn(),
  subscriptionFindMany: vi.fn(),
  subscriptionUpdateMany: vi.fn(),
  claimCreate: vi.fn(),
  claimFindUnique: vi.fn(),
  sessionFindMany: vi.fn(),
  sessionFindFirst: vi.fn(),
}));

vi.mock("./prisma", () => ({
  prisma: {
    subscription: {
      findUnique: mocks.subscriptionFindUnique,
      findMany: mocks.subscriptionFindMany,
      updateMany: mocks.subscriptionUpdateMany,
    },
    trialClaim: {
      create: mocks.claimCreate,
      findUnique: mocks.claimFindUnique,
    },
    session: { findMany: mocks.sessionFindMany, findFirst: mocks.sessionFindFirst },
  },
}));

import { claimTrialNumber, denyTrialForReusedNumber, isExpiredTrialSession, normalizeTrialNumber, sweepExpiredTrials } from "./trial";

function activeTrial(now: Date, daysLeft = 7) {
  return {
    status: "TRIAL",
    trialEndsAt: new Date(now.getTime() + daysLeft * 24 * 60 * 60 * 1000),
    endsAt: null,
    graceEndsAt: null,
  };
}

describe("normalizeTrialNumber", () => {
  it("mengambil nomor dari JID WhatsApp tanpa nomor perangkat", () => {
    expect(normalizeTrialNumber("6281234567890:12@s.whatsapp.net")).toBe("6281234567890");
    expect(normalizeTrialNumber("6281234567890@s.whatsapp.net")).toBe("6281234567890");
  });

  it("menolak teks yang tidak berisi nomor yang masuk akal", () => {
    expect(normalizeTrialNumber("abc@s.whatsapp.net")).toBeNull();
    expect(normalizeTrialNumber("")).toBeNull();
    expect(normalizeTrialNumber(null)).toBeNull();
  });
});

describe("claimTrialNumber", () => {
  const now = new Date("2026-12-11T00:00:00.000Z");

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("mencatat nomor baru sebagai pemakai trial", async () => {
    mocks.subscriptionFindUnique.mockResolvedValue(activeTrial(now));
    mocks.claimCreate.mockResolvedValue({ id: "claim-1" });

    const outcome = await claimTrialNumber({ userId: "user-1", phoneNumber: "6281234567890", now });

    expect(outcome).toBe("claimed");
    expect(mocks.claimCreate).toHaveBeenCalledWith({
      data: { phoneNumber: "6281234567890", userId: "user-1", claimedAt: now },
    });
  });

  it("membiarkan nomor yang sama dipasang ulang oleh pemilik akun yang sama", async () => {
    mocks.subscriptionFindUnique.mockResolvedValue(activeTrial(now));
    mocks.claimCreate.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "5.22.0",
      }),
    );
    mocks.claimFindUnique.mockResolvedValue({ userId: "user-1" });

    const outcome = await claimTrialNumber({ userId: "user-1", phoneNumber: "6281234567890", now });

    expect(outcome).toBe("already_owned");
  });

  it("menolak nomor yang sudah dipakai akun lain", async () => {
    mocks.subscriptionFindUnique.mockResolvedValue(activeTrial(now));
    mocks.claimCreate.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "5.22.0",
      }),
    );
    mocks.claimFindUnique.mockResolvedValue({ userId: "user-9" });

    const outcome = await claimTrialNumber({ userId: "user-1", phoneNumber: "6281234567890", now });

    expect(outcome).toBe("used_by_other");
  });

  it("tidak mencatat nomor milik akun yang sudah berbayar", async () => {
    mocks.subscriptionFindUnique.mockResolvedValue({
      status: "ACTIVE",
      trialEndsAt: null,
      endsAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
      graceEndsAt: null,
    });

    const outcome = await claimTrialNumber({ userId: "user-1", phoneNumber: "6281234567890", now });

    expect(outcome).toBe("not_trial");
    expect(mocks.claimCreate).not.toHaveBeenCalled();
  });

  it("tidak mencatat nomor milik akun yang trialnya sudah habis", async () => {
    mocks.subscriptionFindUnique.mockResolvedValue(activeTrial(now, -1));

    const outcome = await claimTrialNumber({ userId: "user-1", phoneNumber: "6281234567890", now });

    expect(outcome).toBe("not_trial");
  });
});

describe("denyTrialForReusedNumber", () => {
  it("mengunci langganan trial dan mencatat waktunya", async () => {
    mocks.subscriptionUpdateMany.mockResolvedValue({ count: 1 });

    await denyTrialForReusedNumber({ userId: "user-1" });

    expect(mocks.subscriptionUpdateMany).toHaveBeenCalledWith({
      where: { userId: "user-1", status: "TRIAL" },
      data: { status: "EXPIRED", trialDeniedAt: expect.any(Date) },
    });
  });
});

describe("sweepExpiredTrials", () => {
  const now = new Date("2026-12-11T00:00:00.000Z");

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("mengunci trial yang habis dan mengembalikan device yang harus diputus", async () => {
    mocks.subscriptionFindMany.mockResolvedValue([{ userId: "user-1" }, { userId: "user-2" }]);
    mocks.subscriptionUpdateMany.mockResolvedValue({ count: 2 });
    mocks.sessionFindMany.mockResolvedValue([{ sessionId: "wa-a" }, { sessionId: "wa-b" }]);

    const result = await sweepExpiredTrials(now);

    expect(result).toEqual({ expired: 2, sessionIds: ["wa-a", "wa-b"] });
    expect(mocks.subscriptionUpdateMany).toHaveBeenCalledWith({
      where: { userId: { in: ["user-1", "user-2"] }, status: "TRIAL", trialEndsAt: { lte: now } },
      data: { status: "EXPIRED" },
    });
  });

  it("tidak melakukan apa pun saat tidak ada trial yang habis", async () => {
    mocks.subscriptionFindMany.mockResolvedValue([]);

    const result = await sweepExpiredTrials(now);

    expect(result).toEqual({ expired: 0, sessionIds: [] });
    expect(mocks.subscriptionUpdateMany).not.toHaveBeenCalled();
  });

  it("melewatkan pemutusan bila proses lain sudah lebih dulu mengunci", async () => {
    mocks.subscriptionFindMany.mockResolvedValue([{ userId: "user-1" }]);
    mocks.subscriptionUpdateMany.mockResolvedValue({ count: 0 });

    const result = await sweepExpiredTrials(now);

    expect(result).toEqual({ expired: 0, sessionIds: [] });
    expect(mocks.sessionFindMany).not.toHaveBeenCalled();
  });

  it("mengecualikan user yang sudah diaktifkan pembayaran di tengah sweep", async () => {
    mocks.subscriptionFindMany
      .mockResolvedValueOnce([{ userId: "user-1" }, { userId: "user-2" }])
      .mockResolvedValueOnce([{ userId: "user-2" }]);
    mocks.subscriptionUpdateMany.mockResolvedValue({ count: 2 });
    mocks.sessionFindMany.mockResolvedValue([{ sessionId: "wa-b" }]);

    const result = await sweepExpiredTrials(now);

    expect(result).toEqual({ expired: 1, sessionIds: ["wa-b"] });
    expect(mocks.sessionFindMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ userId: { in: ["user-2"] } }),
    }));
  });

  it("re-check status sebelum runtime memutus device", async () => {
    mocks.sessionFindFirst.mockResolvedValue(null);

    await expect(isExpiredTrialSession("wa-paid", now)).resolves.toBe(false);
    expect(mocks.sessionFindFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        sessionId: "wa-paid",
        user: { subscription: { status: "EXPIRED", trialEndsAt: { lte: now } } },
      }),
    }));
  });
});
