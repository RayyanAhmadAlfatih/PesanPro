import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { billingPeriodEnd, resolveSubscriptionPeriod, reviewPaymentVerificationInTransaction, serializeReviewResponse } from "./payment-verification-service";
import { _resetEnvCache } from "./env";

const reviewedAt = new Date("2026-09-23T10:00:00.000Z");

function client(billingCycle: "MONTHLY" | "YEARLY" = "MONTHLY") {
  const verification = {
    id: "payment-1",
    userId: "user-1",
    planId: "plan-pro",
    amount: { toString: () => "100000" },
    billingCycle,
    currency: "IDR",
    reference: "BANK-001",
    status: "APPROVED",
    proofUrl: "/api/payment-verifications/payment-1/proof",
    proofStoragePath: "payment-proofs/user-1/payment-1.png",
    proofMimeType: "image/png",
    proofSizeBytes: BigInt(2048),
    proofChecksumSha256: "checksum",
    plan: {
      id: "plan-pro",
      name: "Pro",
      isActive: true,
      entitlements: [{ feature: "DEVICES", limitValue: BigInt(3) }],
    },
    user: { role: "USER", name: "Customer", email: "customer@example.com" },
  };
  return {
    paymentVerification: {
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      findUnique: vi.fn().mockResolvedValue(verification),
      update: vi.fn().mockResolvedValue(verification),
    },
    subscription: {
      upsert: vi.fn().mockResolvedValue({ id: "subscription-1", userId: "user-1", planId: "plan-pro", status: "ACTIVE" }),
      findUnique: vi.fn().mockResolvedValue({ id: "subscription-1", userId: "user-1", planId: "plan-pro", status: "ACTIVE" }),
    },
    subscriptionHistory: { create: vi.fn().mockResolvedValue({ id: "history-1" }) },
    promoRedemption: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
    user: { update: vi.fn().mockResolvedValue({ id: "user-1" }) },
    emailOutbox: { createMany: vi.fn().mockResolvedValue({ count: 1 }) },
  };
}

describe("billing period", () => {
  it("adds one month for a monthly cycle", () => {
    expect(billingPeriodEnd(new Date("2026-01-15T00:00:00.000Z"), "MONTHLY").toISOString())
      .toBe("2026-02-15T00:00:00.000Z");
  });

  it("adds twelve months for a yearly cycle", () => {
    expect(billingPeriodEnd(new Date("2026-01-15T00:00:00.000Z"), "YEARLY").toISOString())
      .toBe("2027-01-15T00:00:00.000Z");
  });

  it("clamps a yearly period to the last day of the target month", () => {
    // 29 February 2028 exists; the same day does not exist a year later.
    expect(billingPeriodEnd(new Date("2028-02-29T00:00:00.000Z"), "YEARLY").toISOString())
      .toBe("2029-02-28T00:00:00.000Z");
  });

  it("falls back to a month when the cycle is unrecognised", () => {
    expect(billingPeriodEnd(new Date("2026-01-15T00:00:00.000Z"), undefined as never).toISOString())
      .toBe("2026-02-15T00:00:00.000Z");
  });
});

