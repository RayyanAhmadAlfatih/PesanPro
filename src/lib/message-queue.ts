import crypto from "node:crypto";
import { MessageJobStatus, Prisma, type MessageDeliveryEventType } from "@prisma/client";
import { classifyMessageDispatchError } from "./message-job-errors";
import { settleMessageQuota } from "./message-job-service";
import { calculateMessageRetryDelay, MESSAGE_MAX_ATTEMPTS } from "./message-queue-policy";
import { prisma } from "./prisma";
import { logger } from "./logger";
import { createWebhookOutboxEvent } from "./webhook-outbox";

export const DEFAULT_MESSAGE_LEASE_MS = 30_000;

export type ClaimedMessageJob = NonNullable<Awaited<ReturnType<typeof claimNextMessageJob>>>;

export async function claimNextMessageJob(workerId: string, leaseMs = DEFAULT_MESSAGE_LEASE_MS) {
  if (!workerId.trim()) throw new Error("workerId is required");
  if (!Number.isInteger(leaseMs) || leaseMs < 5_000) throw new Error("leaseMs must be at least 5000");

  const now = new Date();
  const leaseExpiresAt = new Date(now.getTime() + leaseMs);
  const claimToken = `${workerId}:${crypto.randomUUID()}`;

  const claimed = await prisma.$executeRaw(Prisma.sql`
    UPDATE MessageJob AS job
    INNER JOIN (
      SELECT candidate.id
      FROM (
        SELECT id
        FROM MessageJob
        WHERE
          (
            (status = 'QUEUED' AND availableAt <= ${now})
            OR (status = 'PROCESSING' AND leaseExpiresAt < ${now})
          )
          AND attempts < maxAttempts
        ORDER BY priority DESC, availableAt ASC, createdAt ASC
        LIMIT 1
      ) AS candidate
    ) AS selected ON selected.id = job.id
    SET
      job.status = 'PROCESSING',
      job.lockedBy = ${claimToken},
      job.leaseExpiresAt = ${leaseExpiresAt},
      job.heartbeatAt = ${now},
      job.attempts = job.attempts + 1,
      job.updatedAt = ${now}
    WHERE
      (
        (job.status = 'QUEUED' AND job.availableAt <= ${now})
        OR (job.status = 'PROCESSING' AND job.leaseExpiresAt < ${now})
      )
      AND job.attempts < job.maxAttempts
  `);

  if (claimed !== 1) return null;
  const job = await prisma.messageJob.findFirst({
    where: { lockedBy: claimToken, status: "PROCESSING" },
    include: { session: true, media: true },
  });
  if (!job) return null;

  await prisma.messageJobAttempt.upsert({
    where: { jobId_attemptNumber: { jobId: job.id, attemptNumber: job.attempts } },
    create: { jobId: job.id, attemptNumber: job.attempts, workerId: claimToken },
    update: { workerId: claimToken, status: "PROCESSING", safeErrorCode: null, safeErrorMessage: null, finishedAt: null },
  });
  return { ...job, claimToken };
}

export async function heartbeatMessageJob(jobId: string, claimToken: string, leaseMs = DEFAULT_MESSAGE_LEASE_MS) {
  const now = new Date();
  return prisma.messageJob.updateMany({
    where: { id: jobId, status: "PROCESSING", lockedBy: claimToken },
    data: { heartbeatAt: now, leaseExpiresAt: new Date(now.getTime() + leaseMs) },
  });
}

