-- Batas unggahan tidak lagi berbeda antar paket.
--
-- Keputusan pemilik Des 2026: batas per file sekarang ditentukan jenisnya
-- (gambar 100 MB, video 64 MB mengikuti batas WhatsApp, dokumen 500 MB) dan
-- berlaku sama untuk semua paket. Entitlement MEDIA_MAX_UPLOAD_BYTES tidak
-- lagi dibaca, jadi barisnya dihapus; nilai enum dipertahankan karena jejak
-- audit masih menyebutnya.
--
-- Akses unggah untuk akun yang belum aktif tetap ditutup lewat API_ACCESS.

DELETE FROM `Entitlement` WHERE `feature` = 'MEDIA_MAX_UPLOAD_BYTES';
