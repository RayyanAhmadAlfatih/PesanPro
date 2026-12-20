import { PaymentVerificationStatus, type BillingCycle, type Prisma } from "@prisma/client";
import { deriveSubscriptionStatus, isSubscriptionUsable } from "./billing";
import { queuePaymentApprovedEmail } from "./email-notifications";

type ReviewStatus = Exclude<PaymentVerificationStatus, "PENDING">;

export const BILLING_CYCLE_MONTHS: Record<BillingCycle, number> = {
  MONTHLY: 1,
  YEARLY: 12,
};

export class PaymentVerificationReviewError extends Error {
  constructor(
    public readonly code: "PAYMENT_NOT_PENDING" | "PAYMENT_PLAN_UNAVAILABLE" | "PAYMENT_USER_INVALID",
    message: string,
  ) {
    super(message);
    this.name = "PaymentVerificationReviewError";
  }
}

export function addBillingMonths(startsAt: Date, months: number) {
  const result = new Date(startsAt);
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(day, lastDay));
  return result;
}

export function addOneBillingMonth(startsAt: Date) {
  return addBillingMonths(startsAt, 1);
}

export function billingPeriodEnd(startsAt: Date, cycle: BillingCycle) {
  // Falls back to a month for an unrecognised value, so a row read before the
  // cycle column existed can never produce an invalid end date.
  return addBillingMonths(startsAt, BILLING_CYCLE_MONTHS[cycle] ?? BILLING_CYCLE_MONTHS.MONTHLY);
}

/**
 * Decide the paid window for an approved payment.
 *
 * A renewal of the same plan starts where the current paid window ends, so a
 * customer who pays a few days early keeps the days they already paid for.
 * A plan change or an expired subscription starts now. `startsAt` is kept for
 * a renewal because it anchors the monthly usage counter; moving it would
 * reset the quota in the middle of a period.
 */
export function resolveSubscriptionPeriod(input: {
  now: Date;
  newPlanId: string;
  cycle: BillingCycle;
  current: { planId: string; startsAt: Date; endsAt: Date | null } | null;
  currentUsable: boolean;
}) {
  const months = BILLING_CYCLE_MONTHS[input.cycle] ?? BILLING_CYCLE_MONTHS.MONTHLY;
  const samePlan = Boolean(
    input.current
    && input.currentUsable
    && input.current.planId === input.newPlanId,
  );
  if (samePlan && input.current?.endsAt && input.current.endsAt > input.now) {
    return {
      startsAt: input.current.startsAt,
      endsAt: addBillingMonths(input.current.endsAt, months),
      extendedExistingPeriod: true,
    };
  }
  return {
    startsAt: input.now,
    endsAt: addBillingMonths(input.now, months),
    extendedExistingPeriod: false,
  };
}

