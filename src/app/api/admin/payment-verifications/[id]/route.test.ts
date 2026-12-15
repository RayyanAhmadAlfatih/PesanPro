import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  prisma: { $transaction: vi.fn() },
  getAuthenticatedUser: vi.fn(),
  isAdmin: vi.fn(),
  recordAudit: vi.fn(),
  getClientIp: vi.fn(() => "127.0.0.1"),
  logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
  deleteStoredPaymentProof: vi.fn(),
  reviewPaymentVerificationInTransaction: vi.fn(),
  serializeReviewResponse: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({ prisma: mocks.prisma }));
vi.mock("@/lib/api-auth", () => ({
  getAuthenticatedUser: mocks.getAuthenticatedUser,
  isAdmin: mocks.isAdmin,
}));
vi.mock("@/lib/audit", () => ({ recordAudit: mocks.recordAudit }));
vi.mock("@/lib/rate-limit", () => ({ getClientIp: mocks.getClientIp }));
vi.mock("@/lib/logger", () => ({ logger: mocks.logger }));
vi.mock("@/lib/payment-proof", () => ({ deleteStoredPaymentProof: mocks.deleteStoredPaymentProof }));
vi.mock("@/lib/payment-verification-service", () => ({
  PaymentVerificationReviewError: class PaymentVerificationReviewError extends Error {},
  reviewPaymentVerificationInTransaction: mocks.reviewPaymentVerificationInTransaction,
  serializeReviewResponse: mocks.serializeReviewResponse,
}));

import { PATCH } from "./route";

const admin = { id: "admin-1", email: "admin@example.com", role: "SUPERADMIN" };

function request(body: Record<string, unknown>) {
  return new NextRequest("http://localhost/api/admin/payment-verifications/pv-1", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function reviewResult(deletedProofStoragePath: string | null) {
  return {
    verification: {
      id: "pv-1",
      planId: "plan-pro",
      proofUrl: deletedProofStoragePath ? "/api/payment-verifications/pv-1/proof" : null,
    },
    subscription: { id: "sub-1" },
    idempotent: false,
    deletedProofStoragePath,
  };
}

describe("PATCH /api/admin/payment-verifications/[id] — hapus bukti (#77)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.isAdmin.mockReturnValue(true);
    mocks.getAuthenticatedUser.mockResolvedValue(admin);
    mocks.prisma.$transaction.mockImplementation(async (fn: (tx: unknown) => unknown) => fn({}));
    mocks.serializeReviewResponse.mockReturnValue({ id: "pv-1" });
  });

  it("menghapus file bukti hanya saat admin mencentang hapus", async () => {
    mocks.reviewPaymentVerificationInTransaction.mockResolvedValue(reviewResult("payment-proofs/user-1/pv-1.png"));

    const response = await PATCH(request({ status: "APPROVED", reviewNote: "Transfer verified", deleteProof: true }), {
      params: Promise.resolve({ id: "pv-1" }),
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mocks.deleteStoredPaymentProof).toHaveBeenCalledWith("payment-proofs/user-1/pv-1.png", "pv-1");
    expect(body.data.proofDeleted).toBe(true);
    expect(mocks.recordAudit).toHaveBeenCalledWith(expect.objectContaining({
      meta: expect.objectContaining({ proofDeleteRequested: true, proofDeleted: true }),
    }));
    expect(JSON.stringify(mocks.recordAudit.mock.calls)).not.toContain("payment-proofs/user-1/pv-1.png");
  });

  it("tidak menghapus bukti kalau checkbox tidak dicentang", async () => {
    mocks.reviewPaymentVerificationInTransaction.mockResolvedValue(reviewResult(null));

    const response = await PATCH(request({ status: "REJECTED", reviewNote: "Reference not found" }), {
      params: Promise.resolve({ id: "pv-1" }),
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(mocks.deleteStoredPaymentProof).not.toHaveBeenCalled();
    expect(body.data.proofDeleted).toBe(false);
    expect(mocks.recordAudit).toHaveBeenCalledWith(expect.objectContaining({
      meta: expect.objectContaining({ proofDeleteRequested: false, proofDeleted: false }),
    }));
  });

  it("tetap menyelesaikan review saat file gagal dihapus dan mencatat kegagalannya", async () => {
    mocks.reviewPaymentVerificationInTransaction.mockResolvedValue(reviewResult("payment-proofs/user-1/pv-1.png"));
    mocks.deleteStoredPaymentProof.mockRejectedValue(new Error("storage offline"));

    const response = await PATCH(request({ status: "APPROVED", reviewNote: "Transfer verified", deleteProof: true }), {
      params: Promise.resolve({ id: "pv-1" }),
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.proofDeleted).toBe(false);
    expect(mocks.logger.error).toHaveBeenCalled();
    expect(mocks.recordAudit).toHaveBeenCalledWith(expect.objectContaining({
      meta: expect.objectContaining({ proofDeleted: false }),
    }));
  });
});
