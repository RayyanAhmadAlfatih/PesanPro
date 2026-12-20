import { Prisma } from "@prisma/client";
import { deriveSubscriptionStatus } from "./billing";
import { prisma } from "./prisma";

/**
 * Aturan trial:
 *
 * - Akun baru memakai paket TRIAL selama `Plan.trialDays` hari.
 * - Satu nomor WhatsApp hanya boleh memakai satu trial. Klaim dicatat saat
 *   device pertama tersambung, karena hanya saat itu nomornya benar-benar
 *   diketahui. Nomor dari formulir pendaftaran tidak dipakai: nomor itu belum
 *   tentu nomor yang dipasang.
 * - Nomor yang sudah pernah trial membuat akun langsung terkunci, bukan
 *   sekadar kehilangan sisa hari.
 */

const DEVICE_JID = /@(s\.whatsapp\.net|lid|c\.us)$/i;

/** `6281234567890:12@s.whatsapp.net` menjadi `6281234567890`. */
export function normalizeTrialNumber(raw: string | null | undefined): string | null {
  const value = (raw ?? "").trim();
  if (!value) return null;
  const bare = DEVICE_JID.test(value) ? value.split("@")[0] : value;
  const digits = bare.split(":")[0].replace(/\D/g, "");
  if (digits.length < 8 || digits.length > 15) return null;
  return digits;
}

export type TrialClaimOutcome = "claimed" | "already_owned" | "used_by_other" | "not_trial";

export function isTrialClaimAllowed(outcome: TrialClaimOutcome) {
  return outcome === "claimed" || outcome === "already_owned" || outcome === "not_trial";
}

/**
 * Catat nomor sebagai pemakai trial, atau tolak kalau nomor itu sudah dipakai
 * akun lain. Akun yang sudah membayar tidak dicatat: nomornya boleh dipakai
 * trial lagi kalau suatu saat membuat akun baru.
 */
export async function claimTrialNumber(input: {
  userId: string;
  phoneNumber: string;
  now?: Date;
}): Promise<TrialClaimOutcome> {
  const now = input.now ?? new Date();
  const subscription = await prisma.subscription.findUnique({
    where: { userId: input.userId },
    select: { status: true, trialEndsAt: true, endsAt: true, graceEndsAt: true },
  });
  if (!subscription) return "not_trial";
  if (deriveSubscriptionStatus(subscription, now) !== "TRIAL") return "not_trial";

  try {
    await prisma.trialClaim.create({
      data: { phoneNumber: input.phoneNumber, userId: input.userId, claimedAt: now },
    });
    return "claimed";
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
  }

  const existing = await prisma.trialClaim.findUnique({
    where: { phoneNumber: input.phoneNumber },
    select: { userId: true },
  });
  // Nomor yang sama dipasang ulang oleh pemilik akun yang sama bukan
  // pelanggaran: itu perangkat yang sama, dipasangkan lagi.
  if (existing?.userId === input.userId) return "already_owned";
  return "used_by_other";
}

/** Kunci akun karena nomornya sudah pernah memakai trial. */
export async function denyTrialForReusedNumber(input: { userId: string; now?: Date }) {
  const now = input.now ?? new Date();
  await prisma.subscription.updateMany({
    where: { userId: input.userId, status: "TRIAL" },
    data: { status: "EXPIRED", trialDeniedAt: now },
  });
}

/**
 * Kunci semua trial yang sudah lewat waktunya dan kembalikan device yang harus
 * diputus. Pemutusan dilakukan pemanggil karena hanya proses server yang
 * memegang koneksi WhatsApp.
 */
export async function sweepExpiredTrials(now = new Date()) {
  const due = await prisma.subscription.findMany({
    where: { status: "TRIAL", trialEndsAt: { lte: now } },
    select: { userId: true },
  });
  if (due.length === 0) return { expired: 0, sessionIds: [] as string[] };

  const userIds = due.map((item) => item.userId);
  const locked = await prisma.subscription.updateMany({
    where: { userId: { in: userIds }, status: "TRIAL", trialEndsAt: { lte: now } },
    data: { status: "EXPIRED" },
  });
  if (locked.count === 0) return { expired: 0, sessionIds: [] as string[] };

  // updateMany does not return which rows changed. Re-read the current state
  // so a payment approval that activated one of the original users is excluded.
  const stillExpired = await prisma.subscription.findMany({
    where: { userId: { in: userIds }, status: "EXPIRED", trialEndsAt: { lte: now } },
    select: { userId: true },
  });
  const expiredUserIds = stillExpired.map((item) => item.userId);
  if (expiredUserIds.length === 0) return { expired: 0, sessionIds: [] as string[] };

  const sessions = await prisma.session.findMany({
    where: {
      userId: { in: expiredUserIds },
      status: { not: "LOGGED_OUT" },
      user: { subscription: { status: "EXPIRED", trialEndsAt: { lte: now } } },
    },
    select: { sessionId: true },
  });
  return { expired: expiredUserIds.length, sessionIds: sessions.map((session) => session.sessionId) };
}

/** Re-check immediately before the runtime disconnects a device. */
export async function isExpiredTrialSession(sessionId: string, now = new Date()) {
  const session = await prisma.session.findFirst({
    where: {
      sessionId,
      status: { not: "LOGGED_OUT" },
      user: { subscription: { status: "EXPIRED", trialEndsAt: { lte: now } } },
    },
    select: { sessionId: true },
  });
  return Boolean(session);
}