export async function completeMessageJob(job: ClaimedMessageJob, whatsappMessageId: string) {
  const owned = await prisma.messageJob.findFirst({
    where: { id: job.id, status: "PROCESSING", lockedBy: job.claimToken },
    select: { id: true },
  });
  if (!owned) return false;

  await settleMessageQuota(job, "COMMIT");
  const now = new Date();
  const result = await prisma.$transaction(async (tx) => {
    const updated = await tx.messageJob.updateMany({
      where: { id: job.id, status: "PROCESSING", lockedBy: job.claimToken },
      data: {
        status: "SENT",
        whatsappMessageId,
        sentAt: now,
        lockedBy: null,
        leaseExpiresAt: null,
        heartbeatAt: null,
        safeErrorCode: null,
        safeErrorMessage: null,
        lastErrorAt: null,
      },
    });
    if (updated.count === 0) return false;
    await tx.broadcastRecipient.updateMany({
      // A retried broadcast message may still carry the FAILED snapshot from
      // its previous attempt. Mark it SENT as well, otherwise the broadcast
      // report keeps showing a failure for a message that did arrive.
      where: { messageJobId: job.id, status: { in: ["ENQUEUED", "FAILED"] } },
      data: { status: "SENT", sentAt: now, safeErrorCode: null, safeErrorMessage: null },
    });
    await tx.messageJobAttempt.update({
      where: { jobId_attemptNumber: { jobId: job.id, attemptNumber: job.attempts } },
      data: { status: "SUCCEEDED", finishedAt: now },
    });
    await tx.messageDeliveryEvent.upsert({
      where: { jobId_type_whatsappMessageId: { jobId: job.id, type: "SENT", whatsappMessageId } },
      create: { jobId: job.id, type: "SENT", whatsappMessageId, occurredAt: now },
      update: {},
    });
    // message.sent is emitted once by the WhatsApp adapter/store path, keyed by
    // the WhatsApp message id. Creating a second event here produced duplicate
    // deliveries with a different payload for every queued message.
    return true;
  });
  return result;
}

export async function failMessageJob(job: ClaimedMessageJob, error: unknown) {
  const safeError = classifyMessageDispatchError(error);
  const now = new Date();
  const effectiveMaxAttempts = Math.max(job.maxAttempts, MESSAGE_MAX_ATTEMPTS);
  const shouldRetry = safeError.retryable && job.attempts < effectiveMaxAttempts;
  const broadcastCancelled = safeError.code === "BROADCAST_CANCELLED";
  const owned = await prisma.messageJob.findFirst({
    where: { id: job.id, status: "PROCESSING", lockedBy: job.claimToken },
    select: { id: true },
  });
  if (!owned) return { updated: false, retrying: false, error: safeError };

  if (!shouldRetry) await settleMessageQuota(job, "RELEASE");
  const availableAt = shouldRetry ? new Date(now.getTime() + calculateMessageRetryDelay(job.attempts)) : now;
  const result = await prisma.$transaction(async (tx) => {
    const updated = await tx.messageJob.updateMany({
      where: { id: job.id, status: "PROCESSING", lockedBy: job.claimToken },
      data: {
        status: shouldRetry ? "QUEUED" : broadcastCancelled ? "CANCELLED" : "FAILED",
        maxAttempts: effectiveMaxAttempts,
        availableAt,
        failedAt: shouldRetry || broadcastCancelled ? null : now,
        deadLetteredAt: shouldRetry || broadcastCancelled ? null : now,
        ...(broadcastCancelled ? { cancelledAt: now } : {}),
        safeErrorCode: safeError.code,
        safeErrorMessage: safeError.message,
        lastErrorAt: now,
        lockedBy: null,
        leaseExpiresAt: null,
        heartbeatAt: null,
      },
    });
    if (updated.count === 0) return false;
    if (!shouldRetry) {
      // Only recipients that have not already been delivered are downgraded;
      // a late failure must not rewrite a SENT snapshot as FAILED. A cancelled
      // broadcast is terminal too, including an orphaned recipient row.
      await tx.broadcastRecipient.updateMany({
        where: broadcastCancelled ? {
          OR: [
            { messageJobId: job.id, status: { in: ["ENQUEUED", "PENDING", "CLAIMED"] } },
            { id: job.idempotencyKey, status: { in: ["ENQUEUED", "PENDING", "CLAIMED"] } },
          ],
        } : { messageJobId: job.id, status: "ENQUEUED" },
        data: broadcastCancelled
          ? { status: "CANCELLED", skippedAt: now, failedAt: null, safeErrorCode: "BROADCAST_CANCELLED", safeErrorMessage: safeError.message }
          : { status: "FAILED", failedAt: now, safeErrorCode: safeError.code, safeErrorMessage: safeError.message },
      });
    }
    await tx.messageJobAttempt.update({
      where: { jobId_attemptNumber: { jobId: job.id, attemptNumber: job.attempts } },
      data: {
        status: "FAILED",
        safeErrorCode: safeError.code,
        safeErrorMessage: safeError.message,
        finishedAt: now,
      },
    });
    if (!shouldRetry && !broadcastCancelled && job.whatsappMessageId) {
      await tx.messageDeliveryEvent.upsert({
        where: {
          jobId_type_whatsappMessageId: {
            jobId: job.id,
            type: "FAILED",
            whatsappMessageId: job.whatsappMessageId,
          },
        },
        create: { jobId: job.id, type: "FAILED", whatsappMessageId: job.whatsappMessageId, occurredAt: now },
        update: {},
      });
    }
    if (!shouldRetry && !broadcastCancelled) {
      await createWebhookOutboxEvent(tx, {
        tenantId: job.tenantId,
        sessionDbId: job.sessionId,
        sessionPublicId: job.session.sessionId,
        eventType: "message.status",
        eventKey: `message-job:${job.id}:FAILED`,
        data: { jobId: job.id, messageId: job.whatsappMessageId, recipient: job.recipient, status: "FAILED", errorCode: safeError.code },
        now,
      });
    }
    return true;
  });
  return { updated: result, retrying: result && shouldRetry, error: safeError, availableAt };
}

