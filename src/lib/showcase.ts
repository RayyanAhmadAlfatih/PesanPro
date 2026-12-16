import { formatRupiah } from "./promo-pricing";

/**
 * Agregat "Pamer" SuperAdmin: angka nyata dari database untuk screenshot
 * medsos. File ini hanya logika murni (caption, anonimisasi, awal bulan);
 * query database ada di route /api/admin/showcase. Tidak ada data pribadi
 * (email/nomor) yang boleh masuk ke sini.
 */

export type ShowcaseLeaderboardEntry = {
  name: string;
  messagesSent: number;
};

export type ShowcaseStats = {
  revenueTotal: number;
  revenueThisMonth: number;
  paymentCount: number;
  totalUsers: number;
  paidUsers: number;
  trialUsers: number;
  devicesConnected: number;
  devicesTotal: number;
  messagesSent: number;
  messagesReceived: number;
  broadcastsCompleted: number;
  autoRepliesTriggered: number;
  webhooksDelivered: number;
  leaderboard: ShowcaseLeaderboardEntry[];
};

const NUMBER = new Intl.NumberFormat("id-ID");

export function formatCount(value: number): string {
  return NUMBER.format(Math.max(0, Math.trunc(value)));
}

/** Awal bulan berjalan di Asia/Jakarta (UTC+7, tanpa DST), sebagai Date UTC. */
export function startOfMonthJakarta(now = new Date()): Date {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  return new Date(Date.UTC(year, month - 1, 1, -7, 0, 0, 0));
}

/** Sembunyikan nama tenant jadi "Tenant 1..5" untuk screenshot aman. */
export function anonymizeLeaderboard(
  leaderboard: ShowcaseLeaderboardEntry[],
  hideNames: boolean,
): ShowcaseLeaderboardEntry[] {
  if (!hideNames) return leaderboard;
  return leaderboard.map((entry, index) => ({
    name: `Tenant ${index + 1}`,
    messagesSent: entry.messagesSent,
  }));
}

/** Caption medsos siap salin. Tanpa nama tenant, aman dibagikan apa adanya. */
export function buildShowcaseCaption(stats: ShowcaseStats): string {
  const lines = [
    "Alhamdulillah, PesanPro terus jalan. Ini angka nyatanya:",
    "",
    `Pemasukan disetujui: ${formatRupiah(stats.revenueTotal)} dari ${formatCount(stats.paymentCount)} pembayaran (bulan ini ${formatRupiah(stats.revenueThisMonth)})`,
    `Pengguna: ${formatCount(stats.totalUsers)} total, ${formatCount(stats.paidUsers)} berbayar aktif, ${formatCount(stats.trialUsers)} lagi masa coba`,
    `Perangkat WhatsApp tersambung: ${formatCount(stats.devicesConnected)} dari ${formatCount(stats.devicesTotal)}`,
    `Pesan terkirim: ${formatCount(stats.messagesSent)} · pesan masuk: ${formatCount(stats.messagesReceived)}`,
    `Broadcast selesai: ${formatCount(stats.broadcastsCompleted)} · balasan otomatis terpicu: ${formatCount(stats.autoRepliesTriggered)} · webhook terkirim: ${formatCount(stats.webhooksDelivered)}`,
    "",
    "WA gateway unofficial buat usaha, mulai 20 ribuan/bulan, didampingi sampai berhasil kirim pesan pertama.",
  ];
  return lines.join("\n");
}
