-- Katalog produk tenant (versi pertama).
-- Aditif saja: enum limit paket ditambah satu nilai, tiga tabel baru, dan
-- baris limit katalog untuk paket yang sudah ada. Tabel lama tidak diubah
-- selain penambahan nilai enum tersebut.

ALTER TABLE `Entitlement` MODIFY `feature` ENUM('API_ACCESS', 'API_KEYS', 'DEVICES', 'STAFF', 'MESSAGES_MONTHLY', 'API_REQUESTS_MONTHLY', 'SCHEDULED_MESSAGES', 'BROADCASTS_MONTHLY', 'BROADCAST_RECIPIENTS_PER_BATCH', 'BROADCAST_MIN_DELAY_MS', 'CAMPAIGNS_MONTHLY', 'AUTOREPLY_RULES', 'WEBHOOKS', 'API_REQUESTS_PER_MINUTE', 'MEDIA_STORAGE_BYTES', 'MEDIA_MAX_UPLOAD_BYTES', 'CATALOG_PRODUCTS') NOT NULL;
ALTER TABLE `TenantEntitlementOverride` MODIFY `feature` ENUM('API_ACCESS', 'API_KEYS', 'DEVICES', 'STAFF', 'MESSAGES_MONTHLY', 'API_REQUESTS_MONTHLY', 'SCHEDULED_MESSAGES', 'BROADCASTS_MONTHLY', 'BROADCAST_RECIPIENTS_PER_BATCH', 'BROADCAST_MIN_DELAY_MS', 'CAMPAIGNS_MONTHLY', 'AUTOREPLY_RULES', 'WEBHOOKS', 'API_REQUESTS_PER_MINUTE', 'MEDIA_STORAGE_BYTES', 'MEDIA_MAX_UPLOAD_BYTES', 'CATALOG_PRODUCTS') NOT NULL;
ALTER TABLE `UsageCounter` MODIFY `feature` ENUM('API_ACCESS', 'API_KEYS', 'DEVICES', 'STAFF', 'MESSAGES_MONTHLY', 'API_REQUESTS_MONTHLY', 'SCHEDULED_MESSAGES', 'BROADCASTS_MONTHLY', 'BROADCAST_RECIPIENTS_PER_BATCH', 'BROADCAST_MIN_DELAY_MS', 'CAMPAIGNS_MONTHLY', 'AUTOREPLY_RULES', 'WEBHOOKS', 'API_REQUESTS_PER_MINUTE', 'MEDIA_STORAGE_BYTES', 'MEDIA_MAX_UPLOAD_BYTES', 'CATALOG_PRODUCTS') NOT NULL;
ALTER TABLE `UsageLedger` MODIFY `feature` ENUM('API_ACCESS', 'API_KEYS', 'DEVICES', 'STAFF', 'MESSAGES_MONTHLY', 'API_REQUESTS_MONTHLY', 'SCHEDULED_MESSAGES', 'BROADCASTS_MONTHLY', 'BROADCAST_RECIPIENTS_PER_BATCH', 'BROADCAST_MIN_DELAY_MS', 'CAMPAIGNS_MONTHLY', 'AUTOREPLY_RULES', 'WEBHOOKS', 'API_REQUESTS_PER_MINUTE', 'MEDIA_STORAGE_BYTES', 'MEDIA_MAX_UPLOAD_BYTES', 'CATALOG_PRODUCTS') NOT NULL;

