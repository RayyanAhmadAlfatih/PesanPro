# Tidak ada notice sisa trial hangus saat bayar pertama

- Bahaya: rendah
- Langkah: akun trial buka Tagihan, isi formulir pembayaran
- Harapan: peringatan sebelum kirim bukti bahwa sisa masa trial tidak dibawa ke paket berbayar
- Kenyataan: tidak ada; satu-satunya kalimat "tidak hangus" justru untuk perpanjangan
- Bukti: grep "hangus" di billing/page.tsx hanya baris perpanjangan
