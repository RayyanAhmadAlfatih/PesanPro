import { MessageJobType } from "@prisma/client";
import { requireEntitlement } from "./billing";
import { getEnv } from "./env";
import { MessageJobError } from "./message-job-errors";

const BYTES_PER_MB = 1024 * 1024;

export type MediaKind = Exclude<MessageJobType, "TEXT">;

export type MediaUploadLimits = {
  imageBytes: number;
  videoBytes: number;
  audioBytes: number;
  documentBytes: number;
  /** Operator kill-switch from MAX_UPLOAD_SIZE_MB, applied to every kind. */
  platformLimitBytes: number;
};

export function formatMegabytes(bytes: number) {
  const mb = bytes / BYTES_PER_MB;
  if (mb >= 1024) {
    const gb = mb / 1024;
    return `${Number.isInteger(gb) ? gb : gb.toFixed(1)} GB`;
  }
  return `${Number.isInteger(mb) ? mb : mb.toFixed(1)} MB`;
}

/**
 * Batas per jenis file, sama untuk semua paket (keputusan pemilik Des 2026).
 * Video mengikuti batas milik WhatsApp sendiri, bukan batas server: WhatsApp
 * menolak video di atas 64 MB, jadi server menolaknya lebih dulu dengan
 * penjelasan yang menyebut WhatsApp.
 */
export function getMediaUploadCaps(): MediaUploadLimits {
  const platformLimitBytes = getEnv().MAX_UPLOAD_SIZE_MB * BYTES_PER_MB;
  const cap = (mb: number) => Math.min(mb * BYTES_PER_MB, platformLimitBytes);
  return {
    imageBytes: cap(100),
    videoBytes: cap(64),
    audioBytes: cap(100),
    documentBytes: cap(500),
    platformLimitBytes,
  };
}

export function capForMediaKind(limits: MediaUploadLimits, kind: MediaKind): number {
  switch (kind) {
    case "IMAGE": return limits.imageBytes;
    case "VIDEO": return limits.videoBytes;
    case "AUDIO": return limits.audioBytes;
    case "DOCUMENT": return limits.documentBytes;
  }
}

export function mediaTooLargeError(kind: MediaKind, capBytes: number) {
  if (kind === "VIDEO") {
    return new MessageJobError(
      "MEDIA_VIDEO_TOO_LARGE",
      `Video melebihi ${formatMegabytes(capBytes)}. WhatsApp hanya mengizinkan video sampai ${formatMegabytes(capBytes)}, jadi perkecil videonya dulu sebelum dikirim.`,
      413,
      false,
    );
  }
  const label = kind === "IMAGE" ? "Gambar" : kind === "AUDIO" ? "Audio" : "Dokumen";
  return new MessageJobError(
    "MEDIA_TOO_LARGE",
    `${label} melebihi batas ${formatMegabytes(capBytes)} per file.`,
    413,
    false,
  );
}

/**
 * Jenis sementara dari MIME yang diumumkan, sebelum isi file diperiksa. Dipakai
 * untuk memilih batas ukuran saat file masih mengalir; pemeriksaan tanda tangan
 * tetap dilakukan nanti dan bisa menolak file yang tipenya bohong.
 */
export function tentativeMediaKind(declaredMimeType: string): MediaKind {
  const normalized = declaredMimeType.toLowerCase().split(";")[0]?.trim() ?? "";
  if (normalized.startsWith("image/")) return "IMAGE";
  if (normalized.startsWith("video/")) return "VIDEO";
  if (normalized.startsWith("audio/")) return "AUDIO";
  return "DOCUMENT";
}

/**
 * Izin mengunggah dan batas ukurannya. Ukuran tidak lagi berbeda antar paket,
 * tapi aksesnya tetap ditutup untuk akun yang belum aktif atau sudah lewat
 * masa berlaku lewat entitlement API_ACCESS.
 */
export async function getMediaUploadLimits(userId: string): Promise<MediaUploadLimits> {
  await requireEntitlement(userId, "API_ACCESS");
  return getMediaUploadCaps();
}
