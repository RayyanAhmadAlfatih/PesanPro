-- Audit 15 Des 2026: API_KEYS trial sebelumnya NULL (tanpa batas), lebih
-- longgar dari Starter (2). Keputusan pemilik: trial maksimal 2 kunci API,
-- sama dengan Starter. Paket berbayar tidak disentuh.
UPDATE `Entitlement`
SET `limitValue` = 2, `updatedAt` = CURRENT_TIMESTAMP(3)
WHERE `id` = 'ent_trial_api_keys'
  AND `planId` = 'plan_trial'
  AND `feature` = 'API_KEYS';