describe("renewal period", () => {
  const now = new Date("2026-09-23T10:00:00.000Z");

  it("extends a same-plan renewal from the current end date", () => {
    const currentEndsAt = new Date("2026-10-10T10:00:00.000Z");
    const period = resolveSubscriptionPeriod({
      now,
      newPlanId: "plan-pro",
      cycle: "MONTHLY",
      current: { planId: "plan-pro", startsAt: new Date("2026-09-10T10:00:00.000Z"), endsAt: currentEndsAt },
      currentUsable: true,
    });

    expect(period.extendedExistingPeriod).toBe(true);
    expect(period.startsAt).toEqual(new Date("2026-09-10T10:00:00.000Z"));
    expect(period.endsAt).toEqual(new Date("2026-11-10T10:00:00.000Z"));
  });

  it("starts a plan change now instead of carrying the old plan forward", () => {
    const period = resolveSubscriptionPeriod({
      now,
      newPlanId: "plan-bisnis",
      cycle: "MONTHLY",
      current: { planId: "plan-starter", startsAt: new Date("2026-09-10T10:00:00.000Z"), endsAt: new Date("2026-10-10T10:00:00.000Z") },
      currentUsable: true,
    });

    expect(period.extendedExistingPeriod).toBe(false);
    expect(period.startsAt).toEqual(now);
    expect(period.endsAt).toEqual(new Date("2026-10-23T10:00:00.000Z"));
  });

  it("starts now when the current subscription is no longer usable", () => {
    const period = resolveSubscriptionPeriod({
      now,
      newPlanId: "plan-pro",
      cycle: "YEARLY",
      current: { planId: "plan-pro", startsAt: new Date("2025-01-01T00:00:00.000Z"), endsAt: new Date("2026-01-01T00:00:00.000Z") },
      currentUsable: false,
    });

    expect(period.extendedExistingPeriod).toBe(false);
    expect(period.startsAt).toEqual(now);
    expect(period.endsAt).toEqual(new Date("2027-09-23T10:00:00.000Z"));
  });
});

