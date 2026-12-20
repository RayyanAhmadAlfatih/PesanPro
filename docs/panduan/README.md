# Panduan PesanPro

> Ringkasan: halaman ini peta semua panduan. Pilih jalur Anda, baca dari atas, selesai tanpa perlu tanya admin.

PesanPro adalah layanan kirim WhatsApp untuk usaha: broadcast, Balasan Otomatis, jadwal kirim, plus API dan webhook untuk developer.

**Alamat aktif untuk situs, dashboard, auth, dan API:** `https://pesanpro.kingofcoding.my.id`. Basis URL API: `https://pesanpro.kingofcoding.my.id/api/v1`.

> **Catatan sejarah:** `https://wagateway.kingofcoding.my.id` hanya redirect 301 ke domain di atas (diverifikasi pemilik pada 20 Desember 2026), termasuk `/dashboard`; bukan alamat aktif untuk tautan baru.

Akun baru langsung mendapat **trial 14 hari** (500 pesan, 1 perangkat, 30 aturan balasan otomatis, dan broadcast maksimal 50 penerima sekali kirim) tanpa bayar dulu.

## Saya pengguna usaha, tidak menulis kode

Baca berurutan:

| Urutan | Panduan | Isinya |
| --- | --- | --- |
| 1 | [01 — Memulai untuk UMKM](01-memulai-umkm.md) | Daftar, trial, hubungkan WhatsApp, kirim pesan pertama, cara bayar |
| 2 | [12 — Menu Pengiriman](12-menu-pengiriman.md) | Bedanya Antrian Pesan, Kirim Massal, Jadwal Kirim, Balasan Otomatis |
| 3 | [02 — Broadcast](02-broadcast.md) | Kirim pesan massal yang aman: daftar penerima, jeda, opt-in |
| 4 | [03 — Auto-reply](03-auto-reply.md) | Balasan otomatis kata kunci, jadwal, contoh siap pakai |
| 5 | [04 — Media dan batas upload](04-media-dan-limit-upload.md) | Batas ukuran gambar, video, dokumen |
| 6 | [13 — Promo dan voucher](13-promo-dan-voucher.md) | Potongan harga pembelian pertama dan cara pakai voucher |
| 7 | [14 — Jadwal Kirim](14-jadwal-kirim.md) | Kirim sekali atau berulang pada jam yang ditentukan |
| 8 | [15 — Tagihan dan pembayaran](15-tagihan-dan-pembayaran.md) | Pilih paket, transfer, unggah bukti, perpanjang |
| 9 | [16 — Perangkat dan QR](16-perangkat-dan-qr.md) | Sambungkan WhatsApp, arti status, putus dan sambung lagi |
| 10 | [17 — Keamanan akun](17-keamanan-akun.md) | Kata sandi, kunci rahasia, dan langkah kalau bocor |
| 11 | [18 — Katalog](18-katalog.md) | Daftar produk dan harga, pelanggan pesan lewat WhatsApp, stok ditahan 3 jam |
| 12 | [19 — Follow-up](19-followup.md) | Pesan lanjutan otomatis: pelanggan diam dan pengingat order belum dibayar |
| Kapan pun ada masalah | [08 — Troubleshooting dan FAQ](08-troubleshooting-faq.md) | Perangkat putus, pesan gagal, kuota habis, OTP tidak datang |

Punya toko online atau formulir? Langsung ke [07 — Integrasi tanpa kode](07-integrasi-tanpa-kode.md): plugin WordPress untuk Contact Form 7, WooCommerce, Elementor, dan konektor Google Forms.

## Saya developer

Baca berurutan:

