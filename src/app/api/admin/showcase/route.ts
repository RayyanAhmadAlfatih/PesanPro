import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { getAuthenticatedUser, isAdmin } from "@/lib/api-auth";
import { prisma } from "@/lib/prisma";
import {
  aggregateHourlyActivity,
  buildDeployRecommendation,
  buildShowcaseCaption,
  mergeTodayActivity,
  quietestHours,
  startOfDayJakarta,
  startOfMonthJakarta,
  type ShowcaseStats,
} from "@/lib/showcase";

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
  const todayStart = startOfDayJakarta(now);
  // 7 hari terakhir termasuk hari ini, mulai tengah malam Jakarta 6 hari lalu.
  const sevenDaysStart = new Date(todayStart.getTime() - 6 * 24 * 60 * 60 * 1000);
  // Pesan keluar hari ini: sentAt bila ada, selain itu createdAt.
  const sentTodayWhere: Prisma.MessageJobWhereInput = {
    status: { in: ["SENT", "DELIVERED", "READ"] },
    OR: [{ sentAt: { gte: todayStart } }, { sentAt: null, createdAt: { gte: todayStart } }],
  };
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
    messagesSentToday,
    messagesReceivedToday,
    sentTodayByTenant,
    receivedTodayBySession,
    sentTimestamps7Days,
    receivedTimestamps7Days,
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
    prisma.messageJob.count({ where: sentTodayWhere }),
    prisma.message.count({ where: { fromMe: false, timestamp: { gte: todayStart } } }),
    prisma.messageJob.groupBy({
      by: ["tenantId"],
      where: sentTodayWhere,
      _count: { _all: true },
      orderBy: { _count: { tenantId: "desc" } },
    }),
    prisma.message.groupBy({
      by: ["sessionId"],
      where: { fromMe: false, timestamp: { gte: todayStart } },
      _count: { _all: true },
      orderBy: { _count: { sessionId: "desc" } },
    }),
    prisma.messageJob.findMany({
      where: {
        status: { in: [...sentStatuses] },
        OR: [{ sentAt: { gte: sevenDaysStart } }, { sentAt: null, createdAt: { gte: sevenDaysStart } }],
      },
      select: { sentAt: true, createdAt: true },
    }),
    prisma.message.findMany({
      where: { fromMe: false, timestamp: { gte: sevenDaysStart } },
      select: { timestamp: true },
    }),
  ]);

  // Pesan masuk tidak punya tenantId; pemiliknya lewat Session.userId.
  const sessionOwners = receivedTodayBySession.length
    ? await prisma.session.findMany({
        where: { id: { in: receivedTodayBySession.map((row) => row.sessionId) } },
        select: { id: true, userId: true },
      })
    : [];
  const ownerBySession = new Map(sessionOwners.map((session) => [session.id, session.userId]));
  const receivedTodayByTenant = new Map<string, number>();
  for (const row of receivedTodayBySession) {
    const tenantId = ownerBySession.get(row.sessionId);
    if (!tenantId) continue;
    receivedTodayByTenant.set(tenantId, (receivedTodayByTenant.get(tenantId) ?? 0) + row._count._all);
  }
  const activityToday = mergeTodayActivity(
    sentTodayByTenant.map((row) => ({ tenantId: row.tenantId, count: row._count._all })),
    [...receivedTodayByTenant].map(([tenantId, count]) => ({ tenantId, count })),
  );

  const namedTenantIds = [
    ...new Set([
      ...leaderboardRows.map((row) => row.tenantId),
      ...activityToday.slice(0, 20).map((row) => row.tenantId),
    ]),
  ];
  const tenantNames = namedTenantIds.length
    ? await prisma.user.findMany({
        where: { id: { in: namedTenantIds } },
        select: { id: true, name: true },
      })
    : [];
  const nameById = new Map(tenantNames.map((user) => [user.id, user.name]));

  const hourlyActivity7Days = aggregateHourlyActivity(
    sentTimestamps7Days.map((row) => row.sentAt ?? row.createdAt),
    receivedTimestamps7Days.map((row) => row.timestamp),
  );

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
    messagesSentToday,
    messagesReceivedToday,
    activeUserCountToday: activityToday.length,
    activeUsersToday: activityToday.slice(0, 20).map((row) => ({
      name: nameById.get(row.tenantId)?.trim() || "Tenant",
      messagesSentToday: row.messagesSentToday,
      messagesReceivedToday: row.messagesReceivedToday,
    })),
    hourlyActivity7Days,
    quietestHours: quietestHours(hourlyActivity7Days, 3),
    deployRecommendation: buildDeployRecommendation(hourlyActivity7Days),
  };

  return NextResponse.json({
    data: { ...stats, caption: buildShowcaseCaption(stats), generatedAt: now.toISOString() },
  });
}
