-- Batasi retry broadcast worker: satu kegagalan yang bisa dicoba ulang
-- menaikkan attempts pada baris yang sama. Setelah batas tercapai broadcast
-- ditandai FAILED dan tidak dijadwalkan ulang tanpa intervensi operator.
ALTER TABLE `BroadcastLog`
  ADD COLUMN `attempts` INT NOT NULL DEFAULT 0;
