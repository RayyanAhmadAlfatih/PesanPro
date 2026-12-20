# 16 — Perangkat dan QR

Panduan ini menjelaskan cara menyambungkan nomor WhatsApp Anda ke PesanPro, membaca arti status perangkat, dan menyambungkan ulang kalau koneksi putus. Menyambungkan perangkat itu seperti membuka WhatsApp Web: Anda memindai QR sekali, lalu nomor Anda siap dipakai mengirim dari dashboard. QR dan kode pairing adalah kunci masuk ke WhatsApp Anda, jadi jangan pernah membagikannya ke siapa pun, termasuk orang yang mengaku admin.

## Batas perangkat per paket

Satu perangkat artinya satu nomor WhatsApp yang tersambung. Jumlahnya mengikuti paket Anda:

| Paket | Maksimal perangkat |
| --- | --- |
| Masa coba gratis | 1 |
| Starter | 1 |
| Bisnis | 3 |
| Pro | 5 |

Satu nomor hanya boleh tersambung ke satu perangkat PesanPro. Jangan menyambungkan nomor yang sama di dua perangkat atau di layanan gateway lain, karena WhatsApp akan memutus salah satunya dan perangkat Anda akan sering putus sendiri.

## Cara menyambungkan dengan QR

1. Masuk dashboard di `https://wagateway.kingofcoding.my.id`, lalu buka menu **Perangkat & QR**.
2. Buat perangkat baru dan beri nama yang mudah dikenali, misalnya `CS Utama` atau `Admin Toko`.
3. Buka perangkat itu. QR akan tampil di layar.
4. Di ponsel yang nomornya akan disambungkan, buka **WhatsApp → Pengaturan → Perangkat tertaut → Tautkan perangkat**.
5. Arahkan kamera ponsel ke QR di layar komputer.
6. Tunggu sampai status perangkat berubah menjadi `CONNECTED`. Artinya nomor Anda siap dipakai mengirim.

QR hanya berlaku sebentar. Kalau QR sudah lama terbuka dan tidak bisa dipindai, muat ulang halaman atau tekan **Restart** untuk meminta QR baru, lalu pindai QR yang baru itu.

## Cara menyambungkan dengan kode pairing

Kalau kamera ponsel bermasalah, Anda bisa memakai kode pairing, yaitu kode 8 karakter yang diketik di ponsel:

1. Buka menu **Perangkat & QR**, buat perangkat, lalu buka perangkat itu sampai QR tampil.
2. Di bawah QR ada kolom **Or link with phone number**. Isi nomor WhatsApp Anda dengan kode negara tanpa tanda `+` dan tanpa spasi, contoh `628123456789`. Format `0812...` juga diterima dan dirapikan otomatis.
3. Klik **Link**. Kode pairing akan tampil, contoh bentuknya `ABCD-EFGH`.
4. Di ponsel, buka **WhatsApp → Pengaturan → Perangkat tertaut → Tautkan perangkat**, lalu pilih **Tautkan dengan nomor telepon** (bukan memindai QR).
5. Ketik kode pairing itu di ponsel.
6. Tunggu sampai status menjadi `CONNECTED`.

Kode pairing sama rahasianya dengan QR. Siapa pun yang memegang kode itu bisa menautkan WhatsApp Anda ke perangkatnya. Jangan kirim kode pairing lewat chat, jangan tampilkan di tangkapan layar, dan jangan berikan ke orang yang mengaku petugas PesanPro. Admin PesanPro tidak pernah membutuhkan QR atau kode pairing Anda.

## Arti status perangkat

| Status | Arti | Yang harus dilakukan |
| --- | --- | --- |
| `CONNECTED` | Terhubung, siap kirim | Tidak ada |
| `CONNECTING` / `RECONNECTING` | Sedang menyambung ulang | Tunggu sekitar 1 menit |
| `QR_REQUIRED` | Menunggu QR dipindai | Pindai QR dari WhatsApp di ponsel |
| `PAIRING_REQUIRED` | Menunggu kode pairing diketik | Ketik kode pairing di ponsel |
| `DISCONNECTED` | Putus sementara | Tekan **Start**, tunggu 1 menit |
| `STOPPED` | Perangkat berhenti | Tekan **Start** |
| `LOGGED_OUT` | Sesi WhatsApp berakhir | Sambungkan ulang dengan QR baru, lihat bagian di bawah |

## Ponsel harus tetap online

PesanPro mengirim lewat sesi WhatsApp yang tertaut ke ponsel Anda, sama seperti WhatsApp Web. Artinya:

