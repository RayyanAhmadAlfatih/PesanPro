import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/audit";
import { checkPersistentRateLimit, getClientIp, rateLimitHeaders } from "@/lib/rate-limit";
import { deleteStoredPaymentProof, parsePaymentProofUpload, storePaymentProof } from "@/lib/payment-proof";
import { MessageJobError } from "@/lib/message-job-errors";
import { queuePaymentSubmittedEmails, queuePaymentSubmittedUserEmail } from "@/lib/email-notifications";
import { logger } from "@/lib/logger";
import { getPaymentMethodsSnapshot } from "@/lib/payment-methods";
import { parseUserWhatsapp } from "@/lib/whatsapp-number";
import { assertRedemptionWithinLimits, PromoPurchaseError, quotePurchase } from "@/lib/promo-service";

const submissionSchema = z.object({
  planId: z.string().min(1),
  reference: z.string().trim().min(3).max(120),
  // Omitted means monthly, which is what every submission meant before the
  // yearly option existed.
  billingCycle: z.enum(["MONTHLY", "YEARLY"]).default("MONTHLY"),
  // Rekening pilihan pembayar (opsional di API; UI selalu mengirim saat
  // daftar rekening tampil). Divalidasi harus rekening aktif di bawah.
  bankAccountId: z.string().trim().max(64).optional(),
  // Kode voucher opsional. Server yang menghitung potongan dan memvalidasi
  // kuota; harga dari body tidak pernah dipercaya.
  voucherCode: z.string().trim().max(64).optional(),
  // Keputusan pemilik 12 Des 2026: nomor WhatsApp wajib di setiap pengiriman
  // bukti transfer, bukan hanya saat profil belum menyimpannya. Nomor profil
  // ikut diperbarui setiap kali bukti dikirim.
  whatsappNumber: z.string().trim().max(40).optional(),
});

function publicSubmission<T extends {
  amount: { toString(): string };
  proofStoragePath: string | null;
  proofMimeType: string | null;
  proofSizeBytes: bigint | null;
  proofChecksumSha256: string | null;
}>(item: T) {
  return {
    ...item,
    amount: item.amount.toString(),
    proofStoragePath: undefined,
    proofMimeType: undefined,
    proofSizeBytes: undefined,
    proofChecksumSha256: undefined,
  };
}

