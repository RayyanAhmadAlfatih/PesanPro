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

export type ShowcaseActiveUserToday = {
  name: string;
  messagesSentToday: number;
  messagesReceivedToday: number;
};

export type ShowcaseHourlyActivity = {
  hour: number;
  messagesSent: number;
  messagesReceived: number;
  total: number;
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
  messagesSentToday: number;
  messagesReceivedToday: number;
  activeUserCountToday: number;
  activeUsersToday: ShowcaseActiveUserToday[];
  hourlyActivity7Days: ShowcaseHourlyActivity[];
  quietestHours: number[];
  deployRecommendation: string;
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

/** Awal hari berjalan di Asia/Jakarta (UTC+7, tanpa DST), sebagai Date UTC. */
export function startOfDayJakarta(now = new Date()): Date {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  const day = Number(parts.find((part) => part.type === "day")?.value);
  return new Date(Date.UTC(year, month - 1, day, -7, 0, 0, 0));
}

/**
 * Gabungkan hitungan pesan keluar dan masuk hari ini per tenant, urut total
 * terbanyak. Input hanya id tenant + hitungan; nama ditempel di route.
 */
export function mergeTodayActivity(
  sent: Array<{ tenantId: string; count: number }>,
  received: Array<{ tenantId: string; count: number }>,
): Array<{ tenantId: string; messagesSentToday: number; messagesReceivedToday: number }> {
  const byTenant = new Map<string, { tenantId: string; messagesSentToday: number; messagesReceivedToday: number }>();
  for (const row of sent) {
    const entry = byTenant.get(row.tenantId) ?? { tenantId: row.tenantId, messagesSentToday: 0, messagesReceivedToday: 0 };
    entry.messagesSentToday += row.count;
    byTenant.set(row.tenantId, entry);
  }
  for (const row of received) {
    const entry = byTenant.get(row.tenantId) ?? { tenantId: row.tenantId, messagesSentToday: 0, messagesReceivedToday: 0 };
    entry.messagesReceivedToday += row.count;
    byTenant.set(row.tenantId, entry);
  }
  return [...byTenant.values()]
    .filter((entry) => entry.messagesSentToday + entry.messagesReceivedToday > 0)
    .sort((a, b) => b.messagesSentToday + b.messagesReceivedToday - (a.messagesSentToday + a.messagesReceivedToday));
}

/** Sembunyikan nama user aktif hari ini jadi "Tenant 1..n" untuk screenshot aman. */
export function anonymizeActiveUsers(
  activeUsers: ShowcaseActiveUserToday[],
  hideNames: boolean,
): ShowcaseActiveUserToday[] {
  if (!hideNames) return activeUsers;
  return activeUsers.map((entry, index) => ({ ...entry, name: `Tenant ${index + 1}` }));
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

/** Jam Asia/Jakarta (UTC+7, tanpa DST) dari sebuah waktu. */
export function jakartaHour(date: Date): number {
  return (date.getUTCHours() + 7) % 24;
}

/** Agregasi pesan keluar+masuk per jam Jakarta, selalu 24 entri jam 0..23. */
export function aggregateHourlyActivity(
  sentTimestamps: Date[],
  receivedTimestamps: Date[],
): ShowcaseHourlyActivity[] {
  const hourly: ShowcaseHourlyActivity[] = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    messagesSent: 0,
    messagesReceived: 0,
    total: 0,
  }));
  for (const timestamp of sentTimestamps) {
    const entry = hourly[jakartaHour(timestamp)];
    entry.messagesSent += 1;
    entry.total += 1;
  }
  for (const timestamp of receivedTimestamps) {
    const entry = hourly[jakartaHour(timestamp)];
    entry.messagesReceived += 1;
    entry.total += 1;
  }
  return hourly;
}

/** Jam paling sepi (total terkecil), urut dari yang paling sepi. */
export function quietestHours(hourly: ShowcaseHourlyActivity[], count = 3): number[] {
  return [...hourly]
    .sort((a, b) => a.total - b.total || a.hour - b.hour)
    .slice(0, count)
    .map((entry) => entry.hour);
}

export function formatHourJakarta(hour: number): string {
  return `${String(hour).padStart(2, "0")}.00`;
}

/** Rekomendasi jam deploy dari 3 jam paling sepi 7 hari terakhir. */
export function buildDeployRecommendation(hourly: ShowcaseHourlyActivity[]): string {
  const quiet = quietestHours(hourly, 3);
  const total = hourly.reduce((sum, entry) => sum + entry.total, 0);
  if (total === 0) {
    return "Belum ada pesan 7 hari terakhir, deploy kapan saja aman dari sisi lalu lintas pesan.";
  }
  const labels = quiet.map((hour) => `${formatHourJakarta(hour)} WIB`).join(", ");
  const quietTotal = quiet.reduce((sum, hour) => sum + (hourly[hour]?.total ?? 0), 0);
  return `Jam deploy teraman: ${labels}. Tiga jam itu paling sepi 7 hari terakhir (total ${formatCount(quietTotal)} pesan keluar+masuk).`;
}
