import crypto from "node:crypto";
import { MessageJobStatus, MessageJobType, Prisma, type Role } from "@prisma/client";
import { canAccessSession } from "./api-auth";
import { hashCanonicalJson } from "./canonical-json";
import { MessageJobError } from "./message-job-errors";
import { MESSAGE_MAX_ATTEMPTS } from "./message-queue-policy";
import { normalizeRecipient } from "./message-recipient";
import { prisma } from "./prisma";
import { resolveTenantId } from "./billing";
import { commitReservedUsage, releaseReservedUsage, reserveUsage } from "./usage";
import { lockPrivateMediaForUse } from "./private-media-lifecycle";
import { validateRemoteMediaUrl } from "./remote-media";
import { parseContacts, parseLocation, parsePoll, type ContactEntry, type LocationContent, type PollContent } from "./legacy-message-content";

const IDEMPOTENCY_TTL_MS = 7 * 24 * 60 * 60 * 1000;
// Broadcast recipients are charged once in broadcast-service before enqueue.
// Their per-job key marks the quota as prepaid so settlement stays a no-op.
const BROADCAST_PREPAID_QUOTA_PREFIX = "broadcast-prepaid:";

export type MessageJobActor = {
  id: string;
  role: Role;
  ownerId?: string | null;
  apiKeyId?: string;
};

export type EnqueueMessageInput = {
  actor: MessageJobActor;
  operation: string;
  idempotencyKey: string;
  sessionPublicId: string;
  recipient: string;
  type: MessageJobType;
  text?: string;
  caption?: string;
  mediaId?: string;
  mediaUrl?: string;
  fileName?: string;
  mimeType?: string;
  mentions?: string[];
  contacts?: ContactEntry[];
  location?: LocationContent;
  poll?: PollContent;
  quotedMessageId?: string;
  maxAttempts?: number;
  priority?: number;
  /** Internal only: quota was already consumed by the broadcast batch. */
  skipQuotaReservation?: boolean;
  /** Internal only: atomically re-check broadcast ownership before insert. */
  guardBroadcastClaim?: {
    broadcastId: string;
    claimToken: string;
    leaseMs: number;
  };
};

export class IdempotencyConflictError extends MessageJobError {
  constructor() {
    super("IDEMPOTENCY_CONFLICT", "Idempotency key was already used with a different request", 409, false);
  }
}

export class MessageJobNotFoundError extends MessageJobError {
  constructor() {
    super("MESSAGE_JOB_NOT_FOUND", "Message job was not found", 404, false);
  }
}

export class MessageJobStateError extends MessageJobError {
  constructor(message: string) {
    super("INVALID_JOB_STATE", message, 409, false);
  }
}

function publicJob<T extends {
  id: string; status: MessageJobStatus; type: MessageJobType; recipient: string; whatsappMessageId: string | null;
  attempts: number; maxAttempts: number; safeErrorCode: string | null; safeErrorMessage: string | null;
  availableAt: Date; sentAt: Date | null; deliveredAt: Date | null; readAt: Date | null; failedAt: Date | null;
  cancelledAt: Date | null; createdAt: Date; updatedAt: Date;
}>(job: T) {
  return {
    id: job.id,
    status: job.status,
    type: job.type,
    recipient: job.recipient,
    whatsappMessageId: job.whatsappMessageId,
    attempts: job.attempts,
    maxAttempts: job.maxAttempts,
    error: job.safeErrorCode ? { code: job.safeErrorCode, message: job.safeErrorMessage } : null,
    availableAt: job.availableAt,
    sentAt: job.sentAt,
    deliveredAt: job.deliveredAt,
    readAt: job.readAt,
    failedAt: job.failedAt,
    cancelledAt: job.cancelledAt,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
  };
}

export const serializeMessageJob = publicJob;

async function getExistingJob(tenantId: string, operation: string, idempotencyKey: string) {
  return prisma.messageJob.findUnique({
    where: { tenantId_operation_idempotencyKey: { tenantId, operation, idempotencyKey } },
  });
}

