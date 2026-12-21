-- Varian produk dan satuan jual fleksibel katalog.
-- Aditif saja, baris lama aman: produk lama jadi satuan "pcs", jumlah
-- minimum 1, kelipatan 1, tanpa varian, berperilaku persis seperti semula.

ALTER TABLE `CatalogProduct` ADD COLUMN `unitLabel` VARCHAR(24) NOT NULL DEFAULT 'pcs';
ALTER TABLE `CatalogProduct` ADD COLUMN `minQuantity` INTEGER NOT NULL DEFAULT 1;
ALTER TABLE `CatalogProduct` ADD COLUMN `quantityStep` INTEGER NOT NULL DEFAULT 1;

ALTER TABLE `CatalogOrder` ADD COLUMN `variantId` VARCHAR(191) NULL;
ALTER TABLE `CatalogOrder` ADD COLUMN `variantName` VARCHAR(80) NULL;
ALTER TABLE `CatalogOrder` ADD COLUMN `unitLabel` VARCHAR(24) NOT NULL DEFAULT 'pcs';

CREATE TABLE `CatalogProductVariant` (
  `id` VARCHAR(191) NOT NULL,
  `productId` VARCHAR(191) NOT NULL,
  `tenantId` VARCHAR(191) NOT NULL,
  `name` VARCHAR(80) NOT NULL,
  `price` INTEGER NOT NULL,
  `stock` INTEGER NOT NULL DEFAULT 0,
  `isHidden` BOOLEAN NOT NULL DEFAULT false,
  `sortOrder` INTEGER NOT NULL DEFAULT 0,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,

  INDEX `CatalogProductVariant_productId_sortOrder_idx`(`productId`, `sortOrder`),
  INDEX `CatalogProductVariant_tenantId_idx`(`tenantId`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `CatalogProductVariant` ADD CONSTRAINT `CatalogProductVariant_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `CatalogProduct`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `CatalogProductVariant` ADD CONSTRAINT `CatalogProductVariant_tenantId_fkey` FOREIGN KEY (`tenantId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `CatalogOrder` ADD CONSTRAINT `CatalogOrder_variantId_fkey` FOREIGN KEY (`variantId`) REFERENCES `CatalogProductVariant`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
