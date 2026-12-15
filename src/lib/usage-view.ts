/**
 * Ringkasan pemakaian untuk kartu trial (#76) dan indikator navbar.
 * Satu tempat hitung supaya dashboard dan navbar tidak pernah beda angka:
 * keduanya membaca snapshot tagihan + penghitung pemakaian yang sama
 * dengan halaman Tagihan.
 */

export interface UsageEntitlement {
  feature: string;
  enabled: boolean;
  limit: string | number | null;
}

export interface UsageCounter {
  feature: string;
  consumed: string | number;
  reserved: string | number;
}

export type UsageTone = "normal" | "warning" | "danger";

export interface UsageView {
  isTrial: boolean;
  /** consumed + reserved: kuota yang sudah terpakai atau sedang dipegang antrean. */
  messagesUsed: number;
  /** consumed saja: pesan yang benar-benar sudah terkirim, untuk checklist. */
  messagesSent: number;
  messagesLimit: number | null;
  broadcastsUsed: number;
  broadcastsLimit: number | null;
  devicesLimit: number | null;
  /** 0-100, dibulatkan. Null kalau paketnya tanpa batas pesan. */
  percent: number | null;
  tone: UsageTone;
  /** Sisa hari masa coba/paket, dibulatkan ke atas. Null kalau tanpa tanggal akhir. */
  daysLeft: number | null;
  /** Peringatan kartu trial: sisa <= 3 hari atau pemakaian > 80%. */
  showTrialWarning: boolean;
}

function toNumber(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function entitlementLimit(
  entitlements: UsageEntitlement[],
  feature: string,
): number | null {
  const item = entitlements.find((entry) => entry.feature === feature);
  if (!item || !item.enabled) return null;
  return toNumber(item.limit);
}

export function usedFor(usage: UsageCounter[], feature: string): number {
  const item = usage.find((entry) => entry.feature === feature);
  if (!item) return 0;
  return (toNumber(item.consumed) ?? 0) + (toNumber(item.reserved) ?? 0);
}

export function consumedFor(usage: UsageCounter[], feature: string): number {
  const item = usage.find((entry) => entry.feature === feature);
  if (!item) return 0;
  return toNumber(item.consumed) ?? 0;
}

export function usagePercent(used: number, limit: number | null): number | null {
  if (limit === null || limit <= 0) return null;
  return Math.min(100, Math.round((used / limit) * 100));
}

export function usageTone(percent: number | null): UsageTone {
  if (percent === null) return "normal";
  if (percent >= 95) return "danger";
  if (percent > 80) return "warning";
  return "normal";
}

export function daysLeftUntil(end: Date | string | null | undefined, now = new Date()): number | null {
  if (!end) return null;
  const endDate = end instanceof Date ? end : new Date(end);
  if (Number.isNaN(endDate.getTime())) return null;
  const diffMs = endDate.getTime() - now.getTime();
  if (diffMs <= 0) return 0;
  return Math.ceil(diffMs / (24 * 60 * 60 * 1000));
}

export function buildUsageView(input: {
  status: string;
  planCode: string;
  trialEndsAt?: Date | string | null;
  endsAt?: Date | string | null;
  entitlements: UsageEntitlement[];
  usage: UsageCounter[];
  now?: Date;
}): UsageView {
  const isTrial = input.planCode === "TRIAL" && input.status === "TRIAL";
  const messagesUsed = usedFor(input.usage, "MESSAGES_MONTHLY");
  const messagesSent = consumedFor(input.usage, "MESSAGES_MONTHLY");
  const messagesLimit = entitlementLimit(input.entitlements, "MESSAGES_MONTHLY");
  const percent = usagePercent(messagesUsed, messagesLimit);
  // Warna/peringatan pakai angka asli, bukan yang dibulatkan:
  // 401 dari 500 itu sudah lewat 80% walau tampilannya "80%".
  const rawPercent =
    messagesLimit !== null && messagesLimit > 0
      ? (messagesUsed / messagesLimit) * 100
      : null;
  const daysLeft = daysLeftUntil(
    isTrial ? input.trialEndsAt ?? input.endsAt : input.endsAt,
    input.now,
  );
  return {
    isTrial,
    messagesUsed,
    messagesSent,
    messagesLimit,
    broadcastsUsed: usedFor(input.usage, "BROADCASTS_MONTHLY"),
    broadcastsLimit: entitlementLimit(input.entitlements, "BROADCASTS_MONTHLY"),
    devicesLimit: entitlementLimit(input.entitlements, "DEVICES"),
    percent,
    tone: usageTone(rawPercent),
    daysLeft,
    showTrialWarning:
      isTrial &&
      ((daysLeft !== null && daysLeft <= 3) ||
        (rawPercent !== null && rawPercent > 80)),
  };
}
