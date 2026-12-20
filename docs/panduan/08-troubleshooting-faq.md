# 08 — Troubleshooting dan FAQ

> Untuk siapa: semua pengguna PesanPro.
> Ringkasan: cari gejala yang Anda alami, ikuti langkah perbaikannya dari atas. Hampir semua masalah selesai tanpa menghubungi admin.

Alamat PesanPro: `https://wagateway.kingofcoding.my.id`

## Daftar isi

- [Akun, trial, dan pembayaran](#akun-trial-dan-pembayaran)
- [Kode OTP tidak datang](#kode-otp-tidak-datang)
- [Perangkat WhatsApp putus](#perangkat-whatsapp-putus)
- [Pesan gagal atau kuota habis](#pesan-gagal-atau-kuota-habis)
- [Media hilang](#media-hilang)
- [Privasi: berapa lama data disimpan](#privasi-berapa-lama-data-disimpan)
- [API error 401, 403, 429](#api-error-401-403-429)
- [Webhook tidak sampai](#webhook-tidak-sampai)
- [Kapan menghubungi admin](#kapan-menghubungi-admin)

## Akun, trial, dan pembayaran

### Saya baru daftar. Apa yang saya dapat?

Akun baru langsung mendapat **masa coba (trial) 14 hari**, tanpa bayar dulu:

| Fasilitas trial | Batas |
| --- | --- |
| Pesan | 500 pesan |
| Perangkat WhatsApp | 1 |
| Aturan Balasan Otomatis | 10 |
| Broadcast | Maksimal 50 penerima per broadcast, tanpa batas jumlah kali |
| API | Boleh, maksimal 15 permintaan per menit |

Sisa hari dan pemakaian pesan terlihat di kartu masa coba pada dashboard dan indikator persen di navbar. Indikator berubah kuning bila pemakaian lewat 80%, merah bila 95% ke atas.

Satu nomor WhatsApp hanya bisa memakai trial **satu kali**. Yang dihitung adalah nomor perangkat pertama yang terhubung, bukan nomor yang ditulis di formulir daftar.

### Trial saya habis. Apa yang terjadi?

Anda tetap bisa masuk dashboard, tetapi halaman lain terkunci. Yang tetap terbuka hanya **Tagihan**, **Pengaturan**, dan **Bantuan**. Data Anda tidak hilang.

Untuk lanjut, buka **Tagihan**, pilih paket, transfer, lalu kirim bukti pembayaran. Begitu pembayaran disetujui admin, akun langsung aktif lagi.

Perhatian: kalau Anda membayar **sebelum** trial habis, sisa hari trial **hangus**. Masa paket berbayar dimulai saat pembayaran disetujui, bukan ditambah dari akhir trial. Halaman Tagihan menampilkan peringatan ini sebelum Anda mengirim bukti. Jadi bayarlah saat sudah siap, tidak perlu buru-buru di awal trial.

### Saya sudah transfer. Kapan akun aktif?

Pembayaran diverifikasi **manual oleh admin**, bukan otomatis. Setelah bukti dikirim, tunggu persetujuan. Selama satu bukti masih diperiksa, Anda tidak bisa mengirim bukti kedua. Ini mencegah pembayaran ganda.

Kalau lebih dari 1×24 jam kerja belum ada keputusan, hubungi admin lewat menu **Bantuan** dan sertakan email akun, tanggal dan nominal transfer, serta tangkapan layar bukti.

### Bukti pembayaran saya ditolak. Kenapa?

Penyebab paling umum:

- Nominal transfer tidak sama dengan harga yang tertera di halaman Tagihan.
- Bukti buram, terpotong, atau tidak terbaca.
- File bukan JPG, PNG, WebP, atau PDF, atau ukurannya lebih dari 5 MB.

Alasan penolakan terlihat di riwayat pembayaran. Perbaiki, lalu kirim bukti baru.

### Perpanjang lebih awal, sisa hari hilang?

Tidak. Perpanjangan paket yang sama dihitung dari tanggal berakhir paket sekarang. Contoh: paket berakhir 10 November, Anda bayar 5 November, paket lanjut sampai 10 Desember.

Kalau ganti ke paket lain, masa paket baru dimulai pada hari pembayaran disetujui.

## Kode OTP tidak datang

Kode OTP dikirim ke email saat daftar dan saat masuk dengan OTP. Kode berlaku **10 menit**. Minta kode baru hanya bisa setelah jeda **60 detik**.

Kalau tidak datang:

1. Periksa folder **Spam** atau **Promosi** di email Anda.
2. Pastikan alamat email yang diketik benar, tidak ada salah huruf.
3. Tunggu 60 detik, lalu tekan kirim ulang **satu kali**. Menekan berkali-kali tidak mempercepat dan bisa kena batas pengiriman.
4. Pakai kode dari email **paling baru**. Kode lama otomatis tidak berlaku setelah kode baru dikirim.
5. Salah memasukkan kode 3 kali membuat kode itu hangus. Minta kode baru.

Subjek email OTP tidak memuat kode. Kode hanya ada di isi email, supaya tidak bocor lewat notifikasi.

## Perangkat WhatsApp putus

Status perangkat ada di menu **Perangkat**. Arti status:

| Status | Arti | Yang harus dilakukan |
| --- | --- | --- |
| `CONNECTED` | Terhubung, siap kirim | Tidak ada |
| `QR_REQUIRED` | Menunggu dipindai | Pindai QR dari WhatsApp di HP |
| `DISCONNECTED` | Putus sementara | Tekan **Start**, tunggu 1 menit |
| `LOGGED_OUT` | Sesi berakhir | Hubungkan ulang dengan QR baru |
| `STOPPED` | Berhenti | Tekan **Start** |

### QR tidak muncul

1. Pastikan trial atau paket masih aktif dan jumlah perangkat belum mencapai batas paket.
2. Muat ulang halaman Perangkat.
3. Tekan **Start** atau **Restart**.
4. QR hanya berlaku sebentar. Kalau sudah lama terbuka, minta QR baru.

Cara pindai: buka WhatsApp di HP → **Pengaturan** → **Perangkat tertaut** → **Tautkan perangkat** → arahkan kamera ke QR di dashboard.

Bisa juga pakai kode pairing: tulis nomor dengan kode negara, contoh `6281234567890`. Format `08...` juga diterima dan dirapikan otomatis.

### Sudah dipindai, status tidak berubah

1. Tunggu 30–60 detik. Jangan tekan apa pun dulu.
2. Pastikan HP punya internet dan WhatsApp-nya terbuka.
3. Kalau tetap `QR_REQUIRED`, tekan **Restart** lalu pindai QR baru.

### Perangkat sering putus sendiri

Penyebab paling umum: HP kehilangan internet, WhatsApp di HP diperbarui, nomor yang sama dipakai di gateway lain, atau sesi WhatsApp berakhir.

Perbaikan:

1. Pastikan HP selalu online dan baterainya tidak menghemat daya secara agresif untuk WhatsApp.
2. Satu nomor hanya untuk satu perangkat PesanPro. Jangan hubungkan nomor yang sama di dua tempat.
3. Kalau status `LOGGED_OUT`, tidak ada jalan pintas: pindai QR ulang.

Pesan yang sudah antre tidak hilang saat perangkat putus. Pesan diproses lagi setelah perangkat terhubung, selama belum kedaluwarsa dari antrean.

## Pesan gagal atau kuota habis

### Arti status pesan

| Status | Arti dalam bahasa sehari-hari |
| --- | --- |
| `QUEUED` | Masih antre di PesanPro, belum diserahkan ke WhatsApp |
| `PROCESSING` | Sedang dikirim sekarang |
| `SENT` | Sudah diserahkan ke WhatsApp. Belum tentu sampai ke HP penerima |
| `DELIVERED` | Sudah sampai di HP penerima (centang dua) |
| `READ` | Sudah dibuka penerima (centang dua biru) |
| `FAILED` | Gagal. Lihat kode error di baris pesan |
| `CANCELLED` | Dibatalkan sebelum terkirim |

`SENT` tetapi tidak diterima biasanya karena nomor penerima salah, penerima memblokir nomor Anda, atau HP penerima lama tidak online.

### Kode error yang sering muncul

| Kode | Arti | Perbaikan |
| --- | --- | --- |
| `RECIPIENT_NOT_ON_WHATSAPP` | Nomor tidak terdaftar di WhatsApp | Periksa nomor penerima |
| `INVALID_RECIPIENT` | Format nomor salah | Pakai `08...`, `62...`, atau `+62...` |
| `SESSION_NOT_CONNECTED` | Perangkat tidak terhubung | Sambungkan perangkat dulu |
| `SESSION_LOGGED_OUT` | Sesi WhatsApp berakhir | Pindai QR ulang |
| `QUOTA_EXCEEDED` | Kuota pesan periode ini habis | Tunggu periode baru atau naik paket |
| `ENTITLEMENT_DENIED` | Paket/trial tidak aktif atau fitur tidak termasuk | Periksa halaman Tagihan |
| `MEDIA_TOO_LARGE` | File melebihi batas | Kecilkan file, lihat bagian Media |
| `RATE_LIMITED` | Mengirim terlalu cepat | Beri jeda, coba lagi |

### Kuota habis padahal merasa baru kirim sedikit

Yang dihitung sebagai pesan:

- Broadcast ke 50 orang = **50 pesan**, bukan 1. Tidak ada batas jumlah kali broadcast.
- Balasan Otomatis yang terkirim juga memotong kuota.
- Pesan lewat API dan integrasi WordPress/Google Forms juga memotong kuota yang sama.
- Nomor ganda dalam satu broadcast hanya dikirim dan dihitung satu kali.

Lihat angka pastinya di indikator navbar atau halaman **Tagihan**. Kuota dihitung per periode langganan, bukan per tanggal kalender. Periode mulai dari tanggal aktivasi paket atau trial.

### Pesan terkirim dua kali

Hampir selalu karena permintaan dikirim ulang. Untuk API dan integrasi, pakai `Idempotency-Key` yang **sama** saat mengulang permintaan yang sama, contoh `order-1042-notify`. Dengan key yang sama, pengulangan tidak membuat pesan kedua dan tidak memotong kuota lagi.

### Broadcast lambat atau berhenti

Broadcast memakai jeda antar pesan yang Anda tentukan. Contoh 1.000 penerima dengan jeda 10–20 detik butuh sekitar 2,5–5,5 jam. Itu normal dan disengaja supaya nomor tidak mudah diblokir WhatsApp. Jangan menurunkan jeda demi cepat.

Kalau berhenti di tengah, periksa berurutan: perangkat masih `CONNECTED`, kuota masih ada, dan status broadcast bukan `PAUSED` karena dijeda manual. Penerima yang dilewati biasanya karena nomor tidak valid, ganda, belum opt-in, atau ada di daftar suppression.

## Media hilang

### Batas ukuran file

Sama untuk semua paket, termasuk trial:

| Jenis | Batas |
| --- | --- |
| Gambar | 100 MB |
| Video | 64 MB (batas dari WhatsApp sendiri) |
| Audio | 100 MB |
| Dokumen | 500 MB |

Format yang diterima: JPEG, PNG, WebP, MP4, MP3, OGG, M4A, WAV, PDF, DOCX, XLSX, PPTX, TXT. Isi file diperiksa, jadi mengganti nama file saja tidak akan lolos.

Upload gagal dengan kode 413 berarti file terlalu besar. Kode 415 berarti format tidak didukung.

### Kenapa media saya hilang?

PesanPro **tidak menyimpan media sebagai pustaka**. File yang diunggah hanya disimpan sementara untuk dikirim:

- Media broadcast dihapus setelah terkirim, maksimal 24 jam.
- Media terjadwal disimpan sampai jadwalnya terkirim.
- Upload yang tidak dipakai dihapus setelah 24 jam.
- Media Balasan Otomatis disimpan selama aturannya ada, lalu dihapus 24 jam setelah aturan dihapus.

Jadi jangan jadikan PesanPro tempat menyimpan file. Simpan file asli di tempat Anda sendiri, unggah ulang bila perlu kirim lagi.

## Privasi: berapa lama data disimpan

Jawaban jujurnya:

- **Isi pesan disimpan maksimal 30 hari** untuk keperluan antrean pengiriman, riwayat status, dan penelusuran error. Lewat 30 hari, isi pesan dihapus otomatis.
- **Media disimpan maksimal 24 jam** seperti dijelaskan di atas, kecuali media Balasan Otomatis selama aturannya aktif.
- **Bukti pembayaran** disimpan sampai admin memeriksanya. Admin bisa memilih menghapus bukti saat menyetujui atau menolak pembayaran.
- Data akun dan langganan disimpan selama akun Anda ada.

Media dan pesan Anda hanya bisa diakses akun Anda sendiri, bukan tenant lain.

### Apakah nomor saya bisa diblokir WhatsApp?

Bisa. Risiko naik kalau mengirim massal tanpa izin penerima, terlalu cepat, isi pesan sama persis berulang, atau banyak penerima melaporkan spam. PesanPro membantu dengan jeda broadcast, variasi teks, opt-in, dan suppression, tetapi tidak ada yang bisa menjamin nomor aman dari blokir WhatsApp. Kirim hanya ke orang yang memang menunggu pesan Anda.

## API error 401, 403, 429

Bagian ini untuk developer. Alamat dasar API: `https://wagateway.kingofcoding.my.id/api/v1`. Kunci API dikirim lewat header `x-api-key`. Detail lengkap ada di [05 — API untuk developer](05-api-developer.md).

### 401 — kunci tidak diterima

Artinya kunci API tidak ada, salah, kedaluwarsa, sudah dicabut, atau IP Anda tidak ada di allowlist kunci itu. Periksa header `x-api-key` terisi kunci yang benar dan belum dicabut di dashboard. Kunci hanya ditampilkan sekali saat dibuat; kalau hilang, buat kunci baru dan cabut yang lama.

### 403 — kunci benar, tetapi tidak boleh

Dua penyebab:

- **Scope kurang** (`SCOPE_FORBIDDEN`): kunci Anda tidak punya izin untuk operasi itu. Contoh kunci hanya boleh baca dipakai mengirim. Buat kunci dengan scope yang sesuai, sesempit kebutuhan.
- **Paket tidak mengizinkan** (`ENTITLEMENT_DENIED`): trial/paket habis, atau fitur tidak termasuk paket.

QR pairing termasuk operasi tulis. Kunci yang hanya boleh baca tidak bisa mengambil QR.

### 429 — terlalu cepat atau kuota habis

Baca field `code` di respons:

- `RATE_LIMITED`: permintaan per menit melewati batas paket. Trial maksimal **15 permintaan per menit**, dihitung per akun, bukan per kunci. Membuat banyak kunci tidak menaikkan batas. Tunggu, lalu ulangi dengan jeda yang makin panjang. Header `Retry-After` memberi tahu berapa lama menunggu.
- `QUOTA_EXCEEDED`: kuota bulanan habis, bisa kuota permintaan API (trial 5.000 per bulan) atau kuota pesan (trial 500). Naik paket atau tunggu periode baru.

Jangan mengulang permintaan secara agresif. Pakai `Idempotency-Key` yang sama untuk pengulangan kirim pesan supaya tidak terkirim dua kali.

### 422 dan 500

- `422 VALIDATION_ERROR`: isi permintaan salah. Baca `error.details`, biasanya nomor kosong, teks lebih dari 4.096 karakter, atau format field salah.
- `500`: kesalahan server. Ulangi dengan jeda. Kalau berulang, hubungi admin dan sertakan `requestId` dari respons.

API dipanggil dari server Anda, bukan dari browser. Kunci API tidak boleh ditaruh di JavaScript halaman web karena siapa pun bisa melihatnya.

## Webhook tidak sampai

Webhook adalah pemberitahuan otomatis dari PesanPro ke server Anda, misalnya saat pesan masuk. Detail lengkap ada di [06 — Webhook](06-webhook.md).

Periksa berurutan:

1. **Alamat tujuan harus HTTPS dan bisa diakses publik.** Alamat lokal seperti `localhost` atau IP jaringan dalam tidak akan pernah sampai.
2. **Jangan pakai redirect ke domain lain.** Isi pesan dan tanda tangan ikut diteruskan ke alamat tujuan redirect.
3. **Server Anda harus membalas cepat dengan kode 2xx.** Balas dulu, proses isinya belakangan di antrean Anda sendiri. Server yang lambat membalas dianggap gagal.
4. **Pilih event yang benar.** Untuk pesan masuk, event-nya `message.received`. Memilih semua event membuat server Anda kebanjiran yang tidak perlu.
5. **Lihat riwayat pengiriman di dashboard.** Di sana terlihat status tiap pengiriman dan alasan gagalnya. Pengiriman yang gagal total bisa dikirim ulang manual dari sana (replay).

Penting soal waktu: PesanPro mengulang pengiriman yang gagal beberapa kali, tetapi **menyerah setelah sekitar 5 menit**. Kalau server Anda mati atau deploy lebih lama dari itu, event masuk daftar gagal dan harus di-replay manual dari dashboard. Jaga server penerima tetap hidup.

### Signature tidak valid

- Hitung tanda tangan dari **isi mentah (raw body)** persis seperti diterima, bukan dari JSON yang sudah di-parse lalu ditulis ulang.
- Rumusnya: `HMAC_SHA256(secret, timestamp + "." + eventId + "." + rawBody)`.
- Bandingkan tanpa awalan `v1=`.
- Pastikan secret yang dipakai adalah secret endpoint itu, disimpan di environment server, bukan di kode.

### Webhook diterima dua kali atau tidak urut

Itu sifat normal webhook: bisa terkirim lebih dari sekali dan urutannya tidak dijamin. Simpan `X-PesanPro-Event-Id` yang sudah diproses dan abaikan duplikatnya. Jangan mengandalkan urutan kedatangan.

Payload webhook berisi isi pesan pelanggan. Jangan mencatat payload utuh ke log server Anda. QR pairing tidak pernah dikirim lewat webhook.

## Kapan menghubungi admin

Hubungi admin lewat menu **Bantuan** di dashboard kalau:

1. Pembayaran belum aktif setelah 1×24 jam kerja.
2. Perangkat tidak bisa terhubung setelah 3 kali percobaan dari awal.
3. Error `500` berulang.
4. Angka kuota terasa tidak masuk akal padahal pemakaian wajar.
5. Webhook gagal terus padahal server Anda membalas 2xx dengan cepat.
6. Anda mencurigai kunci API bocor. Cabut kunci itu dulu di dashboard, baru hubungi admin.

Sertakan supaya cepat selesai: email akun, waktu kejadian beserta zona waktu, `requestId` atau ID pesan bila ada, tangkapan layar, dan langkah yang sudah dicoba.
