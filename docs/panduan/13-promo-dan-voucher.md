# 13 — Promo dan voucher

> Untuk siapa: pemilik usaha dan operator yang mau membayar paket.
> Ringkasan: promo dan voucher hanya untuk **pembelian pertama**. Perpanjangan memakai harga normal. Promo otomatis langsung terpakai, voucher harus diketik kodenya.

## Aturan yang paling penting

1. **Hanya pembelian pertama.** Promo dan voucher berlaku selama Anda belum pernah punya pembayaran yang disetujui. Selama masih trial, Anda masih termasuk pembelian pertama. Begitu satu pembayaran disetujui, promo dan voucher tidak bisa dipakai lagi, termasuk untuk ganti paket.
2. **Perpanjangan memakai harga normal yang terkunci.** Harga normal saat pembelian pertama tersimpan di langganan Anda. Perpanjangan paket yang sama memakai harga normal itu, bukan harga promo. Jadi potongan promo hanya terasa di pembayaran pertama, dan harga perpanjangan tidak berubah diam-diam.
3. **Harga yang tertera adalah harga yang dibayar.** Halaman Tagihan menampilkan harga akhir setelah potongan sebelum Anda transfer. Transferlah persis sebesar angka itu. Nominal yang berbeda adalah penyebab paling umum bukti pembayaran ditolak.

## Tiga jenis promo

| Jenis | Cara kerja | Perlu kode? |
| --- | --- | --- |
| **Persen otomatis** | Harga dipotong sekian persen | Tidak, langsung terpakai |
| **Harga tetap otomatis** | Harga langsung menjadi harga akhir yang ditentukan | Tidak, langsung terpakai |
| **Kode voucher** | Potongan dipakai setelah Anda mengetik kodenya | Ya, ketik di halaman Tagihan |

Kalau ada beberapa promo otomatis yang cocok, yang dipakai adalah potongan terbesar. Voucher tidak ikut dibandingkan otomatis; voucher hanya bekerja kalau kodenya Anda ketik.

## Cara memakai voucher

1. Buka **Tagihan**, pilih paket dan siklus bayar (bulanan atau tahunan).
2. Ketik kode voucher pada kolom yang tersedia, lalu terapkan.
3. Periksa harga akhir berubah. Kalau tidak berubah, baca pesan errornya, biasanya salah satu dari ini:
   - Kode salah ketik atau sudah tidak berlaku.
   - Voucher hanya untuk paket atau siklus tertentu, misalnya tahunan saja.
   - Kuota voucher sudah habis, atau Anda sudah pernah memakai voucher itu.
   - Anda sudah pernah membayar, jadi bukan pembelian pertama lagi.
4. Transfer sebesar harga akhir yang tertera, lalu kirim bukti pembayaran.

Voucher hanya punya satu bentuk potongan: persen **atau** harga tetap, tidak keduanya. Anda tidak perlu memilih; bentuknya sudah ditentukan saat voucher dibuat. Yang Anda lihat hanya harga akhir.

## Siklus bayar: bulanan atau tahunan

Promo bisa berlaku untuk bulanan saja, tahunan saja, atau keduanya. Kalau promo yang Anda incar tidak muncul, periksa siklus yang sedang dipilih. Mengganti siklus bisa membuat promo yang berbeda ikut terpakai, jadi selalu periksa harga akhir sebelum transfer.

## Contoh supaya jelas

Misalkan harga normal paket Rp50.000 per bulan dan ada promo otomatis 20% untuk pembelian pertama:

- Pembayaran pertama: Anda membayar **Rp40.000**.
- Perpanjangan bulan berikutnya: Anda membayar **Rp50.000**, harga normal yang terkunci.
- Kalau bulan berikutnya ada voucher baru, voucher itu tidak bisa Anda pakai karena sudah bukan pembelian pertama.

## Untuk SuperAdmin

Bagian ini hanya untuk pengelola PesanPro. Pelanggan tidak bisa membuat promo.

Menu **Promo & Voucher** ada di area SuperAdmin. Saat membuat promo, tentukan:

- Nama dan jenis: persen otomatis, harga tetap otomatis, atau kode voucher.
- Siklus yang berlaku: bulanan, tahunan, atau keduanya. Harga akhir yang berbeda per siklus berarti buat dua promo terpisah.
- Paket yang ikut promo.
- Besaran potongan. Voucher hanya boleh persen atau harga tetap, tidak keduanya. Harga akhir harus lebih murah dari harga normal pada siklus yang dipilih.
- Masa berlaku, kuota total, dan kuota per pengguna.
- Status aktif atau tidak.

Promo yang sudah dipakai pelanggan tercatat di pembayaran mereka, jadi mengubah atau menonaktifkan promo tidak mengubah pembayaran yang sudah disetujui.

## Pertanyaan yang sering muncul

**Saya masih trial. Bisa pakai promo?**
Bisa. Selama belum ada pembayaran yang disetujui, Anda masih pembelian pertama. Ingat, membayar sebelum trial habis membuat sisa hari trial hangus. Lihat [08 — Troubleshooting dan FAQ](08-troubleshooting-faq.md).

**Kode voucher saya ditolak padahal belum pernah bayar.**
Periksa paket dan siklus yang dipilih, masa berlaku voucher, dan apakah kuotanya masih ada. Pesan error di halaman Tagihan menyebut alasannya.

**Harga di halaman Tagihan berbeda dari yang saya kira.**
Yang berlaku adalah harga akhir yang tertera saat Anda mengirim bukti. Kalau ragu, jangan transfer dulu. Periksa paket, siklus, dan voucher yang terpakai, atau tanya admin lewat menu **Bantuan**.
