# Kode OTP tampil di subjek email

- Bahaya: rendah
- Langkah: minta OTP daftar/login, lihat pratinjau kotak masuk
- Harapan: kode hanya di isi email
- Kenyataan: subjek "Kode pendaftaran PesanPro: 123456" dan "Kode login PesanPro: 123456"
- Bukti: src/lib/otp-email.ts baris subject build (dua builder)
