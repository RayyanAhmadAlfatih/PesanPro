import crypto from "node:crypto";
import { Prisma, type FollowUpJob, type FollowUpSettings, type Role } from "@prisma/client";
import { z } from "zod";
import { resolveTenantId } from "./billing";
import { formatRupiah, normalizeWhatsappNumber } from "./catalog";
import { enqueueMessage } from "./message-job-service";
import { MessageJobError } from "./message-job-errors";
import { normalizeRecipient } from "./message-recipient";
import { prisma } from "./prisma";
import { isRecipientSuppressed } from "./suppression";
import { QuotaExceededError } from "./usage";

/**
 * Follow-up otomatis v1 (keputusan Rayyan 18 Des 2026, dua pemicu):
 * A. Pelanggan diam sesudah chat masuk terakhir.
 * B. Order katalog belum dibayar, diingatkan sebelum batas tahan stok habis.
 *
 * Bawaan MATI per pemicu (opt-in). Pengiriman lewat antrean pesan yang ada
 * (operation "followup.execute") sehingga kuota paket dan idempotensi
 * berlaku sama seperti pesan lain. Isi chat pelanggan tidak dibaca/disimpan;
 * pemicu A hanya memakai waktu chat masuk terakhir.
 */

export type FollowUpActor = { id: string; role: Role; ownerId?: string | null };

const messageField = z.string().trim().max(1000).optional().nullable();

export const followUpSettingsInputSchema = z
  .object({
    silentEnabled: z.boolean(),
    silentDelayHours: z.number().int().min(1).max(168),
    silentMessage: messageField,
    silentSecondEnabled: z.boolean(),
    silentSecondDelayDays: z.number().int().min(1).max(30),
    silentSecondMessage: messageField,
    orderEnabled: z.boolean(),
    orderReminderMinutesBefore: z.number().int().min(5).max(170),
    orderMessage: messageField,
  })
  .superRefine((value, ctx) => {
    if (value.silentEnabled && !value.silentMessage?.trim()) {
      ctx.addIssue({ code: "custom", path: ["silentMessage"], message: "Isi pesan follow-up pelanggan diam wajib diisi kalau dinyalakan" });
    }
    if (value.silentSecondEnabled && !value.silentSecondMessage?.trim()) {
      ctx.addIssue({ code: "custom", path: ["silentSecondMessage"], message: "Isi pesan follow-up kedua wajib diisi kalau dinyalakan" });
    }
    if (value.silentEnabled && value.silentSecondEnabled && value.silentSecondDelayDays * 24 <= value.silentDelayHours) {
      ctx.addIssue({
        code: "custom",
        path: ["silentSecondDelayDays"],
        message: "Jeda pesan kedua harus lebih lama daripada jeda pesan pertama",
      });
    }
    if (value.orderEnabled && !value.orderMessage?.trim()) {
      ctx.addIssue({ code: "custom", path: ["orderMessage"], message: "Isi pesan pengingat order wajib diisi kalau dinyalakan" });
    }
  });
export type FollowUpSettingsInput = z.infer<typeof followUpSettingsInputSchema>;

export const FOLLOWUP_DEFAULTS: FollowUpSettingsInput = {
  silentEnabled: false,
  silentDelayHours: 24,
  silentMessage: "Halo kak {nama}, kemarin sempat tanya-tanya. Masih mau lanjut? Kalau ada yang mau ditanyakan, balas saja chat ini ya.",
  silentSecondEnabled: false,
  silentSecondDelayDays: 3,
  silentSecondMessage: "Halo kak {nama}, sekadar mengingatkan. Kalau masih butuh, kami siap bantu. Balas chat ini saja ya kak.",
  orderEnabled: false,
  orderReminderMinutesBefore: 60,
  orderMessage: "Halo kak {nama}, order {produk} (kode {kode}) total {total} masih kami tahan. Mohon transfer sebelum batas waktunya habis ya kak, supaya stoknya tidak lepas ke pembeli lain.",
};

