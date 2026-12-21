-- Custom tampilan katalog oleh pemilik toko: deskripsi, logo, banner, dan
-- warna aksen preset. Aditif saja, baris lama aman: kolom baru boleh kosong
-- dan warna aksen jatuh ke preset bawaan "hijau".

ALTER TABLE `CatalogSettings` ADD COLUMN `description` VARCHAR(280) NULL;
ALTER TABLE `CatalogSettings` ADD COLUMN `logoUrl` VARCHAR(2048) NULL;
ALTER TABLE `CatalogSettings` ADD COLUMN `bannerUrl` VARCHAR(2048) NULL;
ALTER TABLE `CatalogSettings` ADD COLUMN `accentColor` VARCHAR(32) NOT NULL DEFAULT 'hijau';