export async function recoverMessageJobsForWorker(workerId: string) {
  const claims = await prisma.messageJob.findMany({
    where: { status: "PROCESSING", lockedBy: { startsWith: `${workerId}:` } },
    select: {
      id: true,
      attempts: true,
      maxAttempts: true,
      requestedById: true,
      quotaReservationKey: true,
      tenantId: true,
      sessionId: true,
      recipient: true,
      whatsappMessageId: true,
      session: { select: { sessionId: true } },
    },
  });
  if (claims.length === 0) return 0;
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    for (const job of claims) {
      await tx.messageJobAttempt.updateMany({
        where: { jobId: job.id, attemptNumber: job.attempts, status: "PROCESSING" },
        data: {
          status: "FAILED",
          safeErrorCode: "WORKER_SHUTDOWN",
          safeErrorMessage: "Worker stopped before delivery completed",
          finishedAt: now,
        },
      });
    }
    // Only jobs with attempts left may go back to QUEUED. The claim query
    // requires attempts < maxAttempts, so requeueing an exhausted job would
    // strand it in QUEUED forever while its quota reservation stays held.
    // Exhausted jobs are dead-lettered below instead.
    const recoverableIds = claims.filter((job) => job.attempts < job.maxAttempts).map((job) => job.id);
    if (recoverableIds.length > 0) {
      await tx.messageJob.updateMany({
        where: { id: { in: recoverableIds }, status: "PROCESSING", lockedBy: { startsWith: `${workerId}:` } },
        data: {
          status: "QUEUED",
          availableAt: now,
          lockedBy: null,
          leaseExpiresAt: null,
          heartbeatAt: null,
          safeErrorCode: "WORKER_SHUTDOWN",
          safeErrorMessage: "Worker stopped before delivery completed",
          lastErrorAt: now,
        },
      });
    }
  });

  const exhausted = claims.filter((job) => job.attempts >= job.maxAttempts);
  for (const job of exhausted) {
    await settleMessageQuota(job, "RELEASE").catch((error) => {
      logger.error("MessageQueue", `Failed to release quota for dead-lettered job ${job.id}`, error);
    });
  }
  if (exhausted.length > 0) {
    await prisma.$transaction(async (tx) => {
      for (const job of exhausted) {
        const changed = await tx.messageJob.updateMany({
          where: { id: job.id, status: "PROCESSING", lockedBy: { startsWith: `${workerId}:` } },
          data: {
            status: "FAILED",
            failedAt: now,
            deadLetteredAt: now,
            safeErrorCode: "ATTEMPTS_EXHAUSTED",
            safeErrorMessage: "Delivery attempts were exhausted",
            lastErrorAt: now,
            lockedBy: null,
            leaseExpiresAt: null,
            heartbeatAt: null,
          },
        });
        if (changed.count === 0) continue;
        await tx.broadcastRecipient.updateMany({
          where: { messageJobId: job.id, status: "ENQUEUED" },
          data: {
            status: "FAILED",
            failedAt: now,
            safeErrorCode: "ATTEMPTS_EXHAUSTED",
            safeErrorMessage: "Delivery attempts were exhausted",
          },
        });
        if (job.whatsappMessageId) {
          await tx.messageDeliveryEvent.upsert({
            where: {
              jobId_type_whatsappMessageId: {
                jobId: job.id,
                type: "FAILED",
                whatsappMessageId: job.whatsappMessageId,
              },
            },
            create: {
              jobId: job.id,
              type: "FAILED",
              whatsappMessageId: job.whatsappMessageId,
              occurredAt: now,
            },
            update: {},
          });
        }
        if (job.session.sessionId) {
          await createWebhookOutboxEvent(tx, {
            tenantId: job.tenantId,
            sessionDbId: job.sessionId,
            sessionPublicId: job.session.sessionId,
            eventType: "message.status",
            eventKey: `message-job:${job.id}:FAILED`,
            data: {
              jobId: job.id,
              messageId: job.whatsappMessageId,
              recipient: job.recipient,
              status: "FAILED",
              errorCode: "ATTEMPTS_EXHAUSTED",
            },
            now,
          });
        }
      }
    });
  }
  return claims.length;
}

