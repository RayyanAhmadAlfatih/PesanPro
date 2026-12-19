-- Penyesuaian batasan paket, keputusan pemilik 19 Des 2026.
--
-- Trial balasan otomatis naik jadi 30 aturan. Starter sebelumnya hanya 10,
-- jadi orang yang memakai 30 aturan selama trial malah turun sesudah bayar.
-- Batasan berbayar dinaikkan supaya paket berbayar tidak pernah terasa lebih
-- sempit dari trial: aturan balasan otomatis, pesan terjadwal, webhook, dan
-- kunci API. Harga, perangkat, pesan/bulan, penerima broadcast, jeda, katalog,
-- RPM, API/bulan, dan upload tidak berubah.
--
-- Kunci API trial ditegaskan lagi 2: menyimpan pengaturan trial dari UI bisa
-- menimpa limit ini jadi NULL (tanpa batas), migrasi ini mengembalikan angka
-- yang diputuskan. Pro tetap tanpa batas untuk aturan balasan otomatis dan
-- pesan terjadwal (limitValue NULL), ditegaskan supaya tidak ada sisa angka
-- lama dari edit manual.

-- Trial ---------------------------------------------------------------------

UPDATE `Entitlement`
SET `enabled` = true, `limitValue` = 30, `updatedAt` = CURRENT_TIMESTAMP(3)
WHERE `planId` = 'plan_trial' AND `feature` = 'AUTOREPLY_RULES';

UPDATE `Entitlement`
SET `enabled` = true, `limitValue` = 2, `updatedAt` = CURRENT_TIMESTAMP(3)
WHERE `planId` = 'plan_trial' AND `feature` = 'API_KEYS';

-- Starter -------------------------------------------------------------------

UPDATE `Entitlement`
SET `enabled` = true, `limitValue` = 100, `updatedAt` = CURRENT_TIMESTAMP(3)
WHERE `planId` = 'plan_starter' AND `feature` = 'AUTOREPLY_RULES';

UPDATE `Entitlement`
SET `enabled` = true, `limitValue` = 100, `updatedAt` = CURRENT_TIMESTAMP(3)
WHERE `planId` = 'plan_starter' AND `feature` = 'SCHEDULED_MESSAGES';

UPDATE `Entitlement`
SET `enabled` = true, `limitValue` = 5, `updatedAt` = CURRENT_TIMESTAMP(3)
WHERE `planId` = 'plan_starter' AND `feature` = 'WEBHOOKS';

UPDATE `Entitlement`
SET `enabled` = true, `limitValue` = 5, `updatedAt` = CURRENT_TIMESTAMP(3)
WHERE `planId` = 'plan_starter' AND `feature` = 'API_KEYS';

-- Bisnis --------------------------------------------------------------------

UPDATE `Entitlement`
SET `enabled` = true, `limitValue` = 300, `updatedAt` = CURRENT_TIMESTAMP(3)
WHERE `planId` = 'plan_bisnis' AND `feature` = 'AUTOREPLY_RULES';

UPDATE `Entitlement`
SET `enabled` = true, `limitValue` = 500, `updatedAt` = CURRENT_TIMESTAMP(3)
WHERE `planId` = 'plan_bisnis' AND `feature` = 'SCHEDULED_MESSAGES';

UPDATE `Entitlement`
SET `enabled` = true, `limitValue` = 15, `updatedAt` = CURRENT_TIMESTAMP(3)
WHERE `planId` = 'plan_bisnis' AND `feature` = 'WEBHOOKS';

UPDATE `Entitlement`
SET `enabled` = true, `limitValue` = 10, `updatedAt` = CURRENT_TIMESTAMP(3)
WHERE `planId` = 'plan_bisnis' AND `feature` = 'API_KEYS';

-- Pro -----------------------------------------------------------------------

UPDATE `Entitlement`
SET `enabled` = true, `limitValue` = NULL, `updatedAt` = CURRENT_TIMESTAMP(3)
WHERE `planId` = 'plan_pro' AND `feature` = 'AUTOREPLY_RULES';

UPDATE `Entitlement`
SET `enabled` = true, `limitValue` = NULL, `updatedAt` = CURRENT_TIMESTAMP(3)
WHERE `planId` = 'plan_pro' AND `feature` = 'SCHEDULED_MESSAGES';

UPDATE `Entitlement`
SET `enabled` = true, `limitValue` = 50, `updatedAt` = CURRENT_TIMESTAMP(3)
WHERE `planId` = 'plan_pro' AND `feature` = 'WEBHOOKS';

UPDATE `Entitlement`
SET `enabled` = true, `limitValue` = 25, `updatedAt` = CURRENT_TIMESTAMP(3)
WHERE `planId` = 'plan_pro' AND `feature` = 'API_KEYS';

-- Deskripsi paket -----------------------------------------------------------
-- Angka broadcast/bulan lama dibuang: batas jumlah broadcast sudah dihapus,
-- yang dibatasi penerima per broadcast dan kuota pesan.

UPDATE `Plan`
SET `description` = '1 perangkat, 3.000 pesan/bulan, 100 aturan auto-reply, 5 webhook.',
    `updatedAt` = CURRENT_TIMESTAMP(3)
WHERE `id` = 'plan_starter';

UPDATE `Plan`
SET `description` = '3 perangkat, 12.000 pesan/bulan, 300 aturan auto-reply, 15 webhook.',
    `updatedAt` = CURRENT_TIMESTAMP(3)
WHERE `id` = 'plan_bisnis';

UPDATE `Plan`
SET `description` = '5 perangkat, 40.000 pesan/bulan, auto-reply tanpa batas, 50 webhook.',
    `updatedAt` = CURRENT_TIMESTAMP(3)
WHERE `id` = 'plan_pro';
