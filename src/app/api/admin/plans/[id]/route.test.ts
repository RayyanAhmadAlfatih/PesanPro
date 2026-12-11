import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * Fokus tes ini: halaman Trial menyimpan saklar, lama trial, dan limitnya
 * lewat PATCH paket. Semua bagian lambat dimock; yang diuji adalah bentuk
 * data yang dikirim dan penolakan nilai yang tidak masuk akal.
 */
const mocks = vi.hoisted(() => ({
  prisma: {
    plan: {
      findUnique: vi.fn(),
      findUniqueOrThrow: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    entitlement: { upsert: vi.fn() },
    planPriceHistory: { create: vi.fn() },
    $transaction: vi.fn(),
  },
  getAuthenticatedUser: vi.fn(),
  isAdmin: vi.fn(() => true),
  recordAudit: vi.fn(),
  getClientIp: vi.fn(() => "127.0.0.1"),
}));

vi.mock("@/lib/prisma", () => ({ prisma: mocks.prisma }));
vi.mock("@/lib/api-auth", () => ({
  getAuthenticatedUser: mocks.getAuthenticatedUser,
  isAdmin: mocks.isAdmin,
}));
vi.mock("@/lib/audit", () => ({ recordAudit: mocks.recordAudit }));
vi.mock("@/lib/rate-limit", () => ({ getClientIp: mocks.getClientIp }));

import { PATCH } from "./route";

const TRIAL_PLAN = {
  id: "plan_trial",
  code: "TRIAL",
  name: "Trial",
  isActive: true,
  isDefault: false,
  trialDays: 14,
  priceMonthly: null,
  priceYearly: null,
  currency: "IDR",
};

function tx() {
  return {
    plan: {
      findUnique: mocks.prisma.plan.findUnique,
      findUniqueOrThrow: mocks.prisma.plan.findUniqueOrThrow,
      update: mocks.prisma.plan.update,
      updateMany: mocks.prisma.plan.updateMany,
    },
    entitlement: { upsert: mocks.prisma.entitlement.upsert },
    planPriceHistory: { create: mocks.prisma.planPriceHistory.create },
  };
}

function patchRequest(body: unknown) {
  return new NextRequest("http://localhost/api/admin/plans/plan_trial", {
    method: "PATCH",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });
}

describe("PATCH /api/admin/plans/[id] (pengaturan trial)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getAuthenticatedUser.mockResolvedValue({ id: "admin-1", email: "admin@example.com", role: "SUPERADMIN" });
    mocks.prisma.plan.findUnique.mockResolvedValue(TRIAL_PLAN);
    mocks.prisma.plan.findUniqueOrThrow.mockResolvedValue({
      ...TRIAL_PLAN,
      entitlements: [{ feature: "MESSAGES_MONTHLY", enabled: true, limitValue: BigInt(999) }],
    });
    mocks.prisma.plan.update.mockResolvedValue({});
    mocks.prisma.entitlement.upsert.mockResolvedValue({});
    mocks.prisma.$transaction.mockImplementation(async (fn: (tx: unknown) => unknown) => fn(tx()));
  });

  it("menyimpan lama trial dan limit baru", async () => {
    const response = await PATCH(patchRequest({
      isActive: true,
      trialDays: 7,
      entitlements: [{ feature: "MESSAGES_MONTHLY", enabled: true, limit: "999" }],
    }), { params: Promise.resolve({ id: "plan_trial" }) });

    expect(response.status).toBe(200);
    expect(mocks.prisma.plan.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ trialDays: 7, isActive: true }) }),
    );
    expect(mocks.prisma.entitlement.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { planId_feature: { planId: "plan_trial", feature: "MESSAGES_MONTHLY" } },
        update: { enabled: true, limitValue: BigInt(999) },
      }),
    );
  });

  it("menolak lama trial di luar 0 sampai 365 hari", async () => {
    const response = await PATCH(patchRequest({ trialDays: 400 }), { params: Promise.resolve({ id: "plan_trial" }) });
    expect(response.status).toBe(400);
    expect(mocks.prisma.plan.update).not.toHaveBeenCalled();
  });

  it("menolak lama trial bukan bilangan bulat", async () => {
    const response = await PATCH(patchRequest({ trialDays: 2.5 }), { params: Promise.resolve({ id: "plan_trial" }) });
    expect(response.status).toBe(400);
    expect(mocks.prisma.plan.update).not.toHaveBeenCalled();
  });

  it("menolak fitur yang sudah pensiun", async () => {
    const response = await PATCH(patchRequest({
      entitlements: [{ feature: "MEDIA_MAX_UPLOAD_BYTES", enabled: true, limit: "100" }],
    }), { params: Promise.resolve({ id: "plan_trial" }) });
    expect(response.status).toBe(400);
    expect(mocks.prisma.entitlement.upsert).not.toHaveBeenCalled();
  });

  it("menolak pemanggil yang bukan admin", async () => {
    mocks.getAuthenticatedUser.mockResolvedValue({ id: "user-1", email: "u@example.com", role: "USER" });
    mocks.isAdmin.mockReturnValue(false);

    const response = await PATCH(patchRequest({ trialDays: 7 }), { params: Promise.resolve({ id: "plan_trial" }) });
    expect(response.status).toBe(403);
    expect(mocks.prisma.$transaction).not.toHaveBeenCalled();
  });
});