/**
 * Dead-letter jobs that exhausted their attempts while a worker held an expired
 * lease (for example after a hard process kill during dispatch). The claim query
 * refuses to pick these up, so without this sweep they would sit in PROCESSING
 * forever. Called once per worker start.
 */
export async function deadLetterExhaustedMessageJobs(limit = 200) {
  const now = new Date();
  // A merely-stalled worker that later finishes its send must not find its job
  // already reported FAILED. Exhausted jobs cannot be claimed by anyone (the
  // claim query requires attempts < maxAttempts), so waiting one extra minute
  // only delays cleanup of truly-dead claims; it never blocks new work.
  const graceCutoff = new Date(now.getTime() - 60_000);
  const exhausted = await prisma.$queryRaw<Array<{
    id: string;
    attempts: number;
    requestedById: string;
    quotaReservationKey: string;
    tenantId: string;
    sessionId: string;
    recipient: string;
    whatsappMessageId: string | null;
    sessionPublicId: string | null;
  }>>(Prisma.sql`
    SELECT job.id, job.attempts, job.requestedById, job.quotaReservationKey,
           job.tenantId, job.sessionId, job.recipient, job.whatsappMessageId,
           session.sessionId AS sessionPublicId
    FROM MessageJob AS job
    LEFT JOIN Session AS session ON session.id = job.sessionId
    WHERE job.status = 'PROCESSING'
      AND job.leaseExpiresAt < ${graceCutoff}
      AND job.attempts >= job.maxAttempts
    LIMIT ${Math.min(1000, Math.max(1, limit))}
  `);
  if (exhausted.length === 0) return 0;

  // A dead-lettered job is terminal, so its reservation must not stay in
  // `reserved` forever. This sweep runs after a hard kill, which is exactly
  // the case where the normal failure path never got to settle the quota.
  for (const job of exhausted) {
    await settleMessageQuota(job, "RELEASE").catch((error) => {
      logger.error("MessageQueue", `Failed to release quota for dead-lettered job ${job.id}`, error);
    });
  }

  await prisma.$transaction(async (tx) => {
    for (const job of exhausted) {
      await tx.messageJobAttempt.updateMany({
        where: { jobId: job.id, attemptNumber: job.attempts, status: "PROCESSING" },
        data: {
          status: "FAILED",
          safeErrorCode: "ATTEMPTS_EXHAUSTED",
          safeErrorMessage: "Delivery attempts were exhausted",
          finishedAt: now,
        },
      });
      const changed = await tx.messageJob.updateMany({
        where: { id: job.id, status: "PROCESSING", leaseExpiresAt: { lt: now } },
        data: {
          status: "FAILED",
          failedAt: now,
          deadLetteredAt: now,
          safeErrorCode: "ATTEMPTS_EXHAUSTED",
          safeErrorMessage: "Delivery attempts were exhausted",
          lastErrorAt: now,
          lockedBy: null,
          leaseExpiresAt: null,
          heartbeatAt: null,
        },
      });
      if (changed.count === 0) continue;
      await tx.broadcastRecipient.updateMany({
        where: { messageJobId: job.id, status: "ENQUEUED" },
        data: {
          status: "FAILED",
          failedAt: now,
          safeErrorCode: "ATTEMPTS_EXHAUSTED",
          safeErrorMessage: "Delivery attempts were exhausted",
        },
      });
      if (job.whatsappMessageId) {
        await tx.messageDeliveryEvent.upsert({
          where: {
            jobId_type_whatsappMessageId: {
              jobId: job.id,
              type: "FAILED",
              whatsappMessageId: job.whatsappMessageId,
            },
          },
          create: {
            jobId: job.id,
            type: "FAILED",
            whatsappMessageId: job.whatsappMessageId,
            occurredAt: now,
          },
          update: {},
        });
      }
      if (job.sessionPublicId) {
        await createWebhookOutboxEvent(tx, {
          tenantId: job.tenantId,
          sessionDbId: job.sessionId,
          sessionPublicId: job.sessionPublicId,
          eventType: "message.status",
          eventKey: `message-job:${job.id}:FAILED`,
          data: {
            jobId: job.id,
            messageId: job.whatsappMessageId,
            recipient: job.recipient,
            status: "FAILED",
            errorCode: "ATTEMPTS_EXHAUSTED",
          },
          now,
        });
      }
    }
  });
  return exhausted.length;
}

