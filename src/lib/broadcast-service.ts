import crypto from "node:crypto";
import { Prisma, type BroadcastStatus, type Role } from "@prisma/client";
import { canAccessSession } from "./api-auth";
import { resolveTenantId, requireEntitlement } from "./billing";
import { prepareRecipientDataSnapshots } from "./broadcast-policy";
import { validateBroadcastPackageLimits } from "./package-policy";
import { hashCanonicalJson } from "./canonical-json";
import { IdempotencyConflictError } from "./message-job-service";
import { MessageJobError } from "./message-job-errors";
import { prisma } from "./prisma";
import { validateBroadcastTemplate } from "./broadcast-template";
import { commitReservedUsage, releaseReservedUsage, reserveUsage } from "./usage";
import { lockPrivateMediaForUse } from "./private-media-lifecycle";

export type BroadcastActor = {
  id: string;
  role: Role;
  ownerId?: string | null;
  apiKeyId?: string;
};

export type BroadcastCreateInput = {
  sessionId: string;
  name?: string;
  recipients?: string[];
  recipientData?: Array<{ recipient: string; variables?: Record<string, string> }>;
  message: string;
  mediaId?: string;
  delayMinMs: number;
  delayMaxMs: number;
  requireOptIn: boolean;
};

const broadcastInclude = {
  recipients: {
    orderBy: { position: "asc" as const },
    take: 100,
    include: {
      messageJob: {
        select: {
          id: true,
          status: true,
          safeErrorCode: true,
          safeErrorMessage: true,
          sentAt: true,
          deliveredAt: true,
          readAt: true,
        },
      },
    },
  },
} satisfies Prisma.BroadcastLogInclude;

type BroadcastWithRecipients = Prisma.BroadcastLogGetPayload<{ include: typeof broadcastInclude }>;

export function serializeBroadcast(broadcast: BroadcastWithRecipients) {
  const completed = broadcast.enqueued + broadcast.failed + broadcast.skipped + broadcast.cancelled;
  return {
    id: broadcast.id,
    sessionId: broadcast.sessionId,
    name: broadcast.name,
    message: broadcast.message,
    mediaId: broadcast.mediaId,
    mediaType: broadcast.mediaType,
    status: broadcast.status,
    progress: {
      total: broadcast.total,
      enqueued: broadcast.enqueued,
      failed: broadcast.failed,
      skipped: broadcast.skipped,
      cancelled: broadcast.cancelled,
      pending: Math.max(0, broadcast.total - completed),
      percent: broadcast.total === 0 ? 100 : Math.min(100, Math.round((completed / broadcast.total) * 100)),
    },
    delayMinMs: broadcast.delayMinMs,
    delayMaxMs: broadcast.delayMaxMs,
    requireOptIn: broadcast.requireOptIn,
    error: broadcast.safeErrorCode
      ? { code: broadcast.safeErrorCode, message: broadcast.safeErrorMessage }
      : null,
    startedAt: broadcast.startedAt,
    pausedAt: broadcast.pausedAt,
    completedAt: broadcast.completedAt,
    cancelledAt: broadcast.cancelledAt,
    failedAt: broadcast.failedAt,
    createdAt: broadcast.createdAt,
    updatedAt: broadcast.updatedAt,
    recipients: broadcast.recipients.map((recipient) => ({
      id: recipient.id,
      position: recipient.position,
      recipient: recipient.jid,
      status: recipient.messageJob?.status ?? recipient.status,
      snapshotStatus: recipient.status,
      renderedMessage: recipient.renderedMessage,
      messageJob: recipient.messageJob,
      error: recipient.safeErrorCode
        ? { code: recipient.safeErrorCode, message: recipient.safeErrorMessage }
        : recipient.messageJob?.safeErrorCode
          ? { code: recipient.messageJob.safeErrorCode, message: recipient.messageJob.safeErrorMessage }
          : null,
      enqueuedAt: recipient.enqueuedAt,
      skippedAt: recipient.skippedAt,
      failedAt: recipient.failedAt,
    })),
    recipientPageLimited: broadcast.total > broadcast.recipients.length,
  };
}