export async function reviewPaymentVerificationInTransaction(
  tx: Prisma.TransactionClient,
  input: {
    verificationId: string;
    status: ReviewStatus;
    reviewNote: string;
    reviewerEmail: string;
    reviewedAt: Date;
    // Temuan audit 13 Des 2026 (#77): bukti hanya dihapus kalau admin
    // mencentangnya per kasus. Default false supaya pemanggil lama tetap aman.
    deleteProof?: boolean;
  },
) {
  const claimed = await tx.paymentVerification.updateMany({
    where: { id: input.verificationId, status: "PENDING" },
    data: {
      status: input.status,
      reviewNote: input.reviewNote,
      reviewerEmail: input.reviewerEmail,
      reviewedAt: input.reviewedAt,
    },
  });
  if (claimed.count !== 1) {
    const existing = await tx.paymentVerification.findUnique({
      where: { id: input.verificationId },
      include: {
        user: { select: { role: true, name: true, email: true } },
        plan: { include: { entitlements: { where: { feature: "DEVICES" } } } },
      },
    });
    if (!existing || existing.status !== input.status) {
      throw new PaymentVerificationReviewError("PAYMENT_NOT_PENDING", "Payment verification has already been reviewed");
    }
    const subscription = input.status === "APPROVED"
      ? await tx.subscription.findUnique({ where: { userId: existing.userId } })
      : null;
    return { verification: existing, subscription, idempotent: true, deletedProofStoragePath: null };
  }

  const verification = await tx.paymentVerification.findUnique({
    where: { id: input.verificationId },
    include: {
      user: { select: { role: true, name: true, email: true } },
      plan: { include: { entitlements: { where: { feature: "DEVICES" } } } },
    },
  });
  if (!verification) {
    throw new PaymentVerificationReviewError("PAYMENT_NOT_PENDING", "Payment verification not found after review");
  }
  // Bukti dihapus di dalam transaksi yang sama dengan keputusan review, supaya
  // URL/API bukti berhenti melayani file tepat saat status berubah. File fisik
  // baru dihapus setelah transaksi commit (lihat route): kegagalan hapus file
  // tidak boleh membatalkan keputusan pembayaran yang sudah sah.
  const deletedProofStoragePath = input.deleteProof ? verification.proofStoragePath ?? null : null;
  if (input.deleteProof) {
    await tx.paymentVerification.update({
      where: { id: verification.id },
      data: {
        proofUrl: null,
        proofStoragePath: null,
        proofMimeType: null,
        proofSizeBytes: null,
        proofChecksumSha256: null,
      },
    });
    verification.proofUrl = null;
    verification.proofStoragePath = null;
    verification.proofMimeType = null;
    verification.proofSizeBytes = null;
    verification.proofChecksumSha256 = null;
  }
  if (input.status !== "APPROVED") {
    // Pembayaran ditolak/dibatalkan: kunci kuota promo dikembalikan supaya
    // voucher bisa dipakai lagi.
    await tx.promoRedemption.updateMany({
      where: { paymentVerificationId: verification.id, status: "RESERVED" },
      data: { status: "RELEASED" },
    });
    return { verification, subscription: null, idempotent: false, deletedProofStoragePath };
  }
  if (verification.user.role !== "USER") {
    throw new PaymentVerificationReviewError("PAYMENT_USER_INVALID", "Payment owner is not an active customer account");
  }
  if (!verification.plan || !verification.plan.isActive) {
    throw new PaymentVerificationReviewError("PAYMENT_PLAN_UNAVAILABLE", "The selected plan is no longer active");
  }

  // Serialize paid-plan writers for this customer before reading the current
  // period. Without this user-row lock, two different approvals can both read
  // the same snapshot and deadlock or extend from a stale period.
  // updatedAt is the only field written; sessionVersion is deliberately untouched.
  await tx.user.update({
    where: { id: verification.userId },
    data: { updatedAt: input.reviewedAt },
  });

  // One approved payment buys one month or one year, whichever the customer
  // actually paid for. The cycle is read from the submission, never inferred
  // from the amount. A same-plan renewal extends the current paid window
  // instead of restarting it, so early renewals do not lose paid days.
  const currentSubscription = await tx.subscription.findUnique({
    where: { userId: verification.userId },
    select: {
      planId: true, status: true, startsAt: true, endsAt: true, trialEndsAt: true, graceEndsAt: true,
      lockedMonthlyPrice: true, lockedYearlyPrice: true,
    },
  });
  const currentStatus = currentSubscription ? deriveSubscriptionStatus(currentSubscription, input.reviewedAt) : null;
  const period = resolveSubscriptionPeriod({
    now: input.reviewedAt,
    newPlanId: verification.plan.id,
    cycle: verification.billingCycle,
    current: currentSubscription,
    currentUsable: currentStatus ? isSubscriptionUsable(currentStatus) : false,
  });
  // Harga normal dikunci saat pembelian pertama. Perpanjangan paket yang sama
  // memakai harga terkunci itu, bukan harga Plan terbaru. Pindah paket
  // mengunci harga paket baru pada saat pembelian.
  const samePlan = currentSubscription?.planId === verification.plan.id;
  const lockedMonthlyPrice = (samePlan ? currentSubscription?.lockedMonthlyPrice : null)
    ?? verification.listMonthlyPrice
    ?? verification.plan.priceMonthly;
  const lockedYearlyPrice = (samePlan ? currentSubscription?.lockedYearlyPrice : null)
    ?? verification.listYearlyPrice
    ?? verification.plan.priceYearly;
  const subscription = await tx.subscription.upsert({
    where: { userId: verification.userId },
    update: {
      planId: verification.plan.id,
      status: "ACTIVE",
      billingCycle: verification.billingCycle,
      startsAt: period.startsAt,
      trialEndsAt: null,
      endsAt: period.endsAt,
      graceEndsAt: null,
      lockedMonthlyPrice,
      lockedYearlyPrice,
    },
    create: {
      userId: verification.userId,
      planId: verification.plan.id,
      status: "ACTIVE",
      billingCycle: verification.billingCycle,
      startsAt: period.startsAt,
      trialEndsAt: null,
      endsAt: period.endsAt,
      graceEndsAt: null,
      lockedMonthlyPrice,
      lockedYearlyPrice,
    },
  });
  await tx.subscriptionHistory.create({
    data: {
      userId: verification.userId,
      planId: verification.plan.id,
      status: "ACTIVE",
      reason: `payment_verification:${verification.id}`,
      startsAt: period.startsAt,
      endsAt: period.endsAt,
      graceEndsAt: null,
    },
  });
  await tx.promoRedemption.updateMany({
    where: { paymentVerificationId: verification.id, status: "RESERVED" },
    data: { status: "APPROVED" },
  });

  const deviceLimit = verification.plan.entitlements[0]?.limitValue;
  if (deviceLimit !== undefined && deviceLimit !== null) {
    await tx.user.update({
      where: { id: verification.userId },
      data: { deviceLimit: Number(deviceLimit) },
    });
  }
  await queuePaymentApprovedEmail(tx, {
    verificationId: verification.id,
    userId: verification.userId,
    userName: verification.user.name,
    userEmail: verification.user.email,
    planName: verification.plan.name,
    amount: verification.amount.toString(),
    currency: verification.currency,
    reference: verification.reference ?? verification.id,
    approvedAt: input.reviewedAt,
    activeUntil: period.endsAt,
  });
  return { verification, subscription, idempotent: false, deletedProofStoragePath };
}