export async function enqueueMessage(input: EnqueueMessageInput) {
  const tenantId = await resolveTenantId(input.actor.id);
  if (!tenantId) throw new MessageJobError("TENANT_NOT_FOUND", "Billing tenant was not found", 403, false);
  const allowed = await canAccessSession(input.actor.id, input.actor.role, input.sessionPublicId);
  if (!allowed) throw new MessageJobError("SESSION_FORBIDDEN", "Device was not found or is not accessible", 404, false);

  const session = await prisma.session.findUnique({ where: { sessionId: input.sessionPublicId }, select: { id: true, userId: true } });
  if (!session) throw new MessageJobError("SESSION_NOT_FOUND", "Device was not found", 404, false);
  const recipient = normalizeRecipient(input.recipient);
  const isMediaType = input.type === "IMAGE" || input.type === "VIDEO" || input.type === "AUDIO" || input.type === "DOCUMENT";
  if (input.type === "TEXT" && !input.text?.trim()) throw new MessageJobError("INVALID_MESSAGE", "Text is required", 422, false);
  if (input.type === "TEXT" && (input.mediaId || input.mediaUrl)) {
    throw new MessageJobError("INVALID_MEDIA", "Text messages cannot include media", 422, false);
  }
  if (isMediaType && Boolean(input.mediaId) === Boolean(input.mediaUrl)) {
    throw new MessageJobError("INVALID_MEDIA", "Provide exactly one mediaId or media URL", 422, false);
  }
  if (!isMediaType && input.type !== "TEXT" && (input.mediaId || input.mediaUrl)) {
    throw new MessageJobError("INVALID_MEDIA", "Legacy message types cannot include media", 422, false);
  }
  if (input.type === "CONTACT") input.contacts = parseContacts(input.contacts);
  if (input.type === "LOCATION") input.location = parseLocation(input.location);
  if (input.type === "POLL") input.poll = parsePoll(input.poll);

  const mediaUrl = input.mediaUrl ? await validateRemoteMediaUrl(input.mediaUrl) : undefined;

  if (input.mediaId) {
    const media = await prisma.privateMedia.findFirst({ where: { id: input.mediaId, tenantId, status: "ACTIVE" }, select: { id: true, mediaType: true } });
    if (!media || media.mediaType !== input.type) throw new MessageJobError("MEDIA_NOT_FOUND", "Compatible media was not found", 404, false);
  }

  const requestPayload = {
    sessionId: input.sessionPublicId,
    recipient,
    type: input.type,
    text: input.text?.trim() || null,
    caption: input.caption?.trim() || null,
    mediaId: input.mediaId ?? null,
    mediaUrl: mediaUrl ?? null,
    fileName: input.fileName?.trim() || null,
    mimeType: input.mimeType?.trim().toLowerCase() || null,
    mentions: input.mentions ?? [],
    contacts: input.contacts ?? null,
    location: input.location ? {
      degreesLatitude: input.location.degreesLatitude,
      degreesLongitude: input.location.degreesLongitude,
      ...(input.location.name !== undefined ? { name: input.location.name } : {}),
      ...(input.location.address !== undefined ? { address: input.location.address } : {}),
    } : null,
    poll: input.poll ? {
      name: input.poll.name,
      values: [...input.poll.values],
      selectableCount: input.poll.selectableCount,
    } : null,
    quotedMessageId: input.quotedMessageId ?? null,
  } satisfies Prisma.InputJsonObject;
  const requestHash = hashCanonicalJson(requestPayload);
  const existing = await getExistingJob(tenantId, input.operation, input.idempotencyKey);
  if (existing) {
    if (existing.requestHash !== requestHash) throw new IdempotencyConflictError();
    return { job: publicJob(existing), idempotent: true };
  }

  const quotaReservationKey = input.skipQuotaReservation
    ? `${BROADCAST_PREPAID_QUOTA_PREFIX}${input.operation}:${input.idempotencyKey}`
    : `message-job:${input.operation}:${input.idempotencyKey}`;
  if (!input.skipQuotaReservation) {
    await reserveUsage({
      userId: input.actor.id,
      feature: "MESSAGES_MONTHLY",
      amount: BigInt(1),
      idempotencyKey: quotaReservationKey,
      apiKeyId: input.actor.apiKeyId,
      meta: { sessionId: input.sessionPublicId, operation: input.operation },
    });
  }

  try {
    const job = await prisma.$transaction(async (tx) => {
      if (input.guardBroadcastClaim) {
        const now = new Date();
        const owned = await tx.broadcastLog.updateMany({
          where: {
            id: input.guardBroadcastClaim.broadcastId,
            status: "RUNNING",
            lockedBy: input.guardBroadcastClaim.claimToken,
          },
          data: {
            heartbeatAt: now,
            leaseExpiresAt: new Date(now.getTime() + input.guardBroadcastClaim.leaseMs),
          },
        });
        if (owned.count !== 1) {
          throw new MessageJobError("BROADCAST_CLAIM_LOST", "Broadcast claim lost before enqueue", 409, true);
        }
      }
      if (input.mediaId) await lockPrivateMediaForUse(tx, tenantId, input.mediaId);
      return tx.messageJob.create({ data: {
        tenantId,
        requestedById: input.actor.id,
        sessionId: session.id,
        apiKeyId: input.actor.apiKeyId,
        mediaId: input.mediaId,
        operation: input.operation,
        idempotencyKey: input.idempotencyKey,
        requestHash,
        requestPayload,
        type: input.type,
        recipient,
        text: input.text?.trim(),
        caption: input.caption?.trim(),
        priority: input.priority ?? 0,
        maxAttempts: input.maxAttempts ?? MESSAGE_MAX_ATTEMPTS,
        whatsappMessageId: `PP${crypto.createHash("sha256").update(`${tenantId}:${input.operation}:${input.idempotencyKey}`).digest("hex").slice(0, 30).toUpperCase()}`,
        quotaReservationKey,
        idempotencyRecord: {
          create: {
            tenantId,
            operation: input.operation,
            key: input.idempotencyKey,
            requestHash,
            expiresAt: new Date(Date.now() + IDEMPOTENCY_TTL_MS),
          },
        },
      } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return { job: publicJob(job), idempotent: false };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const raced = await getExistingJob(tenantId, input.operation, input.idempotencyKey);
      if (raced) {
        if (raced.requestHash !== requestHash) throw new IdempotencyConflictError();
        return { job: publicJob(raced), idempotent: true };
      }
    }
    if (!input.skipQuotaReservation) {
      await releaseReservedUsage({ userId: input.actor.id, feature: "MESSAGES_MONTHLY", idempotencyKey: quotaReservationKey }).catch(() => undefined);
    }
    throw error;
  }
}

export async function getMessageJob(actor: MessageJobActor, jobId: string) {
  const tenantId = await resolveTenantId(actor.id);
  if (!tenantId) throw new MessageJobNotFoundError();
  const job = await prisma.messageJob.findFirst({ where: { id: jobId, tenantId } });
  if (!job) throw new MessageJobNotFoundError();
  return publicJob(job);
}

export async function listMessageJobs(actor: MessageJobActor, input: { status?: MessageJobStatus; cursor?: string; limit?: number }) {
  const tenantId = await resolveTenantId(actor.id);
  if (!tenantId) throw new MessageJobNotFoundError();
  const requestedLimit = Number.isInteger(input.limit) ? input.limit! : 25;
  const limit = Math.min(100, Math.max(1, requestedLimit));
  const jobs = await prisma.messageJob.findMany({
    where: { tenantId, ...(input.status ? { status: input.status } : {}) },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(input.cursor ? { cursor: { id: input.cursor }, skip: 1 } : {}),
  });
  const hasMore = jobs.length > limit;
  const page = hasMore ? jobs.slice(0, limit) : jobs;
  return { data: page.map(publicJob), nextCursor: hasMore ? page.at(-1)?.id ?? null : null };
}

export async function cancelMessageJob(actor: MessageJobActor, jobId: string) {
  const tenantId = await resolveTenantId(actor.id);
  if (!tenantId) throw new MessageJobNotFoundError();
  const cancelledAt = new Date();
  const updated = await prisma.messageJob.updateMany({
    where: { id: jobId, tenantId, status: "QUEUED" },
    data: { status: "CANCELLED", cancelledAt, lockedBy: null, leaseExpiresAt: null, heartbeatAt: null },
  });
  if (updated.count === 0) {
    const existing = await prisma.messageJob.findFirst({ where: { id: jobId, tenantId } });
    if (!existing) throw new MessageJobNotFoundError();
    throw new MessageJobStateError("Only a queued message can be cancelled");
  }
  const job = await prisma.messageJob.findUniqueOrThrow({ where: { id: jobId } });
  if (!job.quotaReservationKey.startsWith(BROADCAST_PREPAID_QUOTA_PREFIX)) {
    await releaseReservedUsage({ userId: job.requestedById, feature: "MESSAGES_MONTHLY", idempotencyKey: job.quotaReservationKey });
  }
  return publicJob(job);
}

// Only finished jobs may be removed. QUEUED/PROCESSING stay cancellable via
// the normal cancel flow because a live dispatch must never be deleted out
// from under the worker; deletion is a cleanup action for history rows.
const DELETABLE_JOB_STATUSES: MessageJobStatus[] = ["SENT", "DELIVERED", "READ", "FAILED", "CANCELLED"];

/**
 * Permanently remove a terminal message job (SENT/DELIVERED/READ/FAILED/
 * CANCELLED) and its attempt/delivery-event history. The media reference is
 * released first because media rows are protected (onDelete: Restrict) while a
 * job references them, and a terminal job is no longer a retryable or active
 * workflow. Deleting the row also drops its idempotency record, so replaying
 * the same Idempotency-Key after deletion would enqueue a new message instead
 * of returning the deleted job — the same behaviour the 7-day key expiry
 * already produces, just earlier.
 */
export async function deleteMessageJob(actor: MessageJobActor, jobId: string) {
  const tenantId = await resolveTenantId(actor.id);
  if (!tenantId) throw new MessageJobNotFoundError();
  const deleted = await prisma.$transaction(async (tx) => {
    await tx.messageJob.updateMany({
      where: { id: jobId, tenantId, status: { in: DELETABLE_JOB_STATUSES }, mediaId: { not: null } },
      data: { mediaId: null },
    });
    return tx.messageJob.deleteMany({
      where: { id: jobId, tenantId, status: { in: DELETABLE_JOB_STATUSES } },
    });
  });
  if (deleted.count === 0) {
    const existing = await prisma.messageJob.findFirst({ where: { id: jobId, tenantId }, select: { status: true } });
    if (!existing) throw new MessageJobNotFoundError();
    throw new MessageJobStateError("Only a sent, delivered, read, failed, or cancelled message can be deleted; cancel a queued message instead");
  }
  return { id: jobId, deleted: true as const };
}

export async function retryMessageJob(actor: MessageJobActor, jobId: string) {
  const tenantId = await resolveTenantId(actor.id);
  if (!tenantId) throw new MessageJobNotFoundError();
  const job = await prisma.messageJob.findFirst({ where: { id: jobId, tenantId } });
  if (!job) throw new MessageJobNotFoundError();
  if (job.status !== "FAILED") throw new MessageJobStateError("Only a failed message can be retried");

  const quotaReservationKey = `message-retry:${crypto.createHash("sha256").update(`${job.id}:${job.attempts}`).digest("hex")}`;
  let reserved = false;
  try {
    await reserveUsage({
      userId: actor.id,
      feature: "MESSAGES_MONTHLY",
      amount: BigInt(1),
      idempotencyKey: quotaReservationKey,
      apiKeyId: actor.apiKeyId,
      meta: { messageJobId: job.id, operation: "message.retry" },
    });
    reserved = true;

    const updated = await prisma.messageJob.updateMany({
      where: { id: job.id, tenantId, status: "FAILED" },
      data: {
        status: "QUEUED",
        availableAt: new Date(),
        maxAttempts: Math.max(job.maxAttempts, job.attempts + 5),
        quotaReservationKey,
        failedAt: null,
        deadLetteredAt: null,
        safeErrorCode: null,
        safeErrorMessage: null,
        lastErrorAt: null,
      },
    });
    if (updated.count === 0) {
      const current = await prisma.messageJob.findUniqueOrThrow({ where: { id: job.id } });
      if (current.status === "QUEUED") {
        // A concurrent retry or the worker recovery path already queued the
        // job. If that path uses a different reservation key, this attempt's
        // reservation would otherwise stay in `reserved` forever.
        if (current.quotaReservationKey !== quotaReservationKey) {
          await releaseReservedUsage({
            userId: actor.id,
            feature: "MESSAGES_MONTHLY",
            idempotencyKey: quotaReservationKey,
          }).catch(() => undefined);
        }
        return publicJob(current);
      }
      throw new MessageJobStateError("Message state changed before retry could start");
    }
  } catch (error) {
    // The reservation is only consumed when the retry actually starts. If the
    // conditional update lost a race or the database call failed, release it so
    // a failed retry cannot permanently consume monthly quota.
    if (reserved) {
      await releaseReservedUsage({
        userId: actor.id,
        feature: "MESSAGES_MONTHLY",
        idempotencyKey: quotaReservationKey,
      }).catch(() => undefined);
    }
    throw error;
  }
  return publicJob(await prisma.messageJob.findUniqueOrThrow({ where: { id: job.id } }));
}

export async function settleMessageQuota(job: { requestedById: string; quotaReservationKey: string }, outcome: "COMMIT" | "RELEASE") {
  // A prepaid broadcast recipient has no per-job reservation to settle.
  if (job.quotaReservationKey.startsWith(BROADCAST_PREPAID_QUOTA_PREFIX)) return;
  if (outcome === "COMMIT") {
    return commitReservedUsage({ userId: job.requestedById, feature: "MESSAGES_MONTHLY", idempotencyKey: job.quotaReservationKey });
  }
  return releaseReservedUsage({ userId: job.requestedById, feature: "MESSAGES_MONTHLY", idempotencyKey: job.quotaReservationKey });
}