const deliveryProgress: Record<MessageJobStatus, number> = {
  QUEUED: 0,
  PROCESSING: 1,
  SENT: 2,
  DELIVERED: 3,
  READ: 4,
  FAILED: -1,
  CANCELLED: -1,
};

export async function recordMessageDeliveryStatus(
  whatsappMessageId: string,
  type: Extract<MessageDeliveryEventType, "SENT" | "DELIVERED" | "READ">,
  payload?: Prisma.InputJsonValue,
) {
  const job = await prisma.messageJob.findUnique({ where: { whatsappMessageId }, include: { session: { select: { sessionId: true } } } });
  if (type === "SENT" && (job?.status === "QUEUED" || job?.status === "PROCESSING")) return false;
  if (!job || deliveryProgress[job.status] < 0 || deliveryProgress[type] <= deliveryProgress[job.status]) return false;
  const now = new Date();
  // One event per (message, status). The store also dispatches message.status
  // for messages sent outside the queue; both paths use this key so the outbox
  // collapses the duplicate payloads.
  const remoteJid = payload && typeof payload === "object" && !Array.isArray(payload) && typeof (payload as Record<string, unknown>).remoteJid === "string"
    ? (payload as Record<string, unknown>).remoteJid as string
    : null;
  await prisma.$transaction(async (tx) => {
    const updated = await tx.messageJob.updateMany({
      where: {
        id: job.id,
        status: type === "SENT" ? { in: ["QUEUED", "PROCESSING"] } : type === "DELIVERED" ? { in: ["SENT"] } : { in: ["SENT", "DELIVERED"] },
      },
      data: {
        status: type,
        ...(type === "SENT" ? { sentAt: now } : {}),
        ...(type === "DELIVERED" ? { deliveredAt: now } : {}),
        ...(type === "READ" ? { deliveredAt: job.deliveredAt ?? now, readAt: now } : {}),
      },
    });
    if (updated.count === 0) return;
    await tx.broadcastRecipient.updateMany({
      where: { messageJobId: job.id, status: { in: type === "SENT" ? ["ENQUEUED"] : type === "DELIVERED" ? ["SENT"] : ["SENT", "DELIVERED"] } },
      data: {
        status: type,
        ...(type === "SENT" ? { sentAt: now } : {}),
      },
    });
    await tx.messageDeliveryEvent.upsert({
      where: { jobId_type_whatsappMessageId: { jobId: job.id, type, whatsappMessageId } },
      create: { jobId: job.id, type, whatsappMessageId, occurredAt: now, payload },
      update: {},
    });
    await createWebhookOutboxEvent(tx, {
      tenantId: job.tenantId,
      sessionDbId: job.sessionId,
      sessionPublicId: job.session.sessionId,
      eventType: "message.status",
      eventKey: `message.status:${whatsappMessageId}:${type}`,
      data: { jobId: job.id, messageId: whatsappMessageId, recipient: job.recipient, remoteJid, status: type, payload: payload ?? null },
      now,
    });
  });
  return true;
}