export async function GET() {
  const session = await auth();
  if (!session?.user?.id || session.user.accountActive === false) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const submissions = await prisma.paymentVerification.findMany({
    where: { userId: session.user.id },
    include: { plan: { select: { code: true, name: true } } },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({
    data: submissions.map(publicSubmission),
  });
}

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id || session.user.accountActive === false || session.user.role !== "USER") {
    return NextResponse.json({ error: "Only an active user can submit payment proof" }, { status: 403 });
  }
  const ip = getClientIp(request.headers);
  const rateLimit = await checkPersistentRateLimit(`payment-proof:${session.user.id}:${ip}`, 5, 60 * 60 * 1000);
  if (!rateLimit.success) {
    return NextResponse.json({ error: "Too many payment submissions", code: "RATE_LIMITED" }, { status: 429, headers: rateLimitHeaders(rateLimit, 5) });
  }
  // One proof at a time. Without this guard a double click or a retry after a
  // slow response could create two pending submissions, and a customer who
  // paid once might transfer twice while waiting for review.
  const pending = await prisma.paymentVerification.findFirst({
    where: { userId: session.user.id, status: "PENDING" },
    select: { id: true },
  });
  if (pending) {
    return NextResponse.json(
      { error: "Masih ada bukti pembayaran yang menunggu pemeriksaan admin.", code: "PAYMENT_ALREADY_PENDING" },
      { status: 409 },
    );
  }
  // Parse the multipart body as a stream so an oversized (or chunked) body can
  // never be buffered in full before the size limit is applied.
  let upload: Awaited<ReturnType<typeof parsePaymentProofUpload>>;
  try {
    upload = await parsePaymentProofUpload(request);
  } catch (error) {
    if (error instanceof MessageJobError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
    }
    return NextResponse.json({ error: "Invalid payment proof" }, { status: 400 });
  }
  const parsed = submissionSchema.safeParse({
    planId: upload.planId,
    reference: upload.reference,
    billingCycle: upload.billingCycle.trim() || undefined,
    bankAccountId: upload.bankAccountId.trim() || undefined,
    whatsappNumber: upload.whatsappNumber.trim() || undefined,
    voucherCode: upload.voucherCode.trim() || undefined,
  });
  if (!parsed.success) return NextResponse.json({ error: "Invalid payment proof", details: parsed.error.flatten() }, { status: 400 });

  // F1.4: alur transfer manual hanya boleh dipakai saat Manual siap. Kalau
  // superadmin mematikan saklar Manual, bukti baru lewat transfer ditolak;
  // bukti PENDING lama tetap bisa ditinjau admin.
  const methods = await getPaymentMethodsSnapshot();
  if (!methods.manual.ready) {
    return NextResponse.json(
      { error: "Transfer manual sedang tidak tersedia. Gunakan cara bayar lain yang tampil di halaman Tagihan.", code: "MANUAL_TRANSFER_UNAVAILABLE" },
      { status: 503 },
    );
  }

  // Nomor WhatsApp wajib di setiap pengiriman bukti (keputusan pemilik
  // 12 Des 2026), dengan aturan validasi yang sama seperti pendaftaran.
  const whatsapp = parseUserWhatsapp(parsed.data.whatsappNumber ?? "");
  if (!whatsapp.ok) {
    return NextResponse.json({ error: whatsapp.reason, code: "WHATSAPP_INVALID" }, { status: 400 });
  }
  const whatsappToSave = whatsapp.normalized;

  // Rekening pilihan harus rekening aktif yang memang tercantum ke user.
  let bankAccountId: string | null = null;
  if (parsed.data.bankAccountId) {
    const account = await prisma.paymentAccount.findFirst({
      where: { id: parsed.data.bankAccountId, isActive: true },
      select: { id: true },
    });
    if (!account) {
      return NextResponse.json(
        { error: "Rekening tujuan tidak tersedia. Pilih salah satu rekening yang tercantum.", code: "BANK_ACCOUNT_UNAVAILABLE" },
        { status: 400 },
      );
    }
    bankAccountId = account.id;
  } else {
    const fallback = await prisma.paymentAccount.findFirst({
      where: { isActive: true },
      orderBy: [{ isDefault: "desc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true },
    });
    bankAccountId = fallback?.id ?? null;
  }

  const plan = await prisma.plan.findFirst({ where: { id: parsed.data.planId, isActive: true, priceMonthly: { gt: 0 } } });
  if (!plan) return NextResponse.json({ error: "Active plan not found" }, { status: 404 });
  const verificationId = crypto.randomUUID();
  let storedProof: Awaited<ReturnType<typeof storePaymentProof>> | null = null;
  let submission;
  let queuedEmailCount = 0;
  let chargedAmount = "";
  let discountAmount = "0";
  let appliedPromoId: string | null = null;
  try {
    storedProof = await storePaymentProof({
      userId: session.user.id,
      verificationId,
      declaredMimeType: upload.declaredMimeType,
      buffer: upload.buffer,
    });
    const proofRecord = storedProof;
    const created = await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: session.user.id },
        data: { whatsappNumber: whatsappToSave },
      });
      // The user-row write serializes submissions for this customer. Re-check
      // after taking that lock; the outer check alone is a TOCTOU race.
      const pendingInsideTransaction = await tx.paymentVerification.findFirst({
        where: { userId: session.user.id, status: "PENDING" },
        select: { id: true },
      });
      if (pendingInsideTransaction) {
        throw new MessageJobError(
          "PAYMENT_ALREADY_PENDING",
          "Masih ada bukti pembayaran yang menunggu pemeriksaan admin.",
          409,
          false,
        );
      }
      // Harga, promo, dan kuota dihitung ulang di transaksi yang sama. Body
      // request tidak pernah menentukan nominal transfer.
      const quote = await quotePurchase({
        userId: session.user.id,
        planId: plan.id,
        cycle: parsed.data.billingCycle,
        voucherCode: parsed.data.voucherCode,
        client: tx,
      });
      const record = await tx.paymentVerification.create({
        data: {
          id: verificationId,
          userId: session.user.id,
          planId: plan.id,
          bankAccountId,
          amount: quote.amount,
          baseAmount: quote.baseAmount,
          discountAmount: quote.discountAmount,
          listMonthlyPrice: quote.listMonthlyPrice,
          listYearlyPrice: quote.listYearlyPrice,
          promoId: quote.promo?.id ?? null,
          voucherCode: parsed.data.voucherCode ?? null,
          billingCycle: parsed.data.billingCycle,
          currency: plan.currency,
          reference: parsed.data.reference,
          proofUrl: `/api/payment-verifications/${verificationId}/proof`,
          proofStoragePath: proofRecord.storagePath,
          proofMimeType: proofRecord.mimeType,
          proofSizeBytes: proofRecord.sizeBytes,
          proofChecksumSha256: proofRecord.checksumSha256,
        },
      });
      if (quote.promo) {
        await tx.promoRedemption.create({
          data: {
            promoId: quote.promo.id,
            userId: session.user.id,
            paymentVerificationId: record.id,
            billingCycle: parsed.data.billingCycle,
            baseAmount: quote.baseAmount,
            discountAmount: quote.discountAmount,
            chargedAmount: quote.amount,
            status: "RESERVED",
          },
        });
        await assertRedemptionWithinLimits(tx, quote.promo.id, session.user.id);
      }
      const notifications = await queuePaymentSubmittedEmails(tx, {
        verificationId: record.id,
        payerId: record.userId,
        planName: plan.name,
        amount: quote.amount,
        currency: plan.currency,
        reference: parsed.data.reference,
        submittedAt: record.createdAt,
      });
      // User menerima konfirmasi "bukti sudah diterima" di transaksi yang sama,
      // supaya dia tidak mengunggah bukti yang sama berulang kali.
      await queuePaymentSubmittedUserEmail(tx, {
        verificationId: record.id,
        userId: record.userId,
        planName: plan.name,
        amount: quote.amount,
        currency: plan.currency,
        reference: parsed.data.reference,
        submittedAt: record.createdAt,
      });
      return {
        record,
        notifications,
        chargedAmount: quote.amount,
        discountAmount: quote.discountAmount,
        promoId: quote.promo?.id ?? null,
      };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    submission = created.record;
    queuedEmailCount = created.notifications;
    chargedAmount = created.chargedAmount;
    discountAmount = created.discountAmount;
    appliedPromoId = created.promoId;
  } catch (error) {
    if (storedProof) await deleteStoredPaymentProof(storedProof.storagePath, verificationId);
    if (error instanceof PromoPurchaseError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
    }
    if (error instanceof MessageJobError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
    }
    throw error;
  }
  await recordAudit({
    userId: session.user.id,
    userEmail: session.user.email ?? null,
    action: "payment_verification.submit",
    resource: "payment_verification",
    resourceId: submission.id,
    ip,
    userAgent: request.headers.get("user-agent"),
    meta: { planId: plan.id, amount: chargedAmount, discountAmount, promoId: appliedPromoId, billingCycle: parsed.data.billingCycle, currency: plan.currency, bankAccountId, queuedEmailCount },
  });
  if (queuedEmailCount === 0) {
    logger.warn("PaymentVerification", `No active superadmin recipient was found for payment ${submission.id}`);
  }
  return NextResponse.json({ data: publicSubmission(submission) }, { status: 201 });
}