| Urutan | Panduan | Isinya |
| --- | --- | --- |
| 1 | [05 — API untuk developer](05-api-developer.md) | Kunci API, scope, kirim pesan, broadcast, contoh cURL/Node.js/PHP |
| 2 | [06 — Webhook](06-webhook.md) | Terima event pesan masuk, verifikasi signature, retry |
| 3 | [11 — Model autentikasi API](11-model-autentikasi-api.md) | Kapan pakai kunci API, kapan cookie login, aturan keamanan |
| 4 | [04 — Media dan batas upload](04-media-dan-limit-upload.md) | Kirim gambar, video, dokumen lewat API |
| Kapan pun ada error | [08 — Troubleshooting dan FAQ](08-troubleshooting-faq.md) | Arti error 401, 403, 429 dan webhook tidak sampai |

Hal yang perlu diketahui sebelum mulai:

- API dipanggil dari server Anda dengan header `x-api-key`. Jangan taruh kunci API di browser.
- Trial boleh memakai API: maksimal 15 permintaan per menit per akun, 5.000 permintaan per bulan, kuota pesan tetap 500.
- Pakai `Idempotency-Key` yang sama saat mengulang permintaan kirim, supaya pesan tidak terkirim dua kali.
- Webhook wajib HTTPS, balas 2xx dengan cepat, dan abaikan event duplikat berdasarkan `X-PesanPro-Event-Id`.

## Panduan internal

Hanya untuk pengelola PesanPro, tidak untuk pelanggan:

| Panduan | Isinya |
| --- | --- |
| [09 — Paket, harga, dan margin](09-paket-dan-margin.md) | Matriks paket, biaya, titik impas |
| [10 — Panduan admin](10-panduan-admin.md) | Verifikasi pembayaran, kelola pengguna, pemantauan |

## Istilah yang dipakai di semua panduan

| Istilah | Arti |
| --- | --- |
| **Perangkat** | Satu nomor WhatsApp yang terhubung ke PesanPro |
| **Trial / masa coba** | 14 hari gratis untuk akun baru, 500 pesan, 1 perangkat |
| **Broadcast / Kirim Massal** | Satu pesan dikirim ke banyak penerima dengan jeda antar pesan |
| **Balasan Otomatis** | Balasan yang terkirim sendiri saat pesan masuk cocok dengan aturan |
| **Kuota** | Sisa jatah paket pada periode berjalan, misalnya sisa pesan |
| **Suppression** | Daftar nomor yang tidak boleh dikirimi broadcast |
| **Kunci API** | Kunci rahasia `wag_...` untuk memanggil API dari server Anda |
| **Token integrasi** | Kunci rahasia `ppint_...` khusus plugin WordPress dan Google Forms |
| **Webhook** | Pemberitahuan otomatis dari PesanPro ke server Anda saat ada kejadian, misalnya pesan masuk |
| **Scope** | Izin yang dimiliki kunci API, misalnya hanya boleh membaca atau boleh mengirim |

## Aturan dasar

1. **Satu nomor WhatsApp = satu perangkat.** Jangan hubungkan nomor yang sama di dua tempat.
2. **Broadcast ke 50 orang memotong 50 kuota pesan**, bukan 1. Balasan Otomatis dan pesan API juga memotong kuota yang sama.
3. **Retensi bawaan:** isi pesan 30 hari dan media 24 jam, dapat diubah lewat konfigurasi operator. Media yang masih dipakai antrean, jadwal, broadcast, kampanye, atau aturan auto-reply dilindungi sampai referensinya tidak aktif; PesanPro bukan tempat menyimpan file.
4. **Kirim hanya ke orang yang menunggu pesan Anda.** Broadcast tanpa izin berisiko nomor diblokir WhatsApp.
5. **Jangan bagikan kunci rahasia.** Kunci API dan token integrasi hanya ditampilkan sekali. Simpan di tempat aman di server Anda, bukan di kode yang dibagikan.

## Masih bingung?

Buka [08 — Troubleshooting dan FAQ](08-troubleshooting-faq.md) dan cari gejala Anda. Kalau tetap tidak ketemu, menu **Bantuan** di dashboard menghubungkan Anda ke admin.