function serializeSettings(settings: FollowUpSettings | null): FollowUpSettingsInput {
  if (!settings) return { ...FOLLOWUP_DEFAULTS };
  return {
    silentEnabled: settings.silentEnabled,
    silentDelayHours: settings.silentDelayHours,
    silentMessage: settings.silentMessage ?? FOLLOWUP_DEFAULTS.silentMessage,
    silentSecondEnabled: settings.silentSecondEnabled,
    silentSecondDelayDays: settings.silentSecondDelayDays,
    silentSecondMessage: settings.silentSecondMessage ?? FOLLOWUP_DEFAULTS.silentSecondMessage,
    orderEnabled: settings.orderEnabled,
    orderReminderMinutesBefore: settings.orderReminderMinutesBefore,
    orderMessage: settings.orderMessage ?? FOLLOWUP_DEFAULTS.orderMessage,
  };
}

async function tenantIdFor(actor: FollowUpActor): Promise<string> {
  const tenantId = await resolveTenantId(actor.id);
  if (!tenantId) throw new MessageJobError("FOLLOWUP_TENANT_NOT_FOUND", "Akun tidak ditemukan", 404, false);
  return tenantId;
}

export async function getFollowUpSettings(actor: FollowUpActor) {
  const tenantId = await tenantIdFor(actor);
  const settings = await prisma.followUpSettings.findUnique({ where: { tenantId } });
  return serializeSettings(settings);
}

export async function updateFollowUpSettings(actor: FollowUpActor, rawInput: unknown) {
  const tenantId = await tenantIdFor(actor);
  const input = followUpSettingsInputSchema.parse(rawInput);
  const data = {
    silentEnabled: input.silentEnabled,
    silentDelayHours: input.silentDelayHours,
    silentMessage: input.silentMessage?.trim() || null,
    silentSecondEnabled: input.silentSecondEnabled,
    silentSecondDelayDays: input.silentSecondDelayDays,
    silentSecondMessage: input.silentSecondMessage?.trim() || null,
    orderEnabled: input.orderEnabled,
    orderReminderMinutesBefore: input.orderReminderMinutesBefore,
    orderMessage: input.orderMessage?.trim() || null,
  };
  const settings = await prisma.followUpSettings.upsert({
    where: { tenantId },
    create: { tenantId, ...data },
    update: data,
  });
  // Mematikan pemicu membatalkan follow-up yang belum terkirim untuk pemicu itu.
  const disabledTriggers = [
    ...(!input.silentEnabled ? ["SILENT_CUSTOMER" as const] : []),
    ...(!input.orderEnabled ? ["CATALOG_ORDER" as const] : []),
  ];
  if (disabledTriggers.length > 0) {
    await prisma.followUpJob.updateMany({
      where: { tenantId, status: "PENDING", trigger: { in: disabledTriggers } },
      data: { status: "CANCELLED", reasonCode: "SETTINGS_DISABLED" },
    });
  }
  return serializeSettings(settings);
}

export async function listFollowUpJobs(actor: FollowUpActor, limit = 30) {
  const tenantId = await tenantIdFor(actor);
  const jobs = await prisma.followUpJob.findMany({
    where: { tenantId },
    orderBy: { createdAt: "desc" },
    take: Math.min(100, Math.max(1, limit)),
  });
  return jobs.map((job) => ({
    id: job.id,
    trigger: job.trigger,
    step: job.step,
    recipientJid: job.recipientJid,
    status: job.status,
    reasonCode: job.reasonCode,
    dueAt: job.dueAt,
    sentAt: job.sentAt,
    createdAt: job.createdAt,
  }));
}

export function renderFollowUpMessage(
  template: string,
  vars: { nama?: string; produk?: string; kode?: string; total?: string },
): string {
  return template
    .replaceAll("{nama}", vars.nama?.trim() || "Kak")
    .replaceAll("{produk}", vars.produk ?? "")
    .replaceAll("{kode}", vars.kode ?? "")
    .replaceAll("{total}", vars.total ?? "")
    .trim();
}

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
// Jendela tangkap pemicu A: hanya pelanggan yang baru melewati jeda dalam
// 24 jam terakhir. Mencegah banjir follow-up ke pelanggan lama saat fitur
// pertama kali dinyalakan.
const SILENT_CATCHUP_MS = DAY_MS;
const MAX_JOBS_PER_SWEEP = 200;

