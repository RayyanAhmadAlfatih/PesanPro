import { Prisma } from "@prisma/client";
import { logger } from "./logger";
import { MessageJobError } from "./message-job-errors";
import { prisma } from "./prisma";
import { deletePrivateMediaObject } from "./private-media-storage";

export const PRIVATE_MEDIA_ACTIVE_REFERENCE_STATUSES = {
  messageJobs: ["QUEUED", "PROCESSING", "FAILED"],
  scheduledMessages: ["ACTIVE", "FAILED"],
  broadcasts: ["DRAFT", "QUEUED", "RUNNING", "PAUSED", "FAILED"],
  campaigns: ["DRAFT", "SCHEDULED", "QUEUED", "RUNNING", "PAUSED", "FAILED"],
} as const;

export type PrivateMediaTransaction = Prisma.TransactionClient;

// "Bertahan sampai jadwal kirim, lalu 24 jam" (keputusan pemilik Des 2026).
export const SCHEDULED_MEDIA_GRACE_MS = 24 * 60 * 60 * 1000;

export function scheduledMediaCutoff(now: Date) {
  return new Date(now.getTime() - SCHEDULED_MEDIA_GRACE_MS);
}

export async function activePrivateMediaReferenceCounts(
  tx: PrivateMediaTransaction,
  mediaId: string,
  now = new Date(),
) {
  // Aturan auto-reply yang dimatikan tetap melindungi medianya: admin bisa
  // menonaktifkan aturan untuk sementara tanpa berencana mengganti filenya.
  // Pesan terjadwal melindungi medianya sampai jadwal kirim lewat 24 jam.
  const cutoff = scheduledMediaCutoff(now);
  const [messageJobs, scheduledMessages, broadcasts, campaignVersions, autoReplies] = await Promise.all([
    tx.messageJob.count({ where: { mediaId, status: { in: [...PRIVATE_MEDIA_ACTIVE_REFERENCE_STATUSES.messageJobs] } } }),
    tx.scheduledMessage.count({
      where: {
        mediaId,
        status: { in: [...PRIVATE_MEDIA_ACTIVE_REFERENCE_STATUSES.scheduledMessages] },
        nextRunAt: { gte: cutoff },
      },
    }),
    tx.broadcastLog.count({ where: { mediaId, status: { in: [...PRIVATE_MEDIA_ACTIVE_REFERENCE_STATUSES.broadcasts] } } }),
    tx.campaignVersion.count({ where: { mediaId, campaign: { status: { in: [...PRIVATE_MEDIA_ACTIVE_REFERENCE_STATUSES.campaigns] } } } }),
    tx.autoReply.count({ where: { mediaId, deletedAt: null } }),
  ]);
  return { messageJobs, scheduledMessages, broadcasts, campaignVersions, autoReplies };
}

export function hasActivePrivateMediaReferences(counts: Awaited<ReturnType<typeof activePrivateMediaReferenceCounts>>) {
  return Object.values(counts).some((count) => count > 0);
}

export async function lockPrivateMediaForUse(tx: PrivateMediaTransaction, tenantId: string, mediaId: string) {
  const locked = await tx.privateMedia.updateMany({
    where: { id: mediaId, tenantId, status: "ACTIVE" },
    data: { updatedAt: new Date() },
  });
  if (locked.count !== 1) throw new MessageJobError("MEDIA_NOT_FOUND", "Private media was not found", 404, false);
}

async function purgeExpiredPrivateMediaBatch(now: Date, batchSize: number) {
  const cutoff = scheduledMediaCutoff(now);
  const expired = await prisma.privateMedia.findMany({
    where: {
      // QUARANTINED rows failed integrity validation and no code path can read
      // them again (every load filters status = ACTIVE). Without including them
      // here their storage quota would be held until the end of time.
      status: { in: ["ACTIVE", "QUARANTINED"] },
      expiresAt: { lte: now },
      messageJobs: { none: { status: { in: [...PRIVATE_MEDIA_ACTIVE_REFERENCE_STATUSES.messageJobs] } } },
      scheduledMessages: {
        none: {
          status: { in: [...PRIVATE_MEDIA_ACTIVE_REFERENCE_STATUSES.scheduledMessages] },
          nextRunAt: { gte: cutoff },
        },
      },
      broadcasts: { none: { status: { in: [...PRIVATE_MEDIA_ACTIVE_REFERENCE_STATUSES.broadcasts] } } },
      campaignVersions: { none: { campaign: { status: { in: [...PRIVATE_MEDIA_ACTIVE_REFERENCE_STATUSES.campaigns] } } } },
      autoReplies: { none: { deletedAt: null } },
    },
    orderBy: { expiresAt: "asc" },
    take: Math.min(500, Math.max(1, batchSize)),
  });
  let deleted = 0;
  for (const candidate of expired) {
    const claimed = await prisma.$transaction(async (tx) => {
      const current = await tx.privateMedia.findFirst({
        where: { id: candidate.id, status: { in: ["ACTIVE", "QUARANTINED"] }, expiresAt: { lte: now } },
      });
      if (!current || hasActivePrivateMediaReferences(await activePrivateMediaReferenceCounts(tx, current.id, now))) return null;
      const changed = await tx.privateMedia.updateMany({
        where: { id: current.id, status: { in: ["ACTIVE", "QUARANTINED"] }, expiresAt: { lte: now } },
        data: { status: "DELETED", deletedAt: now },
      });
      return changed.count === 1 ? current : null;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    if (!claimed) continue;
    // A storage failure must not abort the whole retention batch. The row is
    // already DELETED, so record the orphan for operators instead of throwing
    // out of the loop.
    try {
      await deletePrivateMediaObject({ cacheKey: claimed.id, storagePath: claimed.storagePath });
    } catch (error) {
      // Kembalikan status supaya purge berikutnya mencoba lagi; jangan
      // tinggalkan file privat sebagai orphan permanen.
      await prisma.privateMedia.updateMany({
        where: { id: claimed.id, status: "DELETED" },
        data: { status: claimed.status, deletedAt: null },
      }).catch(() => undefined);
      logger.error("Media", `Failed to delete expired private media ${claimed.id}; will retry next purge`, error);
      continue;
    }
    deleted += 1;
  }
  return { deleted, found: expired.length };
}

// Janji zero-media: file terhapus maks 24 jam sesudah kedaluwarsa. Satu batch
// 100/hari tidak mengejar backlog, jadi purge mengulang batch sampai habis
// dengan cap 5.000 file per jalan; sisanya dikejar jalan berikutnya (tiap jam).
export const PRIVATE_MEDIA_PURGE_MAX_PER_RUN = 5_000;

export async function purgeExpiredPrivateMedia(now = new Date(), batchSize = 100) {
  const size = Math.min(500, Math.max(1, batchSize));
  let deleted = 0;
  while (deleted < PRIVATE_MEDIA_PURGE_MAX_PER_RUN) {
    const batch = await purgeExpiredPrivateMediaBatch(now, Math.min(size, PRIVATE_MEDIA_PURGE_MAX_PER_RUN - deleted));
    deleted += batch.deleted;
    // Batch tidak penuh = sudah habis. Batch penuh tapi nol terhapus =
    // sisanya terproteksi referensi aktif; berhenti agar tidak berputar.
    if (batch.found < size || batch.deleted === 0) break;
  }
  return { deleted };
}
