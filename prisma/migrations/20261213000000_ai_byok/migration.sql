-- Fitur Balasan AI (BYOK): konfigurasi AI per sesi + knowledge base per sesi.
--
-- API key pelanggan dienkripsi AES-256-GCM di AiConfig; tidak ada isi pesan
-- yang disimpan di tabel baru ini. Knowledge base dihitung lewat entitlement
-- AI_KNOWLEDGE: Starter 50, Bisnis 250, Pro 1.000 entri (permintaan pemilik
-- Des 2026). Paket Belum aktif tetap ditutup supaya dashboard menampilkan
-- status kunci yang lengkap.

-- 1. Entitlement feature baru ------------------------------------------------

ALTER TABLE `Entitlement`
  MODIFY `feature` ENUM(
    'API_ACCESS', 'API_KEYS', 'DEVICES', 'STAFF', 'MESSAGES_MONTHLY',
    'API_REQUESTS_MONTHLY', 'SCHEDULED_MESSAGES', 'BROADCASTS_MONTHLY',
    'BROADCAST_RECIPIENTS_PER_BATCH', 'BROADCAST_MIN_DELAY_MS',
    'CAMPAIGNS_MONTHLY', 'AUTOREPLY_RULES', 'WEBHOOKS',
    'API_REQUESTS_PER_MINUTE', 'MEDIA_STORAGE_BYTES', 'MEDIA_MAX_UPLOAD_BYTES',
    'AI_KNOWLEDGE'
  ) NOT NULL;

ALTER TABLE `TenantEntitlementOverride`
  MODIFY `feature` ENUM(
    'API_ACCESS', 'API_KEYS', 'DEVICES', 'STAFF', 'MESSAGES_MONTHLY',
    'API_REQUESTS_MONTHLY', 'SCHEDULED_MESSAGES', 'BROADCASTS_MONTHLY',
    'BROADCAST_RECIPIENTS_PER_BATCH', 'BROADCAST_MIN_DELAY_MS',
    'CAMPAIGNS_MONTHLY', 'AUTOREPLY_RULES', 'WEBHOOKS',
    'API_REQUESTS_PER_MINUTE', 'MEDIA_STORAGE_BYTES', 'MEDIA_MAX_UPLOAD_BYTES',
    'AI_KNOWLEDGE'
  ) NOT NULL;

ALTER TABLE `UsageCounter`
  MODIFY `feature` ENUM(
    'API_ACCESS', 'API_KEYS', 'DEVICES', 'STAFF', 'MESSAGES_MONTHLY',
    'API_REQUESTS_MONTHLY', 'SCHEDULED_MESSAGES', 'BROADCASTS_MONTHLY',
    'BROADCAST_RECIPIENTS_PER_BATCH', 'BROADCAST_MIN_DELAY_MS',
    'CAMPAIGNS_MONTHLY', 'AUTOREPLY_RULES', 'WEBHOOKS',
    'API_REQUESTS_PER_MINUTE', 'MEDIA_STORAGE_BYTES', 'MEDIA_MAX_UPLOAD_BYTES',
    'AI_KNOWLEDGE'
  ) NOT NULL;

ALTER TABLE `UsageLedger`
  MODIFY `feature` ENUM(
    'API_ACCESS', 'API_KEYS', 'DEVICES', 'STAFF', 'MESSAGES_MONTHLY',
    'API_REQUESTS_MONTHLY', 'SCHEDULED_MESSAGES', 'BROADCASTS_MONTHLY',
    'BROADCAST_RECIPIENTS_PER_BATCH', 'BROADCAST_MIN_DELAY_MS',
    'CAMPAIGNS_MONTHLY', 'AUTOREPLY_RULES', 'WEBHOOKS',
    'API_REQUESTS_PER_MINUTE', 'MEDIA_STORAGE_BYTES', 'MEDIA_MAX_UPLOAD_BYTES',
    'AI_KNOWLEDGE'
  ) NOT NULL;

-- 2. Tabel baru ---------------------------------------------------------------

CREATE TABLE `AiConfig` (
    `id` VARCHAR(191) NOT NULL,
    `sessionId` VARCHAR(191) NOT NULL,
    `enabled` BOOLEAN NOT NULL DEFAULT false,
    `provider` VARCHAR(191) NOT NULL DEFAULT 'openai',
    `baseUrl` VARCHAR(191) NULL,
    `model` VARCHAR(191) NOT NULL DEFAULT 'gpt-4o-mini',
    `apiKeyEnc` TEXT NULL,
    `apiKeyIv` VARCHAR(191) NULL,
    `apiKeyTag` VARCHAR(191) NULL,
    `apiKeyPreview` VARCHAR(191) NULL,
    `systemPrompt` TEXT NULL,
    `workingHours` JSON NULL,
    `fallbackText` TEXT NULL,
    `maxTokens` INTEGER NOT NULL DEFAULT 300,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `AiConfig_sessionId_key`(`sessionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `AiKnowledge` (
    `id` VARCHAR(191) NOT NULL,
    `sessionId` VARCHAR(191) NOT NULL,
    `category` VARCHAR(80) NULL,
    `question` TEXT NOT NULL,
    `aliases` JSON NULL,
    `answer` TEXT NOT NULL,
    `sourceUrl` VARCHAR(191) NULL,
    `priority` INTEGER NOT NULL DEFAULT 100,
    `isEnabled` BOOLEAN NOT NULL DEFAULT true,
    `useCount` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `AiKnowledge_sessionId_isEnabled_priority_idx`(`sessionId`, `isEnabled`, `priority`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `AiConfig` ADD CONSTRAINT `AiConfig_sessionId_fkey` FOREIGN KEY (`sessionId`) REFERENCES `Session`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `AiKnowledge` ADD CONSTRAINT `AiKnowledge_sessionId_fkey` FOREIGN KEY (`sessionId`) REFERENCES `Session`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- 3. Metadata AI pada log trigger --------------------------------------------
-- Hanya metadata (model, latensi, token, sumber); isi prompt/balasan tidak
-- pernah ditulis ke sini (rencana §7).

ALTER TABLE `AutoReplyTriggerLog` ADD COLUMN `aiMeta` JSON NULL;

-- 4. Kapasitas knowledge per paket --------------------------------------------
-- ON DUPLICATE KEY UPDATE menempel pada unique (planId, feature), jadi
-- aman dijalankan ulang.

INSERT INTO `Entitlement` (`id`, `planId`, `feature`, `enabled`, `limitValue`, `createdAt`, `updatedAt`)
VALUES
  ('ent_pending_ai_knowledge', 'plan_pending', 'AI_KNOWLEDGE', false, 0, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
  ('ent_starter_ai_knowledge', 'plan_starter', 'AI_KNOWLEDGE', true, 50, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
  ('ent_bisnis_ai_knowledge', 'plan_bisnis', 'AI_KNOWLEDGE', true, 250, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)),
  ('ent_pro_ai_knowledge', 'plan_pro', 'AI_KNOWLEDGE', true, 1000, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3))
ON DUPLICATE KEY UPDATE
  `enabled` = VALUES(`enabled`),
  `limitValue` = VALUES(`limitValue`),
  `updatedAt` = CURRENT_TIMESTAMP(3);
