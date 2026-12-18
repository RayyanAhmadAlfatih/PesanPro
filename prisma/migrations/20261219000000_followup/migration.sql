-- Follow-up otomatis v1. Aditif saja: dua tabel baru, tabel lama tidak diubah.
CREATE TABLE `FollowUpSettings` (
  `id` VARCHAR(191) NOT NULL,
  `tenantId` VARCHAR(191) NOT NULL,
  `silentEnabled` BOOLEAN NOT NULL DEFAULT false,
  `silentDelayHours` INTEGER NOT NULL DEFAULT 24,
  `silentMessage` TEXT NULL,
  `silentSecondEnabled` BOOLEAN NOT NULL DEFAULT false,
  `silentSecondDelayDays` INTEGER NOT NULL DEFAULT 3,
  `silentSecondMessage` TEXT NULL,
  `orderEnabled` BOOLEAN NOT NULL DEFAULT false,
  `orderReminderMinutesBefore` INTEGER NOT NULL DEFAULT 60,
  `orderMessage` TEXT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `FollowUpSettings_tenantId_key`(`tenantId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `FollowUpJob` (
  `id` VARCHAR(191) NOT NULL,
  `tenantId` VARCHAR(191) NOT NULL,
  `sessionId` VARCHAR(191) NULL,
  `catalogOrderId` VARCHAR(191) NULL,
  `trigger` ENUM('SILENT_CUSTOMER', 'CATALOG_ORDER') NOT NULL,
  `step` INTEGER NOT NULL DEFAULT 1,
  `recipientJid` VARCHAR(80) NOT NULL,
  `dedupeKey` VARCHAR(191) NOT NULL,
  `status` ENUM('PENDING', 'PROCESSING', 'SENT', 'CANCELLED', 'SKIPPED', 'FAILED') NOT NULL DEFAULT 'PENDING',
  `anchorAt` DATETIME(3) NOT NULL,
  `dueAt` DATETIME(3) NOT NULL,
  `messageJobId` VARCHAR(191) NULL,
  `reasonCode` VARCHAR(64) NULL,
  `attempts` INTEGER NOT NULL DEFAULT 0,
  `lockedBy` VARCHAR(191) NULL,
  `leaseExpiresAt` DATETIME(3) NULL,
  `sentAt` DATETIME(3) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `FollowUpJob_dedupeKey_key`(`dedupeKey`),
  INDEX `FollowUpJob_status_dueAt_idx`(`status`, `dueAt`),
  INDEX `FollowUpJob_tenantId_createdAt_idx`(`tenantId`, `createdAt`),
  INDEX `FollowUpJob_catalogOrderId_idx`(`catalogOrderId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `FollowUpSettings` ADD CONSTRAINT `FollowUpSettings_tenantId_fkey` FOREIGN KEY (`tenantId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `FollowUpJob` ADD CONSTRAINT `FollowUpJob_tenantId_fkey` FOREIGN KEY (`tenantId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `FollowUpJob` ADD CONSTRAINT `FollowUpJob_sessionId_fkey` FOREIGN KEY (`sessionId`) REFERENCES `Session`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `FollowUpJob` ADD CONSTRAINT `FollowUpJob_catalogOrderId_fkey` FOREIGN KEY (`catalogOrderId`) REFERENCES `CatalogOrder`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