/**
 * Builds the JSON body for the admin review endpoint.
 *
 * The verification carries the plan with its entitlements, and
 * `PlanEntitlement.limitValue` is a BigInt. Serialising it directly made the
 * route throw after the transaction had already committed, so the admin saw an
 * error while the payment was in fact approved. Limits are converted to strings
 * here, the same way the plan endpoints do it.
 */
export function serializeReviewResponse<
  V extends {
    amount: { toString(): string };
    proofStoragePath?: string | null;
    proofMimeType?: string | null;
    proofSizeBytes?: bigint | null;
    proofChecksumSha256?: string | null;
    plan?: { entitlements?: ReadonlyArray<{ limitValue?: bigint | null }> } | null;
  },
  S,
>(input: { verification: V; subscription: S; idempotent: boolean }) {
  const payload: Record<string, unknown> = { ...input.verification };
  delete payload.proofStoragePath;
  delete payload.proofMimeType;
  delete payload.proofSizeBytes;
  delete payload.proofChecksumSha256;
  payload.amount = input.verification.amount.toString();
  const plan = input.verification.plan;
  if (plan) {
    payload.plan = {
      ...plan,
      entitlements: (plan.entitlements ?? []).map((item) => ({
        ...item,
        limitValue: item.limitValue?.toString() ?? null,
      })),
    };
  }
  payload.subscription = input.subscription;
  payload.idempotent = input.idempotent;
  return payload;
}