CREATE TABLE `CatalogSettings` (
  `id` VARCHAR(191) NOT NULL,
  `tenantId` VARCHAR(191) NOT NULL,
  `slug` VARCHAR(64) NOT NULL,
  `shopName` VARCHAR(120) NOT NULL,
  `whatsappNumber` VARCHAR(20) NULL,
  `flatShippingFee` INTEGER NOT NULL DEFAULT 0,
  `isActive` BOOLEAN NOT NULL DEFAULT true,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,

  UNIQUE INDEX `CatalogSettings_tenantId_key`(`tenantId`),
  UNIQUE INDEX `CatalogSettings_slug_key`(`slug`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `CatalogProduct` (
  `id` VARCHAR(191) NOT NULL,
  `tenantId` VARCHAR(191) NOT NULL,
  `name` VARCHAR(160) NOT NULL,
  `description` VARCHAR(500) NULL,
  `price` INTEGER NOT NULL,
  `stock` INTEGER NOT NULL DEFAULT 0,
  `imageUrl` VARCHAR(2048) NULL,
  `isHidden` BOOLEAN NOT NULL DEFAULT false,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,

  INDEX `CatalogProduct_tenantId_isHidden_createdAt_idx`(`tenantId`, `isHidden`, `createdAt`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `CatalogOrder` (
  `id` VARCHAR(191) NOT NULL,
  `tenantId` VARCHAR(191) NOT NULL,
  `productId` VARCHAR(191) NULL,
  `code` VARCHAR(24) NOT NULL,
  `productName` VARCHAR(160) NOT NULL,
  `unitPrice` INTEGER NOT NULL,
  `quantity` INTEGER NOT NULL,
  `shippingFee` INTEGER NOT NULL DEFAULT 0,
  `total` INTEGER NOT NULL,
  `customerName` VARCHAR(120) NOT NULL,
  `customerPhone` VARCHAR(20) NULL,
  `address` VARCHAR(500) NULL,
  `note` VARCHAR(500) NULL,
  `status` ENUM('PENDING_PAYMENT', 'CONFIRMED', 'CANCELLED', 'EXPIRED') NOT NULL DEFAULT 'PENDING_PAYMENT',
  `idempotencyKey` VARCHAR(80) NOT NULL,
  `expiresAt` DATETIME(3) NOT NULL,
  `confirmedAt` DATETIME(3) NULL,
  `cancelledAt` DATETIME(3) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,

  UNIQUE INDEX `CatalogOrder_code_key`(`code`),
  UNIQUE INDEX `CatalogOrder_tenantId_idempotencyKey_key`(`tenantId`, `idempotencyKey`),
  INDEX `CatalogOrder_tenantId_status_createdAt_idx`(`tenantId`, `status`, `createdAt`),
  INDEX `CatalogOrder_status_expiresAt_idx`(`status`, `expiresAt`),
  INDEX `CatalogOrder_productId_status_idx`(`productId`, `status`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `CatalogSettings` ADD CONSTRAINT `CatalogSettings_tenantId_fkey` FOREIGN KEY (`tenantId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `CatalogProduct` ADD CONSTRAINT `CatalogProduct_tenantId_fkey` FOREIGN KEY (`tenantId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `CatalogOrder` ADD CONSTRAINT `CatalogOrder_tenantId_fkey` FOREIGN KEY (`tenantId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `CatalogOrder` ADD CONSTRAINT `CatalogOrder_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `CatalogProduct`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- Batas produk katalog per paket: trial 20, Starter 100, Bisnis 500, Pro 2000.
-- Paket lain yang mungkin dibuat admin mendapat baris mati (0) supaya tidak
-- diam-diam memberi akses tanpa keputusan; admin bisa mengubahnya di SuperAdmin.
INSERT INTO `Entitlement` (`id`, `planId`, `feature`, `enabled`, `limitValue`, `createdAt`, `updatedAt`)
SELECT
  CONCAT('ent_catalog_', LOWER(`code`)),
  `id`,
  'CATALOG_PRODUCTS',
  CASE WHEN `code` IN ('TRIAL', 'STARTER', 'BISNIS', 'PRO') THEN true ELSE false END,
  CASE `code`
    WHEN 'TRIAL' THEN 20
    WHEN 'STARTER' THEN 100
    WHEN 'BISNIS' THEN 500
    WHEN 'PRO' THEN 2000
    ELSE 0
  END,
  CURRENT_TIMESTAMP(3),
  CURRENT_TIMESTAMP(3)
FROM `Plan`
ON DUPLICATE KEY UPDATE
  `enabled` = VALUES(`enabled`),
  `limitValue` = VALUES(`limitValue`),
  `updatedAt` = CURRENT_TIMESTAMP(3);
