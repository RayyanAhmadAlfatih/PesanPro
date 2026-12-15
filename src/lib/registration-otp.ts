import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { logger } from "./logger";
import { getEnv } from "./env";
import { checkPersistentRateLimit } from "./rate-limit";
import { recordAudit } from "./audit";
import { EmailTransportError } from "./email-transport";
import { isLoginOtpEmailConfigured, sendRegistrationOtpEmail } from "./otp-email";
import {
  generateOtpCode,
  hashOtpCode,
  isOtpCodeFormat,
  OTP_EMAIL_SEND_LIMIT,
  OTP_EMAIL_SEND_WINDOW_MS,
  OTP_IP_SEND_LIMIT,
  OTP_IP_SEND_WINDOW_MS,
  OTP_IP_VERIFY_LIMIT,
  OTP_IP_VERIFY_WINDOW_MS,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_MS,
  OTP_TTL_MS,
  otpAttemptsRemaining,
  otpResendWaitMs,
  verifyOtpCode,
} from "./otp-policy";

/**
 * OTP pendaftaran berjalan sebelum akun ada. Strukturnya sengaja mengikuti
 * OTP login: kode disimpan sebagai HMAC, tiga kesempatan menebak, cooldown
 * kirim ulang satu menit, dan kode yang sudah terverifikasi tetap berlaku
 * untuk langkah terakhir sampai masa berlakunya habis.
 */

export type RegistrationOtpRequestResult =
  | { ok: true; resendAfterMs: number }
  | { ok: false; reason: "rate_limited"; retryAfterMs: number }
  | { ok: false; reason: "cooldown"; retryAfterMs: number }
  | { ok: false; reason: "email_taken" }
  | { ok: false; reason: "email_unavailable" }
  | { ok: false; reason: "registration_disabled" };

export type RegistrationOtpVerifyFailure =
  | "no_challenge"
  | "expired"
  | "attempts_exhausted"
  | "wrong_code"
  | "rate_limited";

export type RegistrationOtpVerifyResult =
  | { ok: true }
  | { ok: false; reason: RegistrationOtpVerifyFailure; attemptsRemaining?: number };

interface OtpActor {
  ip: string;
  userAgent?: string | null;
}

export async function requestRegistrationOtp(
  input: OtpActor & { email: string; now?: Date },
): Promise<RegistrationOtpRequestResult> {
  const now = input.now ?? new Date();

  if (!isLoginOtpEmailConfigured()) {
    return { ok: false, reason: "email_unavailable" };
  }

  const ipLimit = await checkPersistentRateLimit(`reg-otp-ip:${input.ip}`, OTP_IP_SEND_LIMIT, OTP_IP_SEND_WINDOW_MS);
  if (!ipLimit.success) {
    return { ok: false, reason: "rate_limited", retryAfterMs: ipLimit.retryAfterMs ?? OTP_IP_SEND_WINDOW_MS };
  }

  // Pendaftaran memang perlu tahu bahwa email sudah terpakai, berbeda dengan
  // login yang menjawab sama untuk semua alamat. Batas laju di atas yang
  // menjaga supaya jawaban ini tidak jadi alat mengintai massal.
  const existing = await prisma.user.findUnique({ where: { email: input.email }, select: { id: true } });
  if (existing) return { ok: false, reason: "email_taken" };

  const config = await prisma.systemConfig.findUnique({
    where: { id: "default" },
    select: { enableRegistration: true },
  });
  if (config?.enableRegistration === false) return { ok: false, reason: "registration_disabled" };

  const emailLimit = await checkPersistentRateLimit(`reg-otp-email:${input.email}`, OTP_EMAIL_SEND_LIMIT, OTP_EMAIL_SEND_WINDOW_MS);
  if (!emailLimit.success) {
    return { ok: false, reason: "rate_limited", retryAfterMs: emailLimit.retryAfterMs ?? OTP_EMAIL_SEND_WINDOW_MS };
  }

  const last = await prisma.registrationOtp.findUnique({
    where: { email: input.email },
    select: { lastSentAt: true },
  });
  const waitMs = otpResendWaitMs(last?.lastSentAt ?? null, now);
  if (waitMs > 0) return { ok: false, reason: "cooldown", retryAfterMs: waitMs };

  const code = generateOtpCode();
  const codeHash = hashOtpCode(code, getEnv().AUTH_SECRET);
  const expiresAt = new Date(now.getTime() + OTP_TTL_MS);

  await prisma.registrationOtp.upsert({
    where: { email: input.email },
    create: { email: input.email, codeHash, lastSentAt: now, expiresAt },
    update: { codeHash, lastSentAt: now, expiresAt, attempts: 0, verifiedAt: null, consumedAt: null },
  });

  try {
    await sendRegistrationOtpEmail({ toEmail: input.email, code });
  } catch (error) {
    logger.error("Auth", "Registration OTP email delivery failed", error);
    await recordAudit({
      userEmail: input.email,
      action: "user.registration_otp_request_failed",
      resource: "registration_otp",
      resourceId: input.email,
      ip: input.ip,
      userAgent: input.userAgent,
      meta: { code: error instanceof EmailTransportError ? error.code : "SMTP_DELIVERY_FAILED" },
    });
    return { ok: false, reason: "email_unavailable" };
  }

  await recordAudit({
    userEmail: input.email,
    action: "user.registration_otp_request",
    resource: "registration_otp",
    resourceId: input.email,
    ip: input.ip,
    userAgent: input.userAgent,
    meta: { expiresAt: expiresAt.toISOString() },
  });

  return { ok: true, resendAfterMs: OTP_RESEND_COOLDOWN_MS };
}

