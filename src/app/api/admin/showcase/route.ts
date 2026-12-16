import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser, isAdmin } from "@/lib/api-auth";
import { prisma } from "@/lib/prisma";
import { buildShowcaseCaption, startOfMonthJakarta, type ShowcaseStats } from "@/lib/showcase";

/**
 * Agregat "Pamer" SuperAdmin untuk screenshot medsos. Hanya angka nyata
 * dari database; nama tenant hanya untuk leaderboard, tanpa email/nomor.
 * Fail closed: bukan SUPERADMIN = 403, sama seperti route admin lain.
 */
export async function GET(request: NextRequest) {
  const actor = await getAuthenticatedUser(request);
  if (!actor || !isAdmin(actor.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const now = new Date();
  const monthStart = startOfMonthJakarta(now);
  const sentStatuses = ["SENT", "DELIVERED", "READ"] as const;

  const [
    revenueTotal,
    revenueMonth,
    totalUsers,
    paidUsers,
    trialUsers,
    devicesConnected,
    devicesTotal,
    messagesSent,
    messagesReceived,
    broadcastsCompleted,
    autoRepliesTriggered,
    webhooksDelivered,
    leaderboardRows,
  ] = await Promise.all([
    prisma.paymentVerification.aggregate({
      where: { status: "APPROVED" },
      _sum: { amount: true },
      _count: { _all: true },
    }),
    prisma.paymentVerification.aggregate({
      where: {
        status: "APPROVED",
        OR: [{ reviewedAt: { gte: monthStart } }, { reviewedAt: null, createdAt: { gte: monthStart } }],
      },
      _sum: { amount: true },
    }),
    prisma.user.count({ where: { role: "USER", ownerId: null } }),
    prisma.subscription.count({
      where: {
        status: { in: ["ACTIVE", "GRACE_PERIOD"] },
        plan: { code: { not: "TRIAL" } },
        user: { role: "USER", ownerId: null },
      },
    }),
    prisma.subscription.count({
      where: {
        status: "TRIAL",
        OR: [{ trialEndsAt: null }, { trialEndsAt: { gt: now } }],
        user: { role: "USER", ownerId: null },
      },
    }),
    prisma.session.count({ where: { status: "CONNECTED" } }),
    prisma.session.count(),
    prisma.messageJob.count({ where: { status: { in: [...sentStatuses] } } }),
    prisma.message.count({ where: { fromMe: false } }),
    prisma.broadcastLog.count({ where: { status: "COMPLETED" } }),
    prisma.autoReplyTriggerLog.count({ where: { status: "ENQUEUED" } }),
    prisma.webhookDelivery.count({ where: { status: "SUCCEEDED" } }),
    prisma.messageJob.groupBy({
      by: ["tenantId"],
      where: { status: { in: [...sentStatuses] } },
      _count: { _all: true },
      orderBy: { _count: { tenantId: "desc" } },
      take: 5,
    }),
  ]);

  const tenantNames = leaderboardRows.length
    ? await prisma.user.findMany({
        where: { id: { in: leaderboardRows.map((row) => row.tenantId) } },
        select: { id: true, name: true },
      })
    : [];
  const nameById = new Map(tenantNames.map((user) => [user.id, user.name]));

  const stats: ShowcaseStats = {
    revenueTotal: Number(revenueTotal._sum.amount ?? 0),
    revenueThisMonth: Number(revenueMonth._sum.amount ?? 0),
    paymentCount: revenueTotal._count._all,
    totalUsers,
    paidUsers,
    trialUsers,
    devicesConnected,
    devicesTotal,
    messagesSent,
    messagesReceived,
    broadcastsCompleted,
    autoRepliesTriggered,
    webhooksDelivered,
    leaderboard: leaderboardRows.map((row) => ({
      name: nameById.get(row.tenantId)?.trim() || "Tenant",
      messagesSent: row._count._all,
    })),
  };

  return NextResponse.json({
    data: { ...stats, caption: buildShowcaseCaption(stats), generatedAt: now.toISOString() },
  });
}