async function createJobIfAbsent(data: Prisma.FollowUpJobCreateInput): Promise<boolean> {
  try {
    await prisma.followUpJob.create({ data });
    return true;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return false;
    throw error;
  }
}

async function createSilentJobs(settings: FollowUpSettings, now: Date): Promise<number> {
  const delayMs = settings.silentDelayHours * HOUR_MS;
  const anchorBefore = new Date(now.getTime() - delayMs);
  const anchorAfter = new Date(anchorBefore.getTime() - SILENT_CATCHUP_MS);
  const sessions = await prisma.session.findMany({
    where: { userId: settings.tenantId, status: "CONNECTED" },
    select: { id: true },
  });
  let created = 0;
  for (const session of sessions) {
    const latestInbound = await prisma.message.groupBy({
      by: ["remoteJid"],
      where: {
        sessionId: session.id,
        fromMe: false,
        remoteJid: { endsWith: "@s.whatsapp.net" },
        timestamp: { gt: anchorAfter, lte: anchorBefore },
      },
      _max: { timestamp: true },
      orderBy: { _max: { timestamp: "desc" } },
      take: MAX_JOBS_PER_SWEEP,
    });
    for (const row of latestInbound) {
      const anchorAt = row._max.timestamp;
      if (!anchorAt) continue;
      // Chat yang lebih baru dari anchor berarti pelanggan sudah membalas lagi;
      // anchor sebenarnya adalah yang terbaru, jadi baris ini bukan yang terakhir.
      const newer = await prisma.message.findFirst({
        where: { sessionId: session.id, remoteJid: row.remoteJid, fromMe: false, timestamp: { gt: anchorAt } },
        select: { id: true },
      });
      if (newer) continue;
      const made = await createJobIfAbsent({
        tenant: { connect: { id: settings.tenantId } },
        session: { connect: { id: session.id } },
        trigger: "SILENT_CUSTOMER",
        step: 1,
        recipientJid: row.remoteJid,
        dedupeKey: `silent:${session.id}:${row.remoteJid}:${anchorAt.getTime()}:1`,
        anchorAt,
        dueAt: new Date(anchorAt.getTime() + delayMs),
      });
      if (made) created += 1;
    }
  }
  // Langkah kedua: hanya sesudah langkah pertama benar-benar terkirim dan
  // pelanggan tetap diam sejak anchor yang sama.
  if (settings.silentSecondEnabled) {
    const sentFirst = await prisma.followUpJob.findMany({
      where: { tenantId: settings.tenantId, trigger: "SILENT_CUSTOMER", step: 1, status: "SENT" },
      orderBy: { sentAt: "desc" },
      take: MAX_JOBS_PER_SWEEP,
    });
    for (const first of sentFirst) {
      if (!first.sessionId) continue;
      // Jendela tangkap yang sama seperti langkah pertama: jangan kirim
      // pesan kedua untuk pelanggan yang diamnya sudah lama sekali.
      const secondDueAt = first.anchorAt.getTime() + settings.silentSecondDelayDays * DAY_MS;
      if (secondDueAt < now.getTime() - SILENT_CATCHUP_MS) continue;
      const made = await createJobIfAbsent({
        tenant: { connect: { id: settings.tenantId } },
        session: { connect: { id: first.sessionId } },
        trigger: "SILENT_CUSTOMER",
        step: 2,
        recipientJid: first.recipientJid,
        dedupeKey: `silent:${first.sessionId}:${first.recipientJid}:${first.anchorAt.getTime()}:2`,
        anchorAt: first.anchorAt,
        dueAt: new Date(first.anchorAt.getTime() + settings.silentSecondDelayDays * DAY_MS),
      });
      if (made) created += 1;
    }
  }
  return created;
}

