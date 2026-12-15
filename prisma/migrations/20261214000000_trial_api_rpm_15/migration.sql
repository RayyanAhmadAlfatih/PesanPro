-- Temuan audit 13 Des 2026 (#78): batas RPM API paket trial sebelumnya 30,
-- sama dengan Starter, sehingga trial tidak terasa lebih ketat. Keputusan
-- pemilik: 15 permintaan per menit. Hanya entri trial yang diubah; RPM paket
-- berbayar (Starter 30, Bisnis 60, Pro 150) tidak disentuh.
UPDATE `Entitlement`
SET `limitValue` = 15, `updatedAt` = CURRENT_TIMESTAMP(3)
WHERE `id` = 'ent_trial_api_rpm'
  AND `planId` = 'plan_trial'
  AND `feature` = 'API_REQUESTS_PER_MINUTE';
