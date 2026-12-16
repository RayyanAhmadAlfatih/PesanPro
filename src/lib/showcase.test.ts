import { describe, expect, it } from "vitest";
import {
  anonymizeLeaderboard,
  buildShowcaseCaption,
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