async function resolveBroadcastSession(actor: BroadcastActor, sessionPublicId: string) {
  const allowed = await canAccessSession(actor.id, actor.role, sessionPublicId);
  if (!allowed) throw new MessageJobError("SESSION_FORBIDDEN", "Device was not found or is not accessible", 404, false);
  const session = await prisma.session.findUnique({
    where: { sessionId: sessionPublicId },
    select: { id: true, sessionId: true, userId: true },
  });
  if (!session) throw new MessageJobError("SESSION_NOT_FOUND", "Device was not found", 404, false);
  return session;
}

async function actorTenant(actor: BroadcastActor) {
  const tenantId = await resolveTenantId(actor.id);
  if (!tenantId) throw new MessageJobError("TENANT_NOT_FOUND", "Billing tenant was not found", 403, false);
  return tenantId;
}

function visibleTenantWhere(actor: BroadcastActor, tenantId: string) {
  return { tenantId };
}

async function findExistingBroadcast(tenantId: string, createKey: string) {
  return prisma.broadcastLog.findUnique({
    where: { tenantId_createKey: { tenantId, createKey } },
    include: broadcastInclude,
  });
}

export async function createBroadcast(actor: BroadcastActor, input: BroadcastCreateInput, createKey: string) {
  if (!createKey.trim() || createKey.length > 191) {
    throw new MessageJobError("INVALID_IDEMPOTENCY_KEY", "A valid Idempotency-Key header is required", 400, false);
  }
  const session = await resolveBroadcastSession(actor, input.sessionId);
  const tenantId = await actorTenant(actor);
  const template = validateBroadcastTemplate(input.message);
  const requiredVariables = template.variables;
  const recipientInputs = input.recipientData ?? input.recipients?.map((recipient) => ({ recipient })) ?? [];
  const snapshots = prepareRecipientDataSnapshots(recipientInputs).map((snapshot) => {
    if (requiredVariables.length === 0) return { ...snapshot, variables: undefined };
    const sourceVariables = snapshot.variables ?? {};
    const variables = Object.fromEntries(requiredVariables
      .filter((name) => Object.prototype.hasOwnProperty.call(sourceVariables, name))
      .map((name) => [name, sourceVariables[name]]));
    return { ...snapshot, variables };
  });
  const [batchEntitlement, delayEntitlement] = await Promise.all([
    requireEntitlement(actor.id, "BROADCAST_RECIPIENTS_PER_BATCH"),
    requireEntitlement(actor.id, "BROADCAST_MIN_DELAY_MS"),
  ]);
  const packageViolation = validateBroadcastPackageLimits(
    { recipientCount: snapshots.length, delayMinMs: input.delayMinMs },
    { recipientLimit: batchEntitlement.limit, minimumDelayMs: delayEntitlement.limit },
  );
  if (packageViolation) {
    throw new MessageJobError(packageViolation.code, packageViolation.message, 422, false);
  }
  const uniqueJids = snapshots.map((snapshot) => snapshot.jid);

  let media: { id: string; mediaType: string } | null = null;
  if (input.mediaId) {
    media = await prisma.privateMedia.findFirst({
      where: { id: input.mediaId, tenantId, status: "ACTIVE" },
      select: { id: true, mediaType: true },
    });
    if (!media || media.mediaType === "TEXT") {
      throw new MessageJobError("MEDIA_NOT_FOUND", "Compatible private media was not found", 404, false);
    }
  }

  const [suppressions, optedInContacts] = await Promise.all([
    prisma.suppressionEntry.findMany({
      where: { tenantId, jid: { in: uniqueJids }, removedAt: null },
      select: { jid: true },
    }),
    input.requireOptIn
      ? prisma.contact.findMany({
        where: { sessionId: session.id, jid: { in: uniqueJids }, consentStatus: "OPTED_IN" },
        select: { jid: true },
      })
      : Promise.resolve([]),
  ]);
  const suppressed = new Set(suppressions.map((entry) => entry.jid));
  const optedIn = new Set(optedInContacts.map((contact) => contact.jid));
  const finalSnapshots = snapshots.map((snapshot) => {
    if (snapshot.status === "SKIPPED") return snapshot;
    if (suppressed.has(snapshot.jid)) {
      return { ...snapshot, status: "SKIPPED" as const, safeErrorCode: "RECIPIENT_SUPPRESSED", safeErrorMessage: "Recipient is on the suppression list" };
    }
    if (input.requireOptIn && !optedIn.has(snapshot.jid)) {
      return { ...snapshot, status: "SKIPPED" as const, safeErrorCode: "OPT_IN_REQUIRED", safeErrorMessage: "Recipient has not opted in" };
    }
    return snapshot;
  });
  for (const snapshot of finalSnapshots) {
    if (snapshot.status !== "PENDING") continue;
    const variables = snapshot.variables ?? {};
    const missing = requiredVariables.filter((name) => !Object.prototype.hasOwnProperty.call(variables, name));
    if (missing.length > 0) {
      throw new MessageJobError(
        "MISSING_BROADCAST_VARIABLE",
        `Recipient ${snapshot.position + 1} is missing variable(s): ${missing.map((name) => `{{${name}}}`).join(", ")}`,
        422,
        false,
      );
    }
  }
  const skipped = finalSnapshots.filter((snapshot) => snapshot.status === "SKIPPED").length;
  const requestHash = input.recipientData
    ? hashCanonicalJson({
      sessionId: session.sessionId,
      name: input.name?.trim() || null,
      recipientData: finalSnapshots.map((snapshot) => ({ jid: snapshot.jid, variables: snapshot.variables ?? {} })),
      message: template.source,
      mediaId: media?.id ?? null,
      delayMinMs: input.delayMinMs,
      delayMaxMs: input.delayMaxMs,
      requireOptIn: input.requireOptIn,
    })
    : hashCanonicalJson({
      // Preserve the pre-personalization hash contract for existing API clients and retry keys.
      sessionId: session.sessionId,
      name: input.name?.trim() || null,
      recipients: finalSnapshots.map((snapshot) => snapshot.jid),
      message: template.source,
      mediaId: media?.id ?? null,
      delayMinMs: input.delayMinMs,
      delayMaxMs: input.delayMaxMs,
      requireOptIn: input.requireOptIn,
    });
  const quotaKey = `broadcast-messages:${createKey}`;
  // A replay must also settle a reservation whose commit failed after the
  // BroadcastLog was created, otherwise the reserved quota leaks forever.
  // commitReservedUsage is idempotent once charged, and charges directly if
  // the reservation was released by a concurrent attempt that failed.
  const settleExistingQuota = async (broadcast: BroadcastWithRecipients) => {
    const chargedCount = broadcast.total - broadcast.skipped;
    if (chargedCount > 0) {
      await commitReservedUsage({
        userId: actor.id,
        feature: "MESSAGES_MONTHLY",
        idempotencyKey: quotaKey,
        amount: BigInt(chargedCount),
      });
    }
  };

  const existing = await findExistingBroadcast(tenantId, createKey);
  if (existing) {
    if (existing.requestHash !== requestHash) throw new IdempotencyConflictError();
    await settleExistingQuota(existing);
    return { broadcast: serializeBroadcast(existing), idempotent: true };
  }

  // Reserve quota for every recipient that will actually be enqueued. Commit
  // only after the BroadcastLog row exists, and release on failure so a failed
  // create never permanently burns monthly message quota. Only the attempt
  // that created the reservation may release it: a concurrent create with
  // the same key shares the reservation (idempotent reserve), and releasing
  // it from the loser would let the winner send for free.
  const pendingCount = finalSnapshots.filter((snapshot) => snapshot.status === "PENDING").length;
  let quotaReserved = false;
  let quotaOwned = false;
  if (pendingCount > 0) {
    const reservation = await reserveUsage({
      userId: actor.id,
      feature: "MESSAGES_MONTHLY",
      amount: BigInt(pendingCount),
      idempotencyKey: quotaKey,
    });
    quotaReserved = true;
    quotaOwned = !reservation.idempotent;
  }

  // Tidak ada batas jumlah kali broadcast: yang memotong kuota hanya
  // pesan per penerima (MESSAGES_MONTHLY di atas). Batas penerima sekali
  // broadcast tetap ditegakkan lewat BROADCAST_RECIPIENTS_PER_BATCH.
  let recordCreated = false;
  try {
    const broadcast = await prisma.$transaction(async (tx) => {
      if (media) await lockPrivateMediaForUse(tx, tenantId, media.id);
      return tx.broadcastLog.create({ data: {
        tenantId,
        createdById: actor.id,
        sessionDbId: session.id,
        sessionId: session.sessionId,
        createKey,
        requestHash,
        name: input.name?.trim() || null,
        message: template.source,
        mediaId: media?.id,
        mediaType: media?.mediaType,
        total: finalSnapshots.length,
        skipped,
        status: skipped === finalSnapshots.length ? "COMPLETED" : "QUEUED",
        delayMinMs: input.delayMinMs,
        delayMaxMs: input.delayMaxMs,
        jitterSeed: crypto.randomBytes(24).toString("hex"),
        requireOptIn: input.requireOptIn,
        completedAt: skipped === finalSnapshots.length ? new Date() : null,
        recipients: {
          create: finalSnapshots.map((snapshot) => ({
            position: snapshot.position,
            jid: snapshot.jid,
            variables: snapshot.variables && Object.keys(snapshot.variables).length > 0 ? snapshot.variables : undefined,
            status: snapshot.status,
            safeErrorCode: snapshot.safeErrorCode,
            safeErrorMessage: snapshot.safeErrorMessage,
            skippedAt: snapshot.status === "SKIPPED" ? new Date() : null,
          })),
        },
      },
      include: broadcastInclude });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    recordCreated = true;
    if (quotaReserved) {
      await commitReservedUsage({
        userId: actor.id,
        feature: "MESSAGES_MONTHLY",
        idempotencyKey: quotaKey,
        amount: BigInt(pendingCount),
      });
    }
    return { broadcast: serializeBroadcast(broadcast), idempotent: false };
  } catch (error) {
    // Keep the reservation recoverable when only the post-create settlement
    // failed: a replay settles it via settleExistingQuota.
    if (recordCreated) throw error;
    const releaseOwnedQuota = async () => {
      if (quotaReserved && quotaOwned) {
        await releaseReservedUsage({
          userId: actor.id,
          feature: "MESSAGES_MONTHLY",
          idempotencyKey: quotaKey,
        }).catch(() => undefined);
      }
    };
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const raced = await findExistingBroadcast(tenantId, createKey);
      if (raced) {
        if (raced.requestHash !== requestHash) {
          // Our own fresh reservation must not leak on a key conflict; a
          // shared reservation belongs to the winner and stays untouched.
          await releaseOwnedQuota();
          throw new IdempotencyConflictError();
        }
        await settleExistingQuota(raced);
        return { broadcast: serializeBroadcast(raced), idempotent: true };
      }
    }
    await releaseOwnedQuota();
    throw error;
  }
}

export async function listBroadcasts(actor: BroadcastActor, input: { sessionId?: string; status?: BroadcastStatus; limit?: number }) {
  const tenantId = await actorTenant(actor);
  let sessionDbId: string | undefined;
  if (input.sessionId) sessionDbId = (await resolveBroadcastSession(actor, input.sessionId)).id;
  const limit = Number.isInteger(input.limit) ? Math.min(100, Math.max(1, input.limit!)) : 25;
  const broadcasts = await prisma.broadcastLog.findMany({
    where: { ...visibleTenantWhere(actor, tenantId), ...(sessionDbId ? { sessionDbId } : {}), ...(input.status ? { status: input.status } : {}) },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit,
    include: broadcastInclude,
  });
  return broadcasts.map(serializeBroadcast);
}

export async function getBroadcast(actor: BroadcastActor, broadcastId: string) {
  const tenantId = await actorTenant(actor);
  const broadcast = await prisma.broadcastLog.findFirst({
    where: { id: broadcastId, ...visibleTenantWhere(actor, tenantId) },
    include: broadcastInclude,
  });
  if (!broadcast) throw new MessageJobError("BROADCAST_NOT_FOUND", "Broadcast was not found", 404, false);
  return serializeBroadcast(broadcast);
}

async function changeBroadcastState(
  actor: BroadcastActor,
  broadcastId: string,
  from: BroadcastStatus[],
  data: Prisma.BroadcastLogUpdateManyMutationInput,
  errorMessage: string,
) {
  const tenantId = await actorTenant(actor);
  const result = await prisma.broadcastLog.updateMany({
    where: { id: broadcastId, ...visibleTenantWhere(actor, tenantId), status: { in: from } },
    data,
  });
  if (result.count === 0) {
    const exists = await prisma.broadcastLog.findFirst({ where: { id: broadcastId, ...visibleTenantWhere(actor, tenantId) }, select: { id: true } });
    if (!exists) throw new MessageJobError("BROADCAST_NOT_FOUND", "Broadcast was not found", 404, false);
    throw new MessageJobError("INVALID_BROADCAST_STATE", errorMessage, 409, false);
  }
  return getBroadcast(actor, broadcastId);
}

export function pauseBroadcast(actor: BroadcastActor, broadcastId: string) {
  return changeBroadcastState(actor, broadcastId, ["QUEUED", "RUNNING"], {
    status: "PAUSED",
    pausedAt: new Date(),
    lockedBy: null,
    leaseExpiresAt: null,
    heartbeatAt: null,
  }, "Only a queued or running broadcast can be paused");
}

export async function resumeBroadcast(actor: BroadcastActor, broadcastId: string) {
  return changeBroadcastState(actor, broadcastId, ["PAUSED", "FAILED"], {
    status: "QUEUED",
    pausedAt: null,
    failedAt: null,
    attempts: 0,
    nextDispatchAt: new Date(),
    safeErrorCode: null,
    safeErrorMessage: null,
    lockedBy: null,
    leaseExpiresAt: null,
    heartbeatAt: null,
  }, "Only a paused or failed broadcast can be resumed");
}

export async function cancelBroadcast(actor: BroadcastActor, broadcastId: string) {
  const tenantId = await actorTenant(actor);
  const now = new Date();
  const cancelled = await prisma.$transaction(async (tx) => {
    const changed = await tx.broadcastLog.updateMany({
      where: {
        id: broadcastId,
        ...visibleTenantWhere(actor, tenantId),
        status: { in: ["QUEUED", "RUNNING", "PAUSED", "FAILED"] },
      },
      data: {
        status: "CANCELLED",
        cancelledAt: now,
        lockedBy: null,
        leaseExpiresAt: null,
        heartbeatAt: null,
      },
    });
    if (changed.count === 0) return null;
    const recipientRows = await tx.broadcastRecipient.findMany({
      where: { broadcastLogId: broadcastId },
      select: { id: true, messageJobId: true },
    });
    const recipientIds = recipientRows.map((item) => item.id);
    const linkedJobIds = recipientRows.flatMap((item) => item.messageJobId ? [item.messageJobId] : []);
    // Include orphaned jobs from a crash between insert and recipient finalize.
    // Broadcast jobs always use recipient.id as their idempotency key.
    const queuedJobs = await tx.messageJob.findMany({
      where: {
        status: "QUEUED",
        OR: [
          { operation: "broadcast.execute", idempotencyKey: { in: recipientIds } },
          { id: { in: linkedJobIds } },
        ],
      },
      select: { id: true },
    });
    const queuedJobIds = queuedJobs.map((item) => item.id);
    if (queuedJobIds.length > 0) {
      await tx.messageJob.updateMany({
        where: { id: { in: queuedJobIds }, status: "QUEUED" },
        data: { status: "CANCELLED", cancelledAt: now, lockedBy: null, leaseExpiresAt: null, heartbeatAt: null },
      });
    }
    const recipients = await tx.broadcastRecipient.updateMany({
      where: {
        broadcastLogId: broadcastId,
        OR: [
          { status: { in: ["PENDING", "CLAIMED"] } },
          { messageJobId: { in: queuedJobIds } },
        ],
      },
      data: { status: "CANCELLED", skippedAt: now, safeErrorCode: "BROADCAST_CANCELLED", safeErrorMessage: "Broadcast was cancelled before enqueue" },
    });
    await tx.broadcastLog.update({ where: { id: broadcastId }, data: { cancelled: { increment: recipients.count } } });
    return true;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  if (!cancelled) {
    const exists = await prisma.broadcastLog.findFirst({ where: { id: broadcastId, ...visibleTenantWhere(actor, tenantId) }, select: { id: true } });
    if (!exists) throw new MessageJobError("BROADCAST_NOT_FOUND", "Broadcast was not found", 404, false);
    throw new MessageJobError("INVALID_BROADCAST_STATE", "Completed or cancelled broadcasts cannot be cancelled", 409, false);
  }
  return getBroadcast(actor, broadcastId);
}

// Only finished broadcasts may be removed. QUEUED/RUNNING/PAUSED/FAILED stay
// cancellable or resumable because a running dispatch must never be deleted
// out from under the worker; deletion is a cleanup action for history rows.
const DELETABLE_BROADCAST_STATUSES: BroadcastStatus[] = ["COMPLETED", "CANCELLED"];

/**
 * Permanently remove a terminal broadcast (COMPLETED or CANCELLED) together
 * with its recipient rows. Media references are released first because media
 * rows are protected (onDelete: Restrict) while a broadcast references them,
 * and a terminal broadcast is no longer an active workflow. This is a hard
 * delete requested explicitly by the tenant, not a state transition: the
 * broadcast history row cannot be recovered afterwards.
 */
export async function deleteBroadcast(actor: BroadcastActor, broadcastId: string) {
  const tenantId = await actorTenant(actor);
  const deleted = await prisma.$transaction(async (tx) => {
    await tx.broadcastLog.updateMany({
      where: {
        id: broadcastId,
        ...visibleTenantWhere(actor, tenantId),
        status: { in: DELETABLE_BROADCAST_STATUSES },
        mediaId: { not: null },
      },
      data: { mediaId: null },
    });
    return tx.broadcastLog.deleteMany({
      where: {
        id: broadcastId,
        ...visibleTenantWhere(actor, tenantId),
        status: { in: DELETABLE_BROADCAST_STATUSES },
      },
    });
  });
  if (deleted.count === 0) {
    const exists = await prisma.broadcastLog.findFirst({ where: { id: broadcastId, ...visibleTenantWhere(actor, tenantId) }, select: { status: true } });
    if (!exists) throw new MessageJobError("BROADCAST_NOT_FOUND", "Broadcast was not found", 404, false);
    throw new MessageJobError(
      "INVALID_BROADCAST_STATE",
      "Only completed or cancelled broadcasts can be deleted; cancel or resume a running broadcast instead",
      409,
      false,
    );
  }
  return { id: broadcastId, deleted: true as const };
}
