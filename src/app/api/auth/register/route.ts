import crypto from "node:crypto";
import { NextResponse, NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { checkPersistentRateLimit, getClientIp, rateLimitHeaders } from "@/lib/rate-limit";
import { passwordSchema } from "@/lib/password-policy";
import { parseUserWhatsapp } from "@/lib/whatsapp-number";
import { recordAudit } from "@/lib/audit";
import { provisionDefaultSubscriptionInTransaction } from "@/lib/billing";
import { consumeVerifiedRegistrationOtp } from "@/lib/registration-otp";

const registrationSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email().max(320),
  // Enam angka dari email. Verifikasi penuhnya diulang di transaksi supaya
  // kode yang sudah kedaluwarsa atau dipakai tidak bisa dipakai dua kali.
  code: z.string().trim().regex(/^\d{6}$/),
  password: passwordSchema,
  // Keputusan pemilik 13 Des 2026: PesanPro adalah gateway WhatsApp, jadi
  // pendaftaran wajib menyertakan nomor WhatsApp untuk kontak dan konfirmasi.
  // Kosong tetap lolos skema agar penolakannya menyebut alasan yang jelas.
  whatsappNumber: z.string().trim().max(40),
});

/**
 * Langkah terakhir alur daftar. Tidak ada bukti bayar dan tidak ada pilihan
 * paket berbayar di sini: akun baru langsung duduk di paket TRIAL, dan
 * pembayaran dilakukan kapan saja dari halaman Tagihan.
 */
export async function POST(req: NextRequest) {
  // Rate limit: 5 registrations per IP per hour.
  const ip = getClientIp(req.headers);
  const rl = await checkPersistentRateLimit(`register:${ip}`, 5, 60 * 60 * 1000);
  if (!rl.success) {
    return NextResponse.json(
      { error: "Too many registration attempts, please try again later" },
      { status: 429, headers: rateLimitHeaders(rl, 5) },
    );
  }

  const parsed = registrationSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid registration data provided" }, { status: 400 });
  }
  const { name, email, code, password } = parsed.data;
  // Aturan nomor sama dengan yang dipakai di checkout Tagihan; disimpan dalam
  // bentuk 62… di profil tenant.
  const whatsapp = parseUserWhatsapp(parsed.data.whatsappNumber);
  if (!whatsapp.ok) {
    return NextResponse.json({ error: whatsapp.reason, code: "WHATSAPP_INVALID" }, { status: 400 });
  }

  const config = await prisma.systemConfig.findUnique({
    where: { id: "default" },
    select: { enableRegistration: true },
  });
  if (config?.enableRegistration === false) {
    return NextResponse.json(
      { error: "Registration is currently disabled by the administrator", code: "REGISTRATION_DISABLED" },
      { status: 403 },
    );
  }

  const hashedPassword = await bcrypt.hash(password, 12);

  let created: { user: { id: string; name: string | null; email: string }; trialEndsAt: Date | null };
  try {
    const result = await prisma.$transaction(async (tx) => {
      // Kode dibakar lebih dulu. Bila salah satu langkah berikutnya gagal,
      // transaksi mengembalikan semuanya termasuk tanda terpakai.
      const codeOk = await consumeVerifiedRegistrationOtp(tx, { email, code });
      if (!codeOk) return { blocked: "otp" } as const;

      // Return the same generic rejection as any other validation failure so
      // the endpoint cannot be used to enumerate registered emails. The OTP
      // request endpoint already answers this clearly for its own step.
      const existing = await tx.user.findUnique({ where: { email }, select: { id: true } });
      if (existing) return { blocked: "email" } as const;

      const user = await tx.user.create({
        data: { id: crypto.randomUUID(), name, email, password: hashedPassword, whatsappNumber: whatsapp.normalized },
      });
      const subscription = await provisionDefaultSubscriptionInTransaction(tx, user.id);
      return { user, trialEndsAt: subscription?.trialEndsAt ?? null };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    if ("blocked" in result) {
      if (result.blocked === "email") {
        return NextResponse.json(
          { error: "Email ini sudah terdaftar. Masuk, atau pakai email lain.", code: "EMAIL_TAKEN" },
          { status: 409 },
        );
      }
      return NextResponse.json(
        { error: "Kode pendaftaran belum sesuai. Periksa lagi kode di email Anda.", code: "OTP_INVALID" },
        { status: 400 },
      );
    }

    created = result;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json(
        { error: "Email ini sudah terdaftar. Masuk, atau pakai email lain.", code: "EMAIL_TAKEN" },
        { status: 409 },
      );
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
      return NextResponse.json(
        { error: "Trial belum siap. Hubungi administrator.", code: "TRIAL_PLAN_MISSING" },
        { status: 503 },
      );
    }
    throw error;
  }

  await recordAudit({
    userId: created.user.id,
    userEmail: created.user.email,
    action: "user.register",
    resource: "user",
    resourceId: created.user.id,
    ip,
    userAgent: req.headers.get("user-agent"),
    meta: { flow: "trial" },
  });

  return NextResponse.json({
    success: true,
    message: "Akun siap dipakai.",
    user: { id: created.user.id, name: created.user.name, email: created.user.email },
    trialEndsAt: created.trialEndsAt,
  });
}
