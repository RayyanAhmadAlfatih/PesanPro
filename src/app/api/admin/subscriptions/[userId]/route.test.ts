import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => {
  const tx = {
    user: { findUnique: vi.fn(), update: vi.fn() },
    plan: { findUnique: vi.fn() },
    subscription: { findUnique: vi.fn(), upsert: vi.fn() },
    subscriptionHistory: { create: vi.fn() },
  };
  const prisma = { $transaction: vi.fn() };
  return {
    tx,
    prisma,
    getAuthenticatedUser: vi.fn(),
    isAdmin: vi.fn(),
    recordAudit: vi.fn(),
    getClientIp: vi.fn(() => "127.0.0.1"),
  };
});

vi.mock("@/lib/prisma", () => ({ prisma: mocks.prisma }));
vi.mock("@/lib/api-auth", () => ({
  getAuthenticatedUser: mocks.getAuthenticatedUser,
  isAdmin: mocks.isAdmin,
}));
vi.mock("@/lib/audit", () => ({ recordAudit: mocks.recordAudit }));
vi.mock("@/lib/rate-limit", () => ({ getClientIp: mocks.getClientIp }));

import { PATCH } from "./route";

const admin = { id: "admin-1", email: "admin@example.com", role: "SUPERADMIN" };

function request(body: Record<string, unknown>) {
  return new NextRequest("http://localhost/api/admin/subscriptions/user-1", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function validBody(overrides: Record<string, unknown> = {}) {
  return {
    planId: "plan-pro",
    status: "ACTIVE",
    reason: "Penyesuaian admin",
    endsAt: new Date(Date.now() + 86_400_000).toISOString(),
    ...overrides,
  };
}

describe("PATCH /api/admin/subscriptions/[userId]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.isAdmin.mockReturnValue(true);
    mocks.getAuthenticatedUser.mockResolvedValue(admin);
    mocks.recordAudit.mockResolvedValue(undefined);
    mocks.prisma.$transaction.mockImplementation(async (fn: (tx: unknown) => unknown) => fn(mocks.tx));
    mocks.tx.user.findUnique.mockResolvedValue({ role: "USER" });
    mocks.tx.user.update.mockResolvedValue({ id: "user-1" });
    mocks.tx.plan.findUnique.mockResolvedValue({
      id: "plan-pro",
      isActive: true,
      entitlements: [{ feature: "DEVICES", limitValue: "3" }],
    });
    mocks.tx.subscription.findUnique.mockResolvedValue({ planId: "plan-pro" });
    mocks.tx.subscription.upsert.mockResolvedValue({ id: "sub-1", userId: "user-1", planId: "plan-pro" });
    mocks.tx.subscriptionHistory.create.mockResolvedValue({ id: "history-1" });
  });

  it("membuka kunci harga lama saat tenant dipindah ke paket lain", async () => {
    mocks.tx.subscription.findUnique.mockResolvedValue({ planId: "plan-starter" });

    const response = await PATCH(request(validBody()), { params: Promise.resolve({ userId: "user-1" }) });

    expect(response.status).toBe(200);
    const update = mocks.tx.subscription.upsert.mock.calls[0][0].update;
    expect(update).toMatchObject({ lockedMonthlyPrice: null, lockedYearlyPrice: null });
  });

  it("mempertahankan kunci harga saat paket tidak berubah", async () => {
    const response = await PATCH(request(validBody()), { params: Promise.resolve({ userId: "user-1" }) });

    expect(response.status).toBe(200);
    const update = mocks.tx.subscription.upsert.mock.calls[0][0].update;
    expect(update).not.toHaveProperty("lockedMonthlyPrice");
    expect(update).not.toHaveProperty("lockedYearlyPrice");
  });

  it("menolak target yang bukan USER", async () => {
    mocks.tx.user.findUnique.mockResolvedValue({ role: "SUPERADMIN" });

    const response = await PATCH(request(validBody()), { params: Promise.resolve({ userId: "admin-2" }) });

    expect(response.status).toBe(404);
    expect((await response.json()).error).toBe("User not found");
    expect(mocks.tx.subscription.upsert).not.toHaveBeenCalled();
  });

  it("kembali mengizinkan status TRIAL untuk pemberian manual", async () => {
    const response = await PATCH(request(validBody({ status: "TRIAL" })), {
      params: Promise.resolve({ userId: "user-1" }),
    });

    expect(response.status).toBe(200);
    expect(mocks.tx.subscription.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ update: expect.objectContaining({ status: "TRIAL" }) }),
    );
  });
});
