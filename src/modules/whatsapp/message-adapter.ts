import crypto from "node:crypto";
import type { AnyMessageContent, WAMessage } from "@whiskeysockets/baileys";
import type { ClaimedMessageJob } from "@/lib/message-queue";
import { MessageJobError } from "@/lib/message-job-errors";
import { loadPrivateMediaObject } from "@/lib/private-media-storage";
import { checkPersistentRateLimit } from "@/lib/rate-limit";
import { logger } from "@/lib/logger";
import { buildRemoteMediaContent, fetchRemoteMediaBuffer, remoteMediaFromRequestPayload } from "@/lib/remote-media";
import { onMessageSent } from "@/lib/webhook";
import { buildQuotedMessage } from "@/lib/whatsapp-message";
import { legacyContentFromPayload } from "@/lib/legacy-message-content";
import { prisma } from "@/lib/prisma";
import { waManager } from "./manager";

async function buildMessageContent(job: ClaimedMessageJob): Promise<AnyMessageContent> {
  const requestPayload = typeof job.requestPayload === "object" && job.requestPayload !== null && !Array.isArray(job.requestPayload)
    ? job.requestPayload
    : {};
  if (job.type === "CONTACT" || job.type === "LOCATION" || job.type === "POLL") {
    return legacyContentFromPayload(job.type, requestPayload);
  }
  if (job.type === "TEXT") {
    const mentions = Array.isArray(requestPayload.mentions)
      ? requestPayload.mentions.filter((value): value is string => typeof value === "string")
      : [];
    return { text: job.text ?? "", ...(mentions.length > 0 ? { mentions } : {}) };
  }
  const remote = remoteMediaFromRequestPayload(job.requestPayload);
  if (remote) {
    // The URL was validated when the job was enqueued, but handing it to
    // Baileys lets it follow redirects and re-resolve DNS without any SSRF
    // guard. Download through the guarded fetcher (every redirect hop is
    // re-validated, size capped) and send the buffer instead.
    const buffer = await fetchRemoteMediaBuffer(remote);
    return buildRemoteMediaContent(job.type, remote, buffer, job.caption);
  }
  if (!job.media || job.media.status !== "ACTIVE") {
    throw new MessageJobError("MEDIA_UNAVAILABLE", "Media is unavailable or invalid", 422, false);
  }

  const buffer = await loadPrivateMediaObject({ cacheKey: job.media.id, storagePath: job.media.storagePath });
  if (!buffer) throw new MessageJobError("MEDIA_UNAVAILABLE", "Media file is unavailable", 410, false);
  const checksum = crypto.createHash("sha256").update(buffer).digest("hex");
  if (checksum !== job.media.checksumSha256 || BigInt(buffer.length) !== job.media.sizeBytes) {
    throw new MessageJobError("MEDIA_INTEGRITY_FAILED", "Media failed integrity validation", 410, false);
  }

  const common = { caption: job.caption || undefined, mimetype: job.media.mimeType };
  if (job.type === "IMAGE") return { image: buffer, ...common };
  if (job.type === "VIDEO") return { video: buffer, ...common };
  if (job.type === "AUDIO") return { audio: buffer, mimetype: job.media.mimeType, ptt: false };
  return { document: buffer, fileName: job.media.originalName, ...common };
}

const recoveryAttempts = new Map<string, number>();
const RECOVERY_COOLDOWN_MS = 30_000;

/**
 * A session can stay CONNECTED in the database after its in-memory instance
 * was dropped (for example when the runtime lease could not be renewed during
 * a database outage). Re-create it once before failing the job; the lease in
 * startSession prevents a second worker from taking over.
 */
async function tryRehydrateSession(sessionId: string) {
  const now = Date.now();
  const last = recoveryAttempts.get(sessionId) ?? 0;
  if (now - last < RECOVERY_COOLDOWN_MS) return;
  recoveryAttempts.set(sessionId, now);
  try {
    await waManager.startSession(sessionId);
    logger.warn("MessageAdapter", `Rehydrated session ${sessionId} before dispatch`);
  } catch (error) {
    logger.error("MessageAdapter", `Session ${sessionId} could not be rehydrated`, error);
  }
}

