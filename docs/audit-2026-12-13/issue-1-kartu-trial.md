# Kartu status trial belum ada di dashboard

- Bahaya: sedang
- Langkah: login akun trial, buka /dashboard
- Harapan: sisa hari, pesan terpakai dari 500, checklist 3 langkah (sambungkan device, buat rule Balasan Otomatis, kirim pesan pertama), peringatan sisa <=3 hari atau pemakaian >80%
- Kenyataan: hanya kartu "Status paket" sederhana (nama paket + catatan + tombol Tagihan)
- Bukti: src/app/dashboard/page.tsx bagian "Status paket" tidak memuat angka sisa hari/checklist; render live dashboard 13 Des 2026
- Tindak lanjut: tambah kartu trial + indikator pemakaian ringkas di navbar (sesuai keputusan pemilik 13 Des)
