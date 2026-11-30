# 13 — Promo dan voucher

> Untuk siapa: pemilik usaha dan operator yang menyiapkan pembayaran.
> Tidak perlu bisa kode. Yang boleh membuat dan mengubah promo: **SuperAdmin saja**.

Promo dan voucher adalah potongan harga untuk pelanggan yang **membeli paket untuk pertama kali**. Aturannya dibatasi supaya harga saat perpanjangan tetap jelas.

## Aturan yang paling penting

1. **Promo dan voucher hanya untuk pembelian pertama.** Yang dimaksud pembelian pertama: belum ada pembayaran pelanggan yang disetujui, dan paketnya masih berstatus "Belum aktif". Begitu ada pembayaran yang disetujui, promo dan voucher tidak dipakai lagi.
2. **Perpanjangan memakai harga normal yang terkunci.** Saat pelanggan memperpanjang, yang dipakai adalah harga normal yang sudah tersimpan di langganan. Harga promo tidak dibawa ke perpanjangan, jadi potongan hanya berlaku di pembelian awal.
3. **Hanya SuperAdmin yang mengelola.** Menu **Promo & Voucher** berada di area SuperAdmin. Pelanggan dan operator biasa tidak bisa membuat, mengubah, atau menghapus promo.

## Tiga jenis promo

Pada kolom **Jenis**, SuperAdmin memilih salah satu:

| Jenis | Cara kerja untuk pelanggan |
| --- | --- |
| **Persen otomatis** | Harga dipotong persen. Pelanggan tidak perlu mengetik apa pun. |
| **Harga tetap otomatis** | Harga paket langsung berubah ke harga akhir yang ditentukan SuperAdmin. Pelanggan tidak perlu mengetik apa pun. |
| **Kode voucher** | Pelanggan mengetik kode voucher di halaman pembayaran agar potongannya dipakai. |

Promo persen dan harga tetap berjalan otomatis. Kalau ada lebih dari satu yang aktif dan cocok, potongan terbesar yang dipakai. Voucher baru dipakai kalau kodenya diketik pelanggan.

## Voucher: persen ATAU harga tetap

Kode voucher hanya boleh punya **satu** bentuk potongan:

- **Persen** — potongan dihitung dari harga paket.
- **Harga tetap** — memakai harga akhir per paket yang ditentukan SuperAdmin.

Keduanya tidak boleh diisi bersamaan. Voucher berbentuk persen tidak boleh mengisi harga akhir, dan voucher berbentuk harga tetap tidak boleh mengisi persen. SuperAdmin memilih salah satu saat membuat voucher.

## Siklus yang kena promo

Kolom **Berlaku untuk** ditentukan SuperAdmin. Pilihannya:

- **Bulanan dan tahunan** — promo berlaku untuk kedua siklus.
- **Bulanan saja** — promo hanya berlaku saat bayar bulanan.
- **Tahunan saja** — promo hanya berlaku saat bayar tahunan.

Satu promo memakai satu harga akhir untuk siklus yang dipilih. Kalau SuperAdmin ingin harga akhir yang berbeda untuk bulanan dan tahunan, buat dua promo dengan pilihan siklus yang berbeda. Harga akhir juga harus lebih murah dari harga normal pada siklus yang dipilih.

## Yang bisa diatur SuperAdmin

Saat membuat promo, SuperAdmin mengisi nama promo, jenis, siklus, paket yang ikut promo, dan potongannya. Selain itu ada pengaturan mulai dan selesai, kuota total, kuota per pengguna, serta pilihan untuk mengaktifkan promo. Deskripsi promo boleh diisi kalau perlu.

## Ringkasan untuk pelanggan

- Potongan hanya saat pembelian pertama.
- Perpanjangan tetap memakai harga normal yang terkunci.
- Promo persen dan harga tetap langsung terpakai; voucher perlu kode yang diketik sendiri.
- Kalau ragu soal harga yang tertera, cek kembali di halaman Tagihan sebelum mengirim bukti pembayaran.