export async function dispatchQueuedMessage(job: ClaimedMessageJob) {
  let instance = waManager.getInstance(job.session.sessionId);
  if (!instance?.socket || instance.status !== "CONNECTED") {
    await tryRehydrateSession(job.session.sessionId);
    instance = waManager.getInstance(job.session.sessionId);
  }
  if (!instance?.socket || instance.status !== "CONNECTED") {
    throw new MessageJobError("SESSION_NOT_READY", "WhatsApp device is not ready", 503, true);
  }

  // Re-verify catalog order state right before sending so a payment or
  // cancellation that happened while the follow-up sat in the queue never
  // triggers a stale unpaid-order reminder.
  if (job.operation === "followup.execute") {
    const followUp = await prisma.followUpJob.findFirst({
      where: { messageJobId: job.id, tenantId: job.tenantId },
      select: { id: true, trigger: true, catalogOrderId: true },
    });
    if (followUp?.trigger === "CATALOG_ORDER" && followUp.catalogOrderId) {
      const order = await prisma.catalogOrder.findFirst({
        where: { id: followUp.catalogOrderId, tenantId: job.tenantId },
        select: { status: true, expiresAt: true },
      });
      if (!order || order.status !== "PENDING_PAYMENT" || order.expiresAt <= new Date()) {
        const reasonCode = !order
          ? "ORDER_MISSING"
          : order.status !== "PENDING_PAYMENT"
            ? "ORDER_SETTLED"
            : "ORDER_EXPIRED";
        // The follow-up was marked SENT at enqueue time; cancelling here
        // keeps the dashboard honest. Guarded on SENT so a job already
        // resolved elsewhere is never overwritten. A database failure here
        // propagates so the queue retries and re-checks, instead of the
        // reminder silently staying "Terkirim".
        await prisma.followUpJob.updateMany({
          where: { id: followUp.id, tenantId: job.tenantId, status: "SENT" },
          data: { status: "CANCELLED", reasonCode, sentAt: null },
        });
        throw new MessageJobError("ORDER_SETTLED", "Order sudah dibayar, dibatalkan, atau melewati batas waktu", 409, false);
      }
    }
  }

  const rateLimit = await checkPersistentRateLimit(`message-device:${job.sessionId}`, 30, 60_000);
  if (!rateLimit.success) {
    throw new MessageJobError("DEVICE_RATE_LIMITED", "Device delivery rate limit reached", 429, true);
  }

  const content = await buildMessageContent(job);
  const requestPayload = typeof job.requestPayload === "object" && job.requestPayload !== null && !Array.isArray(job.requestPayload)
    ? job.requestPayload
    : {};
  const quotedMessageId = typeof requestPayload.quotedMessageId === "string" ? requestPayload.quotedMessageId : undefined;
  const quoted = quotedMessageId
    ? await buildQuotedMessage(job.session.sessionId, job.recipient, quotedMessageId)
    : undefined;
  if (job.operation === "broadcast.execute") {
    // The recipient id is also the durable idempotency key, including for an
    // orphaned job whose messageJobId was never finalized. Completed broadcasts
    // are intentionally allowed to deliver their already-enqueued jobs.
    const cancelled = await prisma.broadcastRecipient.findFirst({
      where: { id: job.idempotencyKey, broadcastLog: { status: "CANCELLED" } },
      select: { id: true },
    });
    if (cancelled) {
      throw new MessageJobError("BROADCAST_CANCELLED", "Broadcast was cancelled before delivery", 409, false);
    }
  }
  const result = await instance.socket.sendMessage(job.recipient, content, {
    messageId: job.whatsappMessageId ?? undefined,
    ...(quoted ? { quoted } : {}),
  });
  const messageId = result?.key.id ?? job.whatsappMessageId;
  if (!messageId) throw new MessageJobError("DELIVERY_RESULT_INVALID", "WhatsApp did not return a message identifier", 503, true);

  const webhookMessage: WAMessage = {
    key: result?.key ?? { id: messageId, remoteJid: job.recipient, fromMe: true },
    message: result?.message,
    messageTimestamp: Math.floor(Date.now() / 1000),
  };
  // Persist the single message.sent event before returning. The queue used to
  // create a second event with a different payload; the event key is now the
  // WhatsApp message id so both paths deduplicate in the outbox.
  await onMessageSent(job.session.sessionId, webhookMessage, { jobId: job.id }).catch(() => undefined);
  return { whatsappMessageId: messageId };
}