1. Ponsel harus menyala dan punya internet. Kalau ponsel mati atau kehabisan kuota lama, perangkat akan putus dan pesan tidak terkirim.
2. Matikan penghemat baterai yang agresif untuk WhatsApp, supaya WhatsApp tidak ditidurkan sistem ponsel.
3. Jangan keluar dari WhatsApp di ponsel dan jangan menghapus tautan perangkat dari menu **Perangkat tertaut**, kecuali Anda memang mau memutus PesanPro.
4. Kalau ganti ponsel atau memasang ulang WhatsApp, sesi lama berakhir. Anda harus menyambungkan ulang dengan QR baru.

Pesan yang sudah antre tidak langsung hilang saat perangkat putus. Pesan diproses lagi setelah perangkat terhubung kembali, selama belum kedaluwarsa dari antrean.

## Logout dan menyambungkan ulang

Ada dua tombol yang sering tertukar:

- **Stop** menghentikan perangkat untuk sementara. Sesi login masih tersimpan. Tekan **Start** untuk menyalakan lagi, biasanya tanpa pindai QR.
- **Logout** menghapus login lama. Sesudah logout, perangkat harus dipindai ulang dengan QR baru. Pakai tombol ini kalau sesi rusak, status mentok, atau Anda mau mengganti nomor yang tersambung.

Cara menyambungkan ulang sesudah logout atau status `LOGGED_OUT`:

1. Buka menu **Perangkat & QR**, lalu buka perangkat Anda.
2. Kalau statusnya bukan `QR_REQUIRED`, tekan **Logout** untuk menghapus login lama.
3. Tekan **Start** dan tunggu QR baru tampil.
4. Pindai QR itu dari **WhatsApp → Pengaturan → Perangkat tertaut → Tautkan perangkat**, atau pakai kode pairing seperti di atas.
5. Tunggu status menjadi `CONNECTED`, lalu kirim satu pesan tes ke nomor Anda sendiri untuk memastikan.

## Kesalahan umum

**QR tidak muncul.** Pastikan masa coba atau paket masih aktif dan jumlah perangkat belum mencapai batas paket. Muat ulang halaman, lalu tekan **Start** atau **Restart**.

**Sudah dipindai, status tidak berubah.** Tunggu 30–60 detik dan jangan menekan apa pun dulu. Pastikan ponsel punya internet dan WhatsApp-nya terbuka. Kalau tetap `QR_REQUIRED`, tekan **Restart** lalu pindai QR yang baru.

**Perangkat sering putus sendiri.** Penyebab paling umum: ponsel kehilangan internet, penghemat baterai menidurkan WhatsApp, nomor yang sama dipakai di gateway lain, atau sesi WhatsApp berakhir. Perbaiki satu per satu dari daftar itu.

**Tidak bisa menambah perangkat.** Jumlah perangkat Anda sudah mencapai batas paket. Hapus perangkat yang tidak dipakai, atau naik paket di menu **Tagihan**. Masa coba dan Starter hanya 1 perangkat, Bisnis 3, Pro 5.

**Status `LOGGED_OUT` terus.** Tidak ada jalan pintas. Tekan **Logout**, lalu **Start**, dan pindai QR baru.

## Tanya jawab

**Apakah admin PesanPro bisa melihat isi WhatsApp saya?** QR dan kode pairing tidak pernah diminta admin dan tidak dikirim lewat webhook. Isi pesan yang lewat PesanPro disimpan maksimal 30 hari untuk antrean dan riwayat pengiriman, lalu dihapus.

**Boleh menyambungkan nomor pribadi?** Boleh, tetapi disarankan nomor khusus usaha. Nomor yang dipakai mengirim banyak pesan berisiko dibatasi WhatsApp, jadi jangan pakai nomor yang sangat penting untuk pribadi.

**Ponsel saya mati semalam, pesan jadwal bagaimana?** Pesan menunggu di antrean dan diproses setelah perangkat terhubung lagi, selama belum kedaluwarsa. Untuk kiriman penting, pastikan ponsel online pada jam kirim.

**Saya mau ganti nomor usaha.** Tekan **Logout** pada perangkat lama, lalu **Start** dan pindai QR memakai nomor baru. Ingat, satu nomor hanya bisa memakai masa coba gratis satu kali.

Panduan terkait: [01 — Memulai untuk UMKM](01-memulai-umkm.md), [08 — Troubleshooting dan FAQ](08-troubleshooting-faq.md), [17 — Keamanan akun](17-keamanan-akun.md).
