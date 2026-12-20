import { Prisma, type SubscriptionStatus } from "@prisma/client";
import { MessageJobError } from "./message-job-errors";

export interface ApplyAdminSubscriptionInput {
  userId: string;
  planId: string;
  status: SubscriptionStatus;
  endsAt: Date | null;
  graceEndsAt: Date | null;
  reason: string;
}

/**
 * Satu tempat untuk menetapkan paket dan masa berlaku tenant oleh admin.
 * Dipakai endpoint ubah langganan dan endpoint pembuatan akun, selalu di dalam
 * transaksi pemanggil: cek target USER, cek paket aktif, buka kunci harga saat
 * pindah paket, catat riwayat, dan selaraskan batas perangkat.
 */
export async function applyAdminSubscriptionInTransaction(
  tx: Prisma.TransactionClient,
  input: ApplyAdminSubscriptionInput,
) {
  const user = await tx.user.findUnique({
    where: { id: input.userId },
    select: { role: true },
  });
  if (!user || user.role !== "USER") {
    throw new MessageJobError("USER_NOT_FOUND", "User not found", 404, false);
  }

  // Share the per-user mutex with payment approval so both paths calculate
  // from the latest committed subscription instead of racing each other.
  // Do not increment sessionVersion here; the existing update below owns that.
  await tx.user.update({
    where: { id: input.userId },
    data: { updatedAt: new Date() },
  });

  const plan = await tx.plan.findUnique({
    where: { id: input.planId },
    include: { entitlements: { where: { feature: "DEVICES" } } },
  });
  if (!plan || !plan.isActive) {
    throw new MessageJobError("PLAN_NOT_FOUND", "Plan was not found or is inactive", 404, false);
  }

  // Harga terkunci hanya berlaku untuk paket yang dibeli saat itu. Kalau admin
  // memindahkan tenant ke paket lain, kunci lama dibuka supaya perpanjangan
  // berikutnya memakai harga paket baru. Paket yang sama tidak menyentuh kunci.
  const existing = await tx.subscription.findUnique({
    where: { userId: input.userId },
    select: { planId: true },
  });
  const planChanged = Boolean(existing && existing.planId !== plan.id);
  const startsAt = new Date();

  const subscription = await tx.subscription.upsert({
    where: { userId: input.userId },
    update: {
      planId: plan.id,
      status: input.status,
      startsAt,
      trialEndsAt: null,
      endsAt: input.endsAt,
      graceEndsAt: input.graceEndsAt,
      ...(planChanged ? { lockedMonthlyPrice: null, lockedYearlyPrice: null } : {}),
    },
    create: {
      userId: input.userId,
      planId: plan.id,
      status: input.status,
      startsAt,
      trialEndsAt: null,
      endsAt: input.endsAt,
      graceEndsAt: input.graceEndsAt,
    },
  });
  await tx.subscriptionHistory.create({
    data: {
      userId: input.userId,
      planId: plan.id,
      status: input.status,
      reason: input.reason,
      startsAt: subscription.startsAt,
      endsAt: input.endsAt,
      graceEndsAt: input.graceEndsAt,
    },
  });

  const limits = new Map(plan.entitlements.map((item) => [item.feature, item.limitValue]));
  const deviceLimit = limits.get("DEVICES");
  await tx.user.update({
    where: { id: input.userId },
    data: {
      ...(deviceLimit !== undefined && deviceLimit !== null ? { deviceLimit: Number(deviceLimit) } : {}),
      sessionVersion: { increment: 1 },
    },
  });
  return subscription;
}
