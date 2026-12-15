-- Default audience Balasan Otomatis: PRIVATE, bukan ALL. Aturan baru tidak
-- boleh membalas grup tanpa dipilih sadar oleh pemilik. Aturan lama tidak diubah.
ALTER TABLE `AutoReply` ALTER COLUMN `triggerType` SET DEFAULT 'PRIVATE';
