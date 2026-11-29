# Panduan PesanPro

Dokumentasi ini ditulis untuk dua pembaca sekaligus:

- **Pemilik usaha (UMKM)** yang ingin memakai PesanPro lewat dashboard, tanpa menulis kode.
- **Developer** yang ingin mengirim pesan, broadcast, dan menerima event lewat REST API dan webhook.

Mulai dari panduan yang paling cocok dengan pekerjaan Anda. Semua panduan memakai contoh yang benar-benar ada di aplikasi, bukan fitur bayangan.

## Peta panduan

| Panduan | Untuk siapa | Isi |
| --- | --- | --- |
| [01 — Memulai untuk UMKM](01-memulai-umkm.md) | Pemilik usaha, admin, operator | Daftar akun, pilih paket, bayar, hubungkan WhatsApp, kirim pesan pertama |
| [02 — Broadcast](02-broadcast.md) | Operator marketing | Kirim pesan massal, format CSV, variabel, spintax, opt-in, suppression, batas paket |
| [03 — Auto-reply](03-auto-reply.md) | Operator CS | Semua jenis aturan, prioritas, jadwal, cooldown, rate limit, contoh siap pakai |
| [04 — Media dan batas upload](04-media-dan-limit-upload.md) | Operator, developer | Format file, batas per paket, penyimpanan, kompresi gambar, batas WhatsApp |
| [05 — API untuk developer](05-api-developer.md) | Developer | Autentikasi, scope, idempotency, semua endpoint, contoh cURL/Node.js/PHP, SDK mini |
| [06 — Webhook](06-webhook.md) | Developer | Event, bentuk payload, verifikasi signature, retry, replay, keamanan |
| [07 — Integrasi tanpa kode](07-integrasi-tanpa-kode.md) | Pemilik toko online | Plugin WordPress: Contact Form 7, WooCommerce, Elementor Form; konektor Google Forms |
| [08 — Troubleshooting dan FAQ](08-troubleshooting-faq.md) | Semua | Arti status, error umum, kuota, perangkat terputus, 413, 429 |
| [11 — Model autentikasi API](11-model-autentikasi-api.md) | Developer | Kapan memakai x-api-key, kapan cookie sesi dashboard, dan permintaan lintas-origin yang ditolak |
| [12 — Menu Pengiriman](12-menu-pengiriman.md) | Operator, pemilik usaha | Isi menu Pengiriman: Antrian Pesan, Kirim Massal, Jadwal Kirim, Balasan Otomatis — dan kapan memakai yang mana |
| [13 — Promo dan voucher](13-promo-dan-voucher.md) | Pemilik usaha, operator, SuperAdmin | Promo hanya pembelian pertama, perpanjangan pakai harga normal terkunci, jenis persen/harga tetap/kode voucher, dan aturannya |

Panduan berikut **internal** — hanya terlihat oleh superadmin di `/docs`, tidak untuk pelanggan:

| Panduan | Untuk siapa | Isi |
| --- | --- | --- |
| [09 — Paket, harga, dan margin](09-paket-dan-margin.md) | Pemilik bisnis (internal) | Matriks paket, biaya VPS/domain, titik impas, rekomendasi margin |
| [10 — Panduan admin](10-panduan-admin.md) | Superadmin | Verifikasi pembayaran, assign paket, override, pemantauan |

## Alamat layanan

| Keperluan | Alamat |
| --- | --- |
| Aplikasi gateway (dashboard + API) | `https://wagateway.kingofcoding.my.id` |
| Website marketing dan halaman harga | `https://pesanpro.kingofcoding.my.id` |
| Basis URL API | `https://wagateway.kingofcoding.my.id/api/v1` |

Jangan menukar kedua domain. Website marketing hanya menjelaskan produk; aplikasi gateway adalah tempat akun, perangkat, dan API benar-benar berjalan.

## Istilah yang dipakai

| Istilah | Arti |
| --- | --- |
| **Perangkat / device / sesi** | Satu nomor WhatsApp yang terhubung ke PesanPro |
| **Pesan terkirim** | Satu pesan keluar yang berhasil masuk antrean dan diproses |
| **Broadcast** | Pengiriman satu pesan ke banyak penerima dengan jeda |
| **Auto-reply** | Balasan otomatis ketika pesan masuk cocok dengan aturan |
| **Webhook** | Permintaan HTTP yang PesanPro kirim ke sistem Anda saat ada event |
| **API key** | Kunci rahasia `wag_...` untuk memanggil API |
| **Integration token** | Kunci rahasia `ppint_...` khusus integrasi form/toko online |
| **Entitlement** | Hak paket: batas perangkat, pesan, broadcast, dan sebagainya |
| **Kuota** | Sisa hak paket pada periode berjalan |
| **Suppression** | Daftar nomor yang tidak boleh dikirimi broadcast |

## Aturan dasar yang berlaku di semua panduan

1. **Satu nomor WhatsApp = satu perangkat.** Jangan menghubungkan nomor yang sama ke dua perangkat PesanPro.
2. **Paket aktif diperlukan untuk mengirim.** Akun baru dengan bukti pembayaran yang masih diperiksa berhenti di halaman tunggu, bukan dashboard kerja. Setelah pembayaran disetujui, pengiriman, auto-reply, webhook, dan upload media terbuka.
3. **Isi pesan disimpan maksimal 30 hari.** PesanPro menyimpan isi pesan untuk keperluan pengiriman dan debugging, lalu menghapusnya otomatis setelah 30 hari. Metadata pengiriman (status, waktu, penerima, kode error) juga dibatasi 30 hari.
4. **Hormati penerima.** Gunakan opt-in untuk broadcast dan sediakan cara berhenti. Pesan massal tanpa izin berisiko diblokir WhatsApp.
5. **Jangan bagikan secret.** API key dan integration token hanya ditampilkan sekali. Simpan di secret manager, bukan di kode atau repositori.

## Cara cepat memilih jalur

- Saya hanya ingin mengirim pesan dan broadcast dari dashboard → mulai dari [01 — Memulai untuk UMKM](01-memulai-umkm.md).
- Saya bingung isi menu Pengiriman dan kapan memakai yang mana → baca [12 — Menu Pengiriman](12-menu-pengiriman.md).
- Saya ingin aplikasi saya mengirim WhatsApp otomatis → mulai dari [05 — API untuk developer](05-api-developer.md).
- Saya ingin menerima notifikasi saat ada pesan masuk → mulai dari [06 — Webhook](06-webhook.md).
- Saya punya toko WooCommerce, form Elementor, atau form Google → mulai dari [07 — Integrasi tanpa kode](07-integrasi-tanpa-kode.md).
- Saya bingung soal kunci API, cookie login, dan aturan keamanan → baca [11 — Model autentikasi API](11-model-autentikasi-api.md).
- Perbandingan paket dan harga untuk pelanggan → lihat halaman Tagihan di dashboard (`https://wagateway.kingofcoding.my.id`) atau halaman harga di website marketing (`https://pesanpro.kingofcoding.my.id`).