async function createOrderJobs(settings: FollowUpSettings, now: Date): Promise<number> {
  const session = await prisma.session.findFirst({
    where: { userId: settings.tenantId, status: "CONNECTED" },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  if (!session) return 0;
  const remindFrom = new Date(now.getTime() + settings.orderReminderMinutesBefore * 60 * 1000);
  const orders = await prisma.catalogOrder.findMany({
    where: {
      tenantId: settings.tenantId,
      status: "PENDING_PAYMENT",
      customerPhone: { not: null },
      expiresAt: { gt: now, lte: remindFrom },
    },
    orderBy: { expiresAt: "asc" },
    take: MAX_JOBS_PER_SWEEP,
  });
  let created = 0;
  for (const order of orders) {
    const phone = normalizeWhatsappNumber(order.customerPhone);
    if (!phone) continue;
    const made = await createJobIfAbsent({
      tenant: { connect: { id: settings.tenantId } },
      session: { connect: { id: session.id } },
      catalogOrder: { connect: { id: order.id } },
      trigger: "CATALOG_ORDER",
      step: 1,
      recipientJid: normalizeRecipient(phone),
      dedupeKey: `order:${order.id}`,
      anchorAt: order.createdAt,
      dueAt: new Date(order.expiresAt.getTime() - settings.orderReminderMinutesBefore * 60 * 1000),
    });
    if (made) created += 1;
  }
  return created;
}

async function finishJob(job: FollowUpJob, claimToken: string, data: Prisma.FollowUpJobUpdateManyMutationInput) {
  const result = await prisma.followUpJob.updateMany({
    where: { id: job.id, status: "PROCESSING", lockedBy: claimToken },
    data: { ...data, lockedBy: null, leaseExpiresAt: null },
  });
  return result.count === 1;
}

async function processJob(job: FollowUpJob, now: Date): Promise<string> {
  const claimToken = `followup:${crypto.randomUUID()}`;
  const claimed = await prisma.followUpJob.updateMany({
    where: {
      id: job.id,
      OR: [
        { status: "PENDING" },
        { status: "PROCESSING", leaseExpiresAt: { lt: now } },
      ],
    },
    data: { status: "PROCESSING", lockedBy: claimToken, leaseExpiresAt: new Date(now.getTime() + 60_000), attempts: { increment: 1 } },
  });
  if (claimed.count !== 1) return "CLAIM_LOST";
  const cancel = async (reasonCode: string, status: "CANCELLED" | "SKIPPED" = "CANCELLED") => {
    await finishJob(job, claimToken, { status, reasonCode });
    return reasonCode;
  };
  try {
    const settings = await prisma.followUpSettings.findUnique({ where: { tenantId: job.tenantId } });
    const enabled = job.trigger === "SILENT_CUSTOMER"
      ? settings?.silentEnabled && (job.step === 1 || settings.silentSecondEnabled)
      : settings?.orderEnabled;
    if (!settings || !enabled) return cancel("SETTINGS_DISABLED");

    if (!job.sessionId) return cancel("SESSION_MISSING");
    const session = await prisma.session.findFirst({
      where: { id: job.sessionId, userId: job.tenantId },
      select: { id: true, sessionId: true, status: true },
    });
    if (!session) return cancel("SESSION_MISSING");
    if (session.status !== "CONNECTED") return cancel("SESSION_DISCONNECTED", "SKIPPED");
    if (!job.recipientJid.endsWith("@s.whatsapp.net")) return cancel("RECIPIENT_NOT_PRIVATE");
    if (await isRecipientSuppressed(job.tenantId, job.recipientJid)) return cancel("OPTED_OUT");
    const contactConsent = await prisma.contact.findFirst({
      where: { sessionId: session.id, jid: job.recipientJid },
      select: { consentStatus: true },
    });
    if (contactConsent?.consentStatus === "OPTED_OUT") return cancel("OPTED_OUT");

    let text: string;
    if (job.trigger === "SILENT_CUSTOMER") {
      const replied = await prisma.message.findFirst({
        where: { sessionId: session.id, remoteJid: job.recipientJid, fromMe: false, timestamp: { gt: job.anchorAt } },
        select: { id: true },
      });
      if (replied) return cancel("CUSTOMER_REPLIED");
      // Pemilik membalas manual (dari HP atau dashboard) sesudah anchor:
      // follow-up tidak perlu. Balasan otomatis dan follow-up langkah
      // pertama tidak dihitung sebagai balasan manual.
      const outbound = await prisma.message.findMany({
        where: { sessionId: session.id, remoteJid: job.recipientJid, fromMe: true, timestamp: { gt: job.anchorAt } },
        select: { senderJid: true, messageJob: { select: { operation: true } } },
        take: 50,
      });
      if (outbound.some((row) => row.senderJid === job.recipientJid)) return cancel("SELF_CHAT");
      const manualReply = outbound.some(
        (row) => !row.messageJob || !["autoreply.execute", "followup.execute"].includes(row.messageJob.operation),
      );
      if (manualReply) return cancel("OWNER_REPLIED");
      const contact = await prisma.contact.findFirst({
        where: { sessionId: session.id, jid: job.recipientJid },
        select: { name: true, notify: true },
      });
      const template = job.step === 2 ? settings.silentSecondMessage : settings.silentMessage;
      if (!template?.trim()) return cancel("MESSAGE_EMPTY", "SKIPPED");
      text = renderFollowUpMessage(template, { nama: contact?.name ?? contact?.notify ?? undefined });
    } else {
      if (!job.catalogOrderId) return cancel("ORDER_MISSING");
      const order = await prisma.catalogOrder.findFirst({
        where: { id: job.catalogOrderId, tenantId: job.tenantId },
      });
      if (!order) return cancel("ORDER_MISSING");
      if (order.status !== "PENDING_PAYMENT") return cancel("ORDER_SETTLED");
      if (order.expiresAt <= now) return cancel("ORDER_EXPIRED");
      if (!settings.orderMessage?.trim()) return cancel("MESSAGE_EMPTY", "SKIPPED");
      text = renderFollowUpMessage(settings.orderMessage, {
        nama: order.customerName,
        produk: order.productName,
        kode: order.code,
        total: formatRupiah(order.total),
      });
    }

    const owner = await prisma.user.findUnique({
      where: { id: job.tenantId },
      select: { id: true, role: true, ownerId: true, whatsappNumber: true },
    });
    if (!owner) return cancel("TENANT_MISSING");
    const ownerPhone = normalizeWhatsappNumber(owner.whatsappNumber);
    if (ownerPhone && normalizeRecipient(ownerPhone) === job.recipientJid) {
      return cancel("SELF_CHAT");
    }
    const result = await enqueueMessage({
      actor: { id: owner.id, role: owner.role, ownerId: owner.ownerId },
      operation: "followup.execute",
      idempotencyKey: job.id,
      sessionPublicId: session.sessionId,
      recipient: job.recipientJid,
      type: "TEXT",
      text,
      priority: 10,
    });
    await finishJob(job, claimToken, { status: "SENT", messageJobId: result.job.id, sentAt: now, reasonCode: null });
    return "SENT";
  } catch (error) {
    if (error instanceof QuotaExceededError) return cancel("QUOTA_EXCEEDED", "SKIPPED");
    const attempts = job.attempts + 1;
    if (attempts >= 3) {
      await finishJob(job, claimToken, { status: "FAILED", reasonCode: "SEND_FAILED" });
      return "FAILED";
    }
    await finishJob(job, claimToken, {
      status: "PENDING",
      reasonCode: "RETRY",
      dueAt: new Date(now.getTime() + 5 * 60 * 1000),
    });
    return "RETRY";
  }
}

/** Sweep berkala dari runtime: buat job yang jatuh tempo, lalu proses yang due. */
export async function runFollowUpSweep(now = new Date()) {
  const allSettings = await prisma.followUpSettings.findMany({
    where: { OR: [{ silentEnabled: true }, { orderEnabled: true }] },
  });
  let created = 0;
  for (const settings of allSettings) {
    if (settings.silentEnabled) created += await createSilentJobs(settings, now);
    if (settings.orderEnabled) created += await createOrderJobs(settings, now);
  }
  const due = await prisma.followUpJob.findMany({
    where: {
      dueAt: { lte: now },
      OR: [
        { status: "PENDING" },
        { status: "PROCESSING", leaseExpiresAt: { lt: now } },
      ],
    },
    orderBy: { dueAt: "asc" },
    take: MAX_JOBS_PER_SWEEP,
  });
  const outcomes: Record<string, number> = {};
  for (const job of due) {
    const outcome = await processJob(job, now);
    outcomes[outcome] = (outcomes[outcome] ?? 0) + 1;
  }
  return { created, processed: due.length, outcomes };
}