describe("manual payment verification", () => {
  beforeEach(() => {
    vi.stubEnv("DATABASE_URL", "mysql://test:test@localhost:3306/test");
    vi.stubEnv("AUTH_SECRET", "a".repeat(32));
    vi.stubEnv("ENCRYPTION_KEY", "b".repeat(64));
    vi.stubEnv("BASE_URL", "https://pesanpro.example.com");
    _resetEnvCache();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    _resetEnvCache();
  });

  it("atomically activates the paid plan when a proof is approved", async () => {
    const tx = client();
    const result = await reviewPaymentVerificationInTransaction(tx as never, {
      verificationId: "payment-1",
      status: "APPROVED",
      reviewNote: "Transfer verified",
      reviewerEmail: "admin@example.com",
      reviewedAt,
    });

    expect(tx.subscription.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId: "user-1" },
      update: expect.objectContaining({
        planId: "plan-pro",
        status: "ACTIVE",
        billingCycle: "MONTHLY",
        trialEndsAt: null,
        endsAt: new Date("2026-10-23T10:00:00.000Z"),
      }),
      create: expect.objectContaining({
        userId: "user-1",
        planId: "plan-pro",
        status: "ACTIVE",
        billingCycle: "MONTHLY",
        trialEndsAt: null,
        endsAt: new Date("2026-10-23T10:00:00.000Z"),
      }),
    }));
    expect(tx.subscriptionHistory.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: "user-1",
        planId: "plan-pro",
        status: "ACTIVE",
        reason: "payment_verification:payment-1",
      }),
    });
    expect(tx.user.update).toHaveBeenCalledWith({ where: { id: "user-1" }, data: { deviceLimit: 3 } });
    expect(tx.emailOutbox.createMany).toHaveBeenCalledWith(expect.objectContaining({
      data: [expect.objectContaining({
        eventKey: "payment-approved:payment-1:user-1",
        type: "PAYMENT_APPROVED",
        toEmail: "customer@example.com",
      })],
      skipDuplicates: true,
    }));
    expect(result.subscription).toMatchObject({ planId: "plan-pro", status: "ACTIVE" });
  });

  it("takes the per-user lock before reading the current subscription period", async () => {
    const tx = client();
    await reviewPaymentVerificationInTransaction(tx as never, {
      verificationId: "payment-1",
      status: "APPROVED",
      reviewNote: "Transfer verified",
      reviewerEmail: "admin@example.com",
      reviewedAt,
    });

    expect(tx.user.update.mock.invocationCallOrder[0]).toBeLessThan(tx.subscription.findUnique.mock.invocationCallOrder[0]);
  });

  it("grants a full year when the submission was yearly", async () => {
    const tx = client("YEARLY");
    await reviewPaymentVerificationInTransaction(tx as never, {
      verificationId: "payment-1",
      status: "APPROVED",
      reviewNote: "Yearly transfer verified",
      reviewerEmail: "admin@example.com",
      reviewedAt,
    });

    expect(tx.subscription.upsert).toHaveBeenCalledWith(expect.objectContaining({
      update: expect.objectContaining({
        billingCycle: "YEARLY",
        endsAt: new Date("2027-09-23T10:00:00.000Z"),
      }),
    }));
    expect(tx.subscriptionHistory.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        endsAt: new Date("2027-09-23T10:00:00.000Z"),
      }),
    });
    expect(tx.emailOutbox.createMany).toHaveBeenCalledWith(expect.objectContaining({
      data: [expect.objectContaining({
        eventKey: "payment-approved:payment-1:user-1",
        type: "PAYMENT_APPROVED",
      })],
      skipDuplicates: true,
    }));
  });

  it("extends a same-plan renewal instead of discarding the remaining paid days", async () => {
    const tx = client();
    tx.subscription.findUnique.mockResolvedValue({
      id: "subscription-1",
      userId: "user-1",
      planId: "plan-pro",
      status: "ACTIVE",
      startsAt: new Date("2026-09-10T10:00:00.000Z"),
      endsAt: new Date("2026-10-10T10:00:00.000Z"),
      trialEndsAt: null,
      graceEndsAt: null,
    });

    await reviewPaymentVerificationInTransaction(tx as never, {
      verificationId: "payment-1",
      status: "APPROVED",
      reviewNote: "Early renewal verified",
      reviewerEmail: "admin@example.com",
      reviewedAt,
    });

    expect(tx.subscription.upsert).toHaveBeenCalledWith(expect.objectContaining({
      update: expect.objectContaining({
        startsAt: new Date("2026-09-10T10:00:00.000Z"),
        endsAt: new Date("2026-11-10T10:00:00.000Z"),
      }),
    }));
    expect(tx.subscriptionHistory.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        startsAt: new Date("2026-09-10T10:00:00.000Z"),
        endsAt: new Date("2026-11-10T10:00:00.000Z"),
      }),
    });
  });

  it("does not change a subscription when a proof is rejected", async () => {
    const tx = client();
    await reviewPaymentVerificationInTransaction(tx as never, {
      verificationId: "payment-1",
      status: "REJECTED",
      reviewNote: "Reference not found",
      reviewerEmail: "admin@example.com",
      reviewedAt,
    });
    expect(tx.subscription.upsert).not.toHaveBeenCalled();
    expect(tx.subscriptionHistory.create).not.toHaveBeenCalled();
    expect(tx.emailOutbox.createMany).not.toHaveBeenCalled();
  });

  it("treats a repeated approval as an idempotent success", async () => {
    const tx = client();
    tx.paymentVerification.updateMany.mockResolvedValue({ count: 0 });
    const result = await reviewPaymentVerificationInTransaction(tx as never, {
      verificationId: "payment-1",
      status: "APPROVED",
      reviewNote: "Transfer verified",
      reviewerEmail: "admin@example.com",
      reviewedAt,
    });
    expect(result.idempotent).toBe(true);
    expect(result.subscription).toMatchObject({ status: "ACTIVE" });
    expect(tx.subscription.upsert).not.toHaveBeenCalled();
    expect(tx.subscriptionHistory.create).not.toHaveBeenCalled();
    expect(tx.emailOutbox.createMany).not.toHaveBeenCalled();
  });

  it("rejects a review that conflicts with the final status", async () => {
    const tx = client();
    tx.paymentVerification.updateMany.mockResolvedValue({ count: 0 });
    tx.paymentVerification.findUnique.mockResolvedValue({
      id: "payment-1",
      userId: "user-1",
      status: "REJECTED",
      plan: { id: "plan-pro", name: "Pro", isActive: true, entitlements: [] },
      user: { role: "USER", name: "Customer", email: "customer@example.com" },
    });
    await expect(reviewPaymentVerificationInTransaction(tx as never, {
      verificationId: "payment-1",
      status: "APPROVED",
      reviewNote: "Transfer verified",
      reviewerEmail: "admin@example.com",
      reviewedAt,
    })).rejects.toMatchObject({ code: "PAYMENT_NOT_PENDING" });
  });

  it("menghapus bukti di dalam transaksi hanya saat checkbox dicentang (#77)", async () => {
    const tx = client();

    const result = await reviewPaymentVerificationInTransaction(tx as never, {
      verificationId: "payment-1",
      status: "APPROVED",
      reviewNote: "Transfer verified",
      reviewerEmail: "admin@example.com",
      reviewedAt,
      deleteProof: true,
    });

    expect(tx.paymentVerification.update).toHaveBeenCalledWith({
      where: { id: "payment-1" },
      data: {
        proofUrl: null,
        proofStoragePath: null,
        proofMimeType: null,
        proofSizeBytes: null,
        proofChecksumSha256: null,
      },
    });
    expect(result.deletedProofStoragePath).toBe("payment-proofs/user-1/payment-1.png");
    expect(result.verification.proofUrl).toBeNull();
    expect(result.verification.proofStoragePath).toBeNull();
  });

  it("menyimpan bukti saat checkbox tidak dicentang (#77)", async () => {
    const tx = client();

    const result = await reviewPaymentVerificationInTransaction(tx as never, {
      verificationId: "payment-1",
      status: "REJECTED",
      reviewNote: "Reference not found",
      reviewerEmail: "admin@example.com",
      reviewedAt,
    });

    expect(tx.paymentVerification.update).not.toHaveBeenCalled();
    expect(result.deletedProofStoragePath).toBeNull();
    expect(result.verification.proofUrl).toBe("/api/payment-verifications/payment-1/proof");
  });
});

