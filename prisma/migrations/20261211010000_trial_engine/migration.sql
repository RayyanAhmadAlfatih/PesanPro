-- Trial kembali dihidupkan, kali ini dengan batas yang jelas.
--
-- Akun baru memakai paket TRIAL selama 14 hari, lalu terkunci sampai membayar.
-- Paket trial-nya sendiri sudah ada di database sejak migrasi 20260829, tapi
-- dinonaktifkan pada 20261031. Barisnya dihidupkan lagi di sini dan seluruh
-- limitnya ditimpa, karena limit lama (20 penerima, 15 permintaan/menit) sudah
-- tidak sesuai keputusan pemilik.
--
-- Aturan "satu nomor WhatsApp satu trial" disimpan di tabel TrialClaim. Tabel
-- itu sengaja tidak ikut terhapus saat akun dihapus (ON DELETE SET NULL),
-- supaya nomor yang sudah pernah trial tidak bisa dipakai lagi lewat akun baru.

ALTER TABLE `Plan` ADD COLUMN `trialDays` INTEGER NOT NULL DEFAULT 0;

ALTER TABLE `Subscription` ADD COLUMN `trialDeniedAt` DATETIME(3) NULL;

CREATE TABLE `TrialClaim` (
  `id` VARCHAR(191) NOT NULL,
  `phoneNumber` VARCHAR(32) NOT NULL,
  `userId` VARCHAR(191) NULL,
  `claimedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  UNIQUE INDEX `TrialClaim_phoneNumber_key`(`phoneNumber`),
  INDEX `TrialClaim_userId_idx`(`userId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `TrialClaim` ADD CONSTRAINT `TrialClaim_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- Paket trial dihidupkan kembali. Harganya tetap kosong supaya tidak pernah
-- muncul di halaman harga atau bisa dipilih saat mendaftar.
UPDATE `Plan`
SET `isActive` = true,
    `isDefault` = false,
    `name` = 'Trial',
    `description` = 'Coba fitur inti PesanPro selama 14 hari. Setelah itu akun terkunci sampai paket berbayar aktif.',
    `trialDays` = 14,
    `priceMonthly` = NULL,
    `priceYearly` = NULL,
    `updatedAt` = CURRENT_TIMESTAMP(3)
WHERE `id` = 'plan_trial';

-- Replace, not merge: limit lama yang tidak ada di daftar ini tidak boleh
-- tertinggal dan diam-diam memberi lebih banyak dari yang diputuskan.
DELETE FROM `Entitlement` WHERE `planId` = 'plan_trial';

INSERT INTO `Entitlement` (`id`, `planId`, `feature`, `enabled`, `limitValue`, `createdAt`, `updatedAt`)
VALUES
  ('ent_trial_api_access', 'plan_trial', 'API_ACCESS', true, NULL, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
  ('ent_trial_api_keys', 'plan_trial', 'API_KEYS', true, NULL, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
  ('ent_trial_devices', 'plan_trial', 'DEVICES', true, 1, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
  ('ent_trial_staff', 'plan_trial', 'STAFF', false, 0, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
  ('ent_trial_messages', 'plan_trial', 'MESSAGES_MONTHLY', true, 500, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
  ('ent_trial_api_requests', 'plan_trial', 'API_REQUESTS_MONTHLY', true, 5000, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
  ('ent_trial_schedules', 'plan_trial', 'SCHEDULED_MESSAGES', true, 20, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
  ('ent_trial_broadcasts', 'plan_trial', 'BROADCASTS_MONTHLY', true, 4, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
  ('ent_trial_broadcast_batch', 'plan_trial', 'BROADCAST_RECIPIENTS_PER_BATCH', true, 50, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
  ('ent_trial_broadcast_delay', 'plan_trial', 'BROADCAST_MIN_DELAY_MS', true, 5000, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
  ('ent_trial_campaigns', 'plan_trial', 'CAMPAIGNS_MONTHLY', false, 0, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
  ('ent_trial_autoreply', 'plan_trial', 'AUTOREPLY_RULES', true, 10, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
  ('ent_trial_webhooks', 'plan_trial', 'WEBHOOKS', true, 2, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
  ('ent_trial_api_rpm', 'plan_trial', 'API_REQUESTS_PER_MINUTE', true, 30, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
  ('ent_trial_media_upload', 'plan_trial', 'MEDIA_MAX_UPLOAD_BYTES', true, 52428800, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3));
