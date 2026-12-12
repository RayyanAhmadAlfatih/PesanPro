import crypto from "node:crypto";
import { NextResponse, NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { getAuthenticatedUser, isAdmin } from "@/lib/api-auth";
import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/audit";
import { getClientIp } from "@/lib/rate-limit";
import { passwordSchema } from "@/lib/password-policy";
import { MessageJobError } from "@/lib/message-job-errors";
import { applyAdminSubscriptionInTransaction } from "@/lib/admin-subscription";
import { htmlDocument } from "@/lib/email-notifications";
import { sendSmtpEmail } from "@/lib/email-transport";
import { getEnv } from "@/lib/env";
import { logger } from "@/lib/logger";

const createUserSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email().max(320),
  // Kosongkan untuk dibuatkan otomatis; kredensial dikirim ke email tenant.
  password: passwordSchema.optional(),
  planId: z.string().min(1),
  endsAt: z.string().datetime(),
  graceEndsAt: z.string().datetime().optional().nullable(),
  reason: z.string().trim().min(3).max(200),
});

function generateInitialPassword() {
  // Panjang 16 dengan jaminan tiap kelas karakter muncul sekali, sisanya acak.
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const digits = "23456789";
  const all = lower + upper + digits;
  const pick = (alphabet: string) => alphabet[crypto.randomInt(alphabet.length)];
  const chars = [pick(lower), pick(upper), pick(digits)];
  while (chars.length < 16) chars.push(pick(all));
  // Acak urutan supaya kelas karakter tidak selalu di awal.
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

async function sendCredentialsEmail(input: {
  toEmail: string;
  toName: string;
  password: string;
  planName: string;
  endsAt: Date | null;
  baseUrl: string;
}): Promise<boolean> {
  const expiresLabel = input.endsAt
    ? input.endsAt.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })
    : "sesuai kesepakatan";
  const content = htmlDocument({
    heading: "Akun PesanPro Anda sudah dibuat",
    greeting: `Halo ${input.toName},`,
    paragraphs: [
      `Admin telah membuatkan akun PesanPro dengan paket ${input.planName} yang berlaku sampai ${expiresLabel}.`,
      "Masuk dengan email dan kata sandi di bawah ini, lalu segera ganti kata sandi Anda di halaman Pengaturan.",
    ],
    details: [
      ["Email", input.toEmail],
      ["Kata sandi awal", input.password],
      ["Alamat masuk", `${input.baseUrl}/auth/login`],
    ],
  });
  await sendSmtpEmail({
    messageId: `<${crypto.randomUUID()}@pesanpro>`,
    toEmail: input.toEmail,
    toName: input.toName,
    subject: "Kredensial akun PesanPro Anda",
    textBody: [
      `Halo ${input.toName},`,
      "",
      `Admin telah membuatkan akun PesanPro dengan paket ${input.planName} yang berlaku sampai ${expiresLabel}.`,
      "",
      `Email: ${input.toEmail}`,
      `Kata sandi awal: ${input.password}`,
      `Masuk di: ${input.baseUrl}/auth/login`,
      "",
      "Segera ganti kata sandi Anda setelah masuk pertama kali.",
    ].join("\n"),
    htmlBody: content,
  });
  return true;
}

export async function POST(request: NextRequest) {
  const actor = await getAuthenticatedUser(request);
  if (!actor || !isAdmin(actor.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const parsed = createUserSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid account data", details: parsed.error.flatten() }, { status: 400 });
  }
  const { name, email, planId, endsAt: endsAtRaw, graceEndsAt: graceRaw, reason } = parsed.data;
  const autoPassword = !parsed.data.password;
  const password = parsed.data.password ?? generateInitialPassword();

  const endsAt = new Date(endsAtRaw);
  const graceEndsAt = graceRaw ? new Date(graceRaw) : null;
  if (endsAt <= new Date()) {
    return NextResponse.json({ error: "Subscription end must be in the future" }, { status: 400 });
  }
  if (graceEndsAt && graceEndsAt <= endsAt) {
    return NextResponse.json({ error: "Grace period must end after the subscription" }, { status: 400 });
  }

  const hashedPassword = await bcrypt.hash(password, 12);
  const userId = crypto.randomUUID();

  let created: {
    user: { id: string; name: string | null; email: string };
    subscription: { id: string; planId: string; endsAt: Date | null };
    planName: string;
  };
  try {
    created = await prisma.$transaction(async (tx) => {
      const existing = await tx.user.findUnique({ where: { email }, select: { id: true } });
      if (existing) throw new MessageJobError("EMAIL_TAKEN", "Email is already registered", 409, false);

      const user = await tx.user.create({
        data: { id: userId, name, email, password: hashedPassword, role: "USER", status: "ACTIVE" },
      });
      const subscription = await applyAdminSubscriptionInTransaction(tx, {
        userId: user.id,
        planId,
        status: "ACTIVE",
        endsAt,
        graceEndsAt,
        reason,
      });
      const plan = await tx.plan.findUnique({ where: { id: planId }, select: { name: true } });
      return {
        user: { id: user.id, name: user.name, email: user.email },
        subscription: { id: subscription.id, planId: subscription.planId, endsAt: subscription.endsAt },
        planName: plan?.name ?? "paket",
      };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof MessageJobError && error.code === "EMAIL_TAKEN") {
      return NextResponse.json({ error: "Email is already registered", code: "EMAIL_TAKEN" }, { status: 409 });
    }
    if (error instanceof MessageJobError && error.code === "PLAN_NOT_FOUND") {
      return NextResponse.json({ error: "Plan was not found or is inactive", code: "PLAN_NOT_FOUND" }, { status: 404 });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "Email is already registered", code: "EMAIL_TAKEN" }, { status: 409 });
    }
    throw error;
  }

  let emailSent = false;
  try {
    emailSent = await sendCredentialsEmail({
      toEmail: email,
      toName: name,
      password,
      planName: created.planName,
      endsAt,
      baseUrl: getEnv().BASE_URL ?? "",
    });
  } catch (error) {
    logger.error("Admin", "Failed to send admin-created account credentials email", error);
  }

  await recordAudit({
    userId: actor.id,
    userEmail: actor.email,
    action: "user.admin_create",
    resource: "user",
    resourceId: created.user.id,
    ip: getClientIp(request.headers),
    userAgent: request.headers.get("user-agent"),
    meta: { targetUserId: created.user.id, planId, endsAt: endsAt.toISOString(), emailSent, autoPassword },
  });

  return NextResponse.json({
    data: {
      user: created.user,
      subscription: created.subscription,
      planName: created.planName,
      emailSent,
      // Kata sandi yang dibuatkan otomatis hanya muncul sekali di sini.
      ...(autoPassword ? { initialPassword: password } : {}),
    },
  }, { status: 201 });
}