describe("review response serialization", () => {
  it("converts plan entitlement limits so the response can be JSON encoded", () => {
    const payload = serializeReviewResponse({
      verification: {
        id: "payment-1",
        amount: { toString: () => "149000" },
        proofStoragePath: "/var/private/proof.png",
        proofMimeType: "image/png",
        proofSizeBytes: BigInt(70),
        proofChecksumSha256: "abc",
        plan: {
          id: "plan_bisnis",
          name: "Bisnis",
          entitlements: [
            { feature: "DEVICES", limitValue: BigInt(2) },
            { feature: "API_ACCESS", limitValue: null },
          ],
        },
      },
      subscription: { id: "sub-1", status: "ACTIVE" },
      idempotent: false,
    });

    expect(payload.amount).toBe("149000");
    expect(payload.proofStoragePath).toBeUndefined();
    expect(payload.proofMimeType).toBeUndefined();
    expect(payload.proofSizeBytes).toBeUndefined();
    expect(payload.proofChecksumSha256).toBeUndefined();
    expect(payload.plan).toMatchObject({
      id: "plan_bisnis",
      entitlements: [
        { feature: "DEVICES", limitValue: "2" },
        { feature: "API_ACCESS", limitValue: null },
      ],
    });
    expect(payload.subscription).toEqual({ id: "sub-1", status: "ACTIVE" });
    expect(payload.idempotent).toBe(false);
    expect(() => JSON.stringify(payload)).not.toThrow();
  });

  it("keeps working when the verification has no plan attached", () => {
    const payload = serializeReviewResponse({
      verification: { id: "payment-2", amount: { toString: () => "75000" }, plan: null },
      subscription: null,
      idempotent: true,
    });

    expect(payload.plan).toBeNull();
    expect(payload.idempotent).toBe(true);
    expect(() => JSON.stringify(payload)).not.toThrow();
  });
});
