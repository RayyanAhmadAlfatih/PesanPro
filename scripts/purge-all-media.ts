/**
 * One-time cleanup: remove every stored media file and every payment proof.
 *
 * PesanPro no longer keeps a media library, so the files that fed it have no
 * reader left. This script deletes the objects first, then the rows, so a
 * half-finished run leaves rows that still point at missing objects instead of
 * orphaned files nobody can find again.
 *
 * Run without arguments to see what would be deleted. Add --yes to delete.
 *
 *   npm run media:purge
 *   npm run media:purge -- --yes
 */
import nextEnv from "@next/env";
const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());

import { prisma } from "../src/lib/prisma";
import { deletePrivateMediaObject } from "../src/lib/private-media-storage";
import { deleteStoredPaymentProof } from "../src/lib/payment-proof";
import { logger } from "../src/lib/logger";

const apply = process.argv.includes("--yes");
const CONCURRENCY = 8;

async function inBatches<T>(items: T[], size: number, run: (item: T) => Promise<void>) {
  for (let index = 0; index < items.length; index += size) {
    await Promise.all(items.slice(index, index + size).map(run));
  }
}

function megabytes(bytes: bigint | number) {
  return (Number(bytes) / (1024 * 1024)).toFixed(1);
}

async function purgeMedia() {
  const rows = await prisma.privateMedia.findMany({
    select: { id: true, storagePath: true, sizeBytes: true },
  });
  const totalBytes = rows.reduce((sum, row) => sum + row.sizeBytes, BigInt(0));
  console.log(`Media tersimpan : ${rows.length} file, ${megabytes(totalBytes)} MB`);

  if (!apply || rows.length === 0) return { files: rows.length, failed: 0 };

  let failed = 0;
  await inBatches(rows, CONCURRENCY, async (row) => {
    try {
      await deletePrivateMediaObject({ cacheKey: row.id, storagePath: row.storagePath });
    } catch (error) {
      failed += 1;
      logger.error("Media", `Gagal menghapus objek media ${row.id}`, error);
    }
  });

  const deleted = await prisma.privateMedia.deleteMany({ where: { id: { in: rows.map((row) => row.id) } } });
  console.log(`Media dihapus  : ${deleted.count} baris, ${failed} objek gagal dihapus`);
  return { files: rows.length, failed };
}

async function purgePaymentProofs() {
  const rows = await prisma.paymentVerification.findMany({
    where: { proofStoragePath: { not: null } },
    select: { id: true, proofStoragePath: true, proofSizeBytes: true },
  });
  const totalBytes = rows.reduce((sum, row) => sum + (row.proofSizeBytes ?? BigInt(0)), BigInt(0));
  console.log(`Bukti bayar     : ${rows.length} file, ${megabytes(totalBytes)} MB`);

  if (!apply || rows.length === 0) return { files: rows.length, failed: 0 };

  let failed = 0;
  await inBatches(rows, CONCURRENCY, async (row) => {
    try {
      await deleteStoredPaymentProof(row.proofStoragePath!, row.id);
    } catch (error) {
      failed += 1;
      logger.error("Media", `Gagal menghapus bukti bayar ${row.id}`, error);
    }
  });

  // The verification row stays: it is the record of a payment that happened.
  // Only the file and the columns pointing at it are cleared.
  const cleared = await prisma.paymentVerification.updateMany({
    where: { id: { in: rows.map((row) => row.id) } },
    data: {
      proofUrl: null,
      proofStoragePath: null,
      proofMimeType: null,
      proofSizeBytes: null,
      proofChecksumSha256: null,
    },
  });
  console.log(`Bukti dibersihkan: ${cleared.count} baris, ${failed} file gagal dihapus`);
  return { files: rows.length, failed };
}

async function main() {
  console.log(apply ? "Mode hapus (--yes)." : "Mode hitung saja. Tambah --yes untuk benar-benar menghapus.");
  const media = await purgeMedia();
  const proofs = await purgePaymentProofs();
  const failed = media.failed + proofs.failed;
  console.log(failed === 0 ? "Selesai tanpa kegagalan." : `Selesai dengan ${failed} file gagal dihapus. Jalankan ulang setelah masalah storage beres.`);
  if (!apply) console.log("Tidak ada yang dihapus. Jalankan ulang dengan --yes.");
}

main()
  .catch((error) => {
    console.error("Pembersihan gagal:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