export async function verifyRegistrationOtp(
  input: OtpActor & { email: string; code: string; now?: Date },
): Promise<RegistrationOtpVerifyResult> {
  const now = input.now ?? new Date();

  const ipLimit = await checkPersistentRateLimit(`reg-otp-verify:${input.ip}`, OTP_IP_VERIFY_LIMIT, OTP_IP_VERIFY_WINDOW_MS);
  if (!ipLimit.success) return { ok: false, reason: "rate_limited" };

  if (!isOtpCodeFormat(input.code)) return { ok: false, reason: "wrong_code" };

  const challenge = await prisma.registrationOtp.findUnique({
    where: { email: input.email },
    select: { codeHash: true, attempts: true, expiresAt: true, verifiedAt: true, consumedAt: true },
  });
  if (!challenge || challenge.consumedAt) return { ok: false, reason: "no_challenge" };
  if (challenge.verifiedAt) return { ok: true };
  if (challenge.expiresAt.getTime() <= now.getTime()) return { ok: false, reason: "expired" };
  if (challenge.attempts >= OTP_MAX_ATTEMPTS) return { ok: false, reason: "attempts_exhausted" };

  // Klaim satu kesempatan secara atomik SEBELUM membandingkan kode, supaya
  // tebakan paralel tidak bisa melewati batas kesempatan. Lihat otp-service.
  const claimed = await prisma.registrationOtp.updateMany({
    where: {
      email: input.email,
      verifiedAt: null,
      consumedAt: null,
      expiresAt: { gt: now },
      attempts: { lt: OTP_MAX_ATTEMPTS },
    },
    data: { attempts: { increment: 1 } },
  });
  if (claimed.count !== 1) return { ok: false, reason: "attempts_exhausted", attemptsRemaining: 0 };

  if (!verifyOtpCode(input.code, challenge.codeHash, getEnv().AUTH_SECRET)) {
    const current = await prisma.registrationOtp.findUnique({
      where: { email: input.email },
      select: { attempts: true },
    });
    const attemptsRemaining = otpAttemptsRemaining(current?.attempts ?? OTP_MAX_ATTEMPTS);
    await recordAudit({
      userEmail: input.email,
      action: "user.registration_otp_verify_failed",
      resource: "registration_otp",
      resourceId: input.email,
      ip: input.ip,
      userAgent: input.userAgent,
      meta: { attemptsRemaining },
    });
    return {
      ok: false,
      reason: attemptsRemaining === 0 ? "attempts_exhausted" : "wrong_code",
      attemptsRemaining,
    };
  }

  const verified = await prisma.registrationOtp.updateMany({
    where: { email: input.email, verifiedAt: null, consumedAt: null, expiresAt: { gt: now } },
    data: { verifiedAt: now },
  });
  if (verified.count !== 1) return { ok: false, reason: "expired" };

  await recordAudit({
    userEmail: input.email,
    action: "user.registration_otp_verify",
    resource: "registration_otp",
    resourceId: input.email,
    ip: input.ip,
    userAgent: input.userAgent,
  });

  return { ok: true };
}

/**
 * Langkah terakhir: kode yang sudah terverifikasi dibakar di transaksi yang
 * sama dengan pembuatan akun. Gagal di tengah jalan (misal email diambil orang
 * lain) mengembalikan semuanya, termasuk tanda terpakai, jadi pencoba bisa
 * mengirim ulang formulir tanpa minta kode baru.
 */
export async function consumeVerifiedRegistrationOtp(
  tx: Prisma.TransactionClient,
  input: { email: string; code: string; now?: Date },
): Promise<boolean> {
  const now = input.now ?? new Date();
  if (!isOtpCodeFormat(input.code)) return false;

  const challenge = await tx.registrationOtp.findUnique({
    where: { email: input.email },
    select: { codeHash: true, expiresAt: true, verifiedAt: true, consumedAt: true },
  });
  if (!challenge || challenge.consumedAt || !challenge.verifiedAt) return false;
  if (challenge.expiresAt.getTime() <= now.getTime()) return false;
  if (!verifyOtpCode(input.code, challenge.codeHash, getEnv().AUTH_SECRET)) return false;

  const consumed = await tx.registrationOtp.updateMany({
    where: { email: input.email, verifiedAt: { not: null }, consumedAt: null },
    data: { consumedAt: now },
  });
  return consumed.count === 1;
}
