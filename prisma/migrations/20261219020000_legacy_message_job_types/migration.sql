-- Mendukung pesan legacy contact, location, dan poll pada antrean durable.
-- Nilai lama dipertahankan di posisi yang sama agar data yang ada tetap valid.
ALTER TABLE `MessageJob`
  MODIFY COLUMN `type` ENUM('TEXT', 'IMAGE', 'VIDEO', 'AUDIO', 'DOCUMENT', 'CONTACT', 'LOCATION', 'POLL') NOT NULL;

-- PrivateMedia memakai enum yang sama di schema Prisma. Perluasan ini hanya
-- menjaga sinkronisasi skema; validasi aplikasi tetap menolak media legacy.
ALTER TABLE `PrivateMedia`
  MODIFY COLUMN `mediaType` ENUM('TEXT', 'IMAGE', 'VIDEO', 'AUDIO', 'DOCUMENT', 'CONTACT', 'LOCATION', 'POLL') NOT NULL;
