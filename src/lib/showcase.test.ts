import { describe, expect, it } from "vitest";
import {
  aggregateHourlyActivity,
  anonymizeActiveUsers,
  anonymizeLeaderboard,
  buildDeployRecommendation,
  buildShowcaseCaption,
  jakartaHour,
  mergeTodayActivity,
  quietestHours,
  startOfDayJakarta,
  startOfMonthJakarta,
  type ShowcaseStats,
} from "./showcase";

const stats: ShowcaseStats = {
  revenueTotal: 119000,
  revenueThisMonth: 20000,
  paymentCount: 3,
  totalUsers: 12,
  paidUsers: 2,
  trialUsers: 4,
  devicesConnected: 5,
  devicesTotal: 7,
  messagesSent: 12345,
  messagesReceived: 678,
  broadcastsCompleted: 9,
  autoRepliesTriggered: 42,
  webhooksDelivered: 100,
  leaderboard: [
    { name: "Toko Berkah", messagesSent: 5000 },
    { name: "Laundry Wangi", messagesSent: 3000 },
  ],
  messagesSentToday: 120,
  messagesReceivedToday: 45,
  activeUserCountToday: 2,
  activeUsersToday: [
    { name: "Toko Berkah", messagesSentToday: 100, messagesReceivedToday: 30 },
    { name: "Laundry Wangi", messagesSentToday: 20, messagesReceivedToday: 15 },
  ],
  hourlyActivity7Days: aggregateHourlyActivity([], []),
  quietestHours: [0, 1, 2],
  deployRecommendation: "Belum ada pesan 7 hari terakhir, deploy kapan saja aman dari sisi lalu lintas pesan.",
};

describe("showcase", () => {
  it("builds a caption with real formatted numbers and no tenant names", () => {
    const caption = buildShowcaseCaption(stats);
    expect(caption).toContain("Rp119.000");
    expect(caption).toContain("3 pembayaran");
    expect(caption).toContain("bulan ini Rp20.000");
    expect(caption).toContain("12 total, 2 berbayar aktif, 4 lagi masa coba");
    expect(caption).toContain("Pesan terkirim: 12.345");
    expect(caption).not.toContain("Toko Berkah");
    expect(caption).not.toContain("@");
  });

  it("anonymizes leaderboard names only when asked", () => {
    expect(anonymizeLeaderboard(stats.leaderboard, true)).toEqual([
      { name: "Tenant 1", messagesSent: 5000 },
      { name: "Tenant 2", messagesSent: 3000 },
    ]);
    expect(anonymizeLeaderboard(stats.leaderboard, false)).toEqual(stats.leaderboard);
  });

  it("merges today activity per tenant, busiest first, and anonymizes it", () => {
    const merged = mergeTodayActivity(
      [
        { tenantId: "a", count: 10 },
        { tenantId: "b", count: 50 },
      ],
      [
        { tenantId: "a", count: 45 },
        { tenantId: "c", count: 5 },
      ],
    );
    expect(merged).toEqual([
      { tenantId: "a", messagesSentToday: 10, messagesReceivedToday: 45 },
      { tenantId: "b", messagesSentToday: 50, messagesReceivedToday: 0 },
      { tenantId: "c", messagesSentToday: 0, messagesReceivedToday: 5 },
    ]);
    expect(anonymizeActiveUsers(stats.activeUsersToday, true).map((entry) => entry.name)).toEqual([
      "Tenant 1",
      "Tenant 2",
    ]);
    expect(anonymizeActiveUsers(stats.activeUsersToday, false)).toEqual(stats.activeUsersToday);
    // Caption tidak berubah: aktivitas hari ini tidak ikut ke medsos.
    expect(buildShowcaseCaption(stats)).not.toContain("hari ini 120");
  });

  it("aggregates hourly activity in Jakarta time and finds quiet hours", () => {
    // 02:18 UTC = 09:18 WIB; 17:30 UTC = 00:30 WIB hari berikutnya.
    expect(jakartaHour(new Date("2026-12-17T02:18:00Z"))).toBe(9);
    expect(jakartaHour(new Date("2026-12-16T17:30:00Z"))).toBe(0);
    const hourly = aggregateHourlyActivity(
      [new Date("2026-12-17T02:18:00Z"), new Date("2026-12-17T02:40:00Z")],
      [new Date("2026-12-16T17:30:00Z")],
    );
    expect(hourly).toHaveLength(24);
    expect(hourly[9]).toEqual({ hour: 9, messagesSent: 2, messagesReceived: 0, total: 2 });
    expect(hourly[0]).toEqual({ hour: 0, messagesSent: 0, messagesReceived: 1, total: 1 });
    const quiet = quietestHours(hourly, 3);
    expect(quiet).toEqual([1, 2, 3]);
    expect(buildDeployRecommendation(hourly)).toContain("01.00 WIB, 02.00 WIB, 03.00 WIB");
    expect(buildDeployRecommendation(aggregateHourlyActivity([], []))).toContain("Belum ada pesan");
  });

  it("computes start of day in Asia/Jakarta", () => {
    // 2026-12-17 09:18 WIB = 02:18 UTC; awal hari Jakarta = 16 Des 17:00 UTC.
    expect(startOfDayJakarta(new Date("2026-12-17T02:18:00Z")).toISOString()).toBe(
      "2026-12-16T17:00:00.000Z",
    );
    // Tepat sesudah tengah malam Jakarta sudah hari berikutnya.
    expect(startOfDayJakarta(new Date("2026-12-16T17:30:00Z")).toISOString()).toBe(
      "2026-12-16T17:00:00.000Z",
    );
  });

  it("computes start of month in Asia/Jakarta", () => {
    // 2026-12-16 13:35 WIB = 06:35 UTC; awal bulan Jakarta = 30 Nov 17:00 UTC.
    expect(startOfMonthJakarta(new Date("2026-12-16T06:35:00Z")).toISOString()).toBe(
      "2026-11-30T17:00:00.000Z",
    );
    // Tepat sesudah tengah malam Jakarta tanggal 1 masih bulan yang sama.
    expect(startOfMonthJakarta(new Date("2026-12-31T17:30:00Z")).toISOString()).toBe(
      "2026-12-31T17:00:00.000Z",
    );
  });
});
