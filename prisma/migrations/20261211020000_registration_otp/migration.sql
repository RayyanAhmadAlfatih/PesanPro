-- OTP pendaftaran untuk akun yang belum ada.
--
-- Alur daftar baru: pilih paket, email, kode OTP, kata sandi, langsung masuk
-- dengan trial aktif. Kode dikirim sebelum akun dibuat, jadi butuh tempat
-- penyimpanan sendiri; tabel OtpChallenge menempel ke userId dan tidak bisa
-- dipakai. Satu baris per email (upsert saat minta kode baru), dan kode yang
-- sudah terverifikasi tetap berlaku untuk langkah terakhir sampai kadaluarsa.

CREATE TABLE `RegistrationOtp` (
  `id` VARCHAR(191) NOT NULL,
  `email` VARCHAR(320) NOT NULL,
  `codeHash` VARCHAR(191) NOT NULL,
  `attempts` INTEGER NOT NULL DEFAULT 0,
  `lastSentAt` DATETIME(3) NOT NULL,
  `expiresAt` DATETIME(3) NOT NULL,
  `verifiedAt` DATETIME(3) NULL,
  `consumedAt` DATETIME(3) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,

  UNIQUE INDEX `RegistrationOtp_email_key`(`email`),
  -- Pembersihan harian menghapus baris kadaluarsa lewat kolom ini.
  INDEX `RegistrationOtp_expiresAt_idx`(`expiresAt`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
