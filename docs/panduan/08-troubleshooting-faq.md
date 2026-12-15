# 08 — Troubleshooting dan FAQ

Halaman ini membantu Anda menemukan penyebab masalah umum. Mulai dari gejala, lalu ikuti bagian yang sesuai.

## Akun dan pembayaran

### Saya baru daftar, tapi tidak bisa mengirim pesan

Itu normal. PesanPro tidak punya paket trial. Akun baru berada di paket **Belum aktif**.

Perbaikan:

1. Buka **Tagihan**.
2. Pilih paket.
3. Kirim bukti pembayaran.
4. Tunggu admin menyetujui.
5. Setelah status menjadi **ACTIVE**, pengiriman aktif.

### Bukti pembayaran saya ditolak

Penyebab umum:

- Nominal tidak sesuai harga paket.
- Bukti tidak terbaca (buram, terpotong).
- Referensi pembayaran tidak cocok.
- File bukan JPG/PNG/WebP/PDF, atau lebih dari 5 MB.

Perbaikan: kirim ulang dengan bukti yang jelas dan nominal yang sesuai. Catatan penolakan terlihat di riwayat pembayaran.

### Saya sudah bayar, tapi status masih Belum aktif

Pembayaran diverifikasi **manual**. Kalau lebih dari 1×24 jam kerja, hubungi admin dengan menyertakan:

- Email akun.
- Tanggal dan nominal transfer.
- Referensi pembayaran.
- Tangkapan layar bukti.

Saat satu bukti masih diperiksa, form pengiriman bukti terkunci. Kirim bukti baru setelah bukti sebelumnya mendapat keputusan, supaya tidak ada pembayaran ganda.

### Kalau saya perpanjang lebih awal, apakah sisa hari hilang?

Tidak. Perpanjangan untuk paket yang sama dihitung dari tanggal berakhirnya paket sekarang. Contoh: paket aktif sampai 10 November, Anda bayar perpanjangan pada 5 November, maka paket berlanjut sampai 10 Desember. Ganti ke paket lain baru dimulai pada hari pembayaran disetujui.

### Apakah ada refund?

Kebijakan refund mengikuti ketentuan layanan. Hubungi admin sebelum melakukan pembayaran ulang.

---

## Perangkat WhatsApp

### QR tidak muncul

1. Pastikan paket aktif.
2. Pastikan jumlah perangkat belum mencapai batas paket.
3. Muat ulang halaman perangkat.
4. Klik **Start** atau **Restart**.
5. Kalau tetap kosong, hubungi admin.

QR berlaku sekitar **1 jam**. Kalau kedaluwarsa, minta QR baru.

Pakai kode pairing (tautan dengan nomor HP)? Tulis nomor dengan kode negara, contoh `6281234567890`. Format `08…` dan tanda baca seperti strip otomatis dirapikan, tapi paling aman pakai format `62…`. Kalau server baru saja di-restart saat Anda sedang memasangkan, status perangkat kembali ke STOPPED dan QR lama dibatalkan; tekan **Start** lagi untuk QR baru.

### QR sudah dipindai, tetapi status tidak menjadi CONNECTED

1. Tunggu 30–60 detik.
2. Pastikan ponsel punya koneksi internet.
3. Pastikan WhatsApp di ponsel tidak sedang memakai fitur yang mengunci sesi.
4. Klik **Restart**.
5. Kalau tetap gagal, logout lalu pindai ulang.

### Perangkat tiba-tiba DISCONNECTED

Penyebab umum:

- Ponsel kehilangan internet.
- WhatsApp di ponsel diperbarui.
- Nomor dipakai di perangkat lain.
- Sesi WhatsApp berakhir.
- Server restart.

Perbaikan:

1. Buka halaman perangkat.
2. Klik **Start**.
3. Kalau status menjadi `LOGGED_OUT`, pindai QR ulang.
4. Kalau sering terjadi, periksa stabilitas internet ponsel dan hindari memakai nomor yang sama di dua gateway.

### Muncul LOGGED_OUT

Sesi WhatsApp benar-benar berakhir. Anda harus menghubungkan ulang:

1. Buka halaman perangkat.
2. Klik **Logout** (kalau masih tersedia) atau **Restart**.
3. Pindai QR baru dari ponsel.

### Batas perangkat

| Paket | Perangkat |
| --- | --- |
| Starter | 1 |
| Bisnis | 3 |
| Pro | 5 |

Kalau sudah penuh, hapus perangkat yang tidak dipakai atau naik paket.

---

## Pengiriman pesan

### Pesan berstatus PENDING lama

1. Periksa perangkat `CONNECTED`.
2. Periksa antrean di **Antrian Pesan**.
3. Kalau perangkat terputus, sambungkan lagi; pesan akan diproses setelah perangkat siap.
4. Kalau lebih dari 15 menit, hubungi admin.

### Pesan FAILED

Lihat kode error pada detail pesan.

| Kode | Arti | Perbaikan |
| --- | --- | --- |
| `RECIPIENT_NOT_ON_WHATSAPP` | Nomor tidak terdaftar di WhatsApp | Periksa nomor |
| `INVALID_RECIPIENT` | Format nomor salah | Gunakan `08...`, `62...`, atau `+62...` |
| `SESSION_NOT_CONNECTED` | Perangkat tidak terhubung | Sambungkan perangkat |
| `SESSION_LOGGED_OUT` | Sesi berakhir | Pindai QR ulang |
| `QUOTA_EXCEEDED` | Kuota pesan atau penyimpanan media habis | Lihat pesan errornya: kalau tentang media, hapus media tidak terpakai atau naik paket; kalau tentang pesan, tunggu periode baru atau naik paket |
| `ENTITLEMENT_DENIED` | Paket tidak aktif / fitur tidak tersedia | Selesaikan pembayaran |
| `MEDIA_TOO_LARGE` | Media melebihi batas | Kecilkan file |
| `RATE_LIMITED` | Terlalu cepat | Beri jeda, coba lagi |

### Pesan SENT tetapi tidak diterima

`SENT` berarti WhatsApp menerima perintah, bukan berarti pesan sampai. Periksa:

1. Status berikutnya (`DELIVERED` atau `READ`).
2. Nomor penerima benar.
3. Penerima tidak memblokir nomor Anda.
4. Penerima tidak memakai WhatsApp versi modifikasi.
5. Pesan tidak mengandung link yang diblokir.

### Arti status pesan, dalam bahasa sehari-hari

| Status | Artinya |
| --- | --- |
| `QUEUED` | Pesan masih mengantri di PesanPro, belum diserahkan ke WhatsApp. |
| `PROCESSING` | Sedang diproses sekarang. |
| `SENT` | Pesan sudah diserahkan ke WhatsApp. Belum tentu sampai ke HP penerima. |
| `DELIVERED` | Pesan sudah **sampai di HP penerima** (ada centang dua). Penerima belum tentu melihatnya — bisa juga HP sedang mati atau notifikasi belum dibuka. |
| `READ` | Penerima **sudah membuka pesan itu** di WhatsApp (centang dua biru). |
| `FAILED` | Gagal terkirim. Periksa kode error pada baris tersebut. |
| `CANCELLED` | Dibatalkan sebelum sempat dikirim. |

Penting untuk operator: `READ` hanya berarti pesan dibuka di aplikasi WhatsApp, bukan berarti permintaan pelanggan sudah ditangani manusia. Pesan yang tidak pernah dibuka penerimanya akan berhenti di `DELIVERED` — itu bukan gagal kirim.

### Pesan terkirim dua kali

Penyebab umum:

- Request API dikirim ulang tanpa `Idempotency-Key` yang sama.
- Integrasi membuat key baru setiap retry.
- Dua sistem mengirim pesan yang sama.

Perbaikan: gunakan key stabil, misalnya `order-1042-notify`, dan pakai key yang sama saat retry.

---

## Kuota dan paket

### Quota exceeded padahal baru kirim sedikit

Periksa:

1. **Tagihan** → kartu **Pemakaian periode ini** untuk melihat angka terpakai.
2. Broadcast besar yang baru dijalankan.
3. Pesan terjadwal yang dieksekusi bersamaan.
4. Retry yang mengirim ulang pesan gagal.

Kuota dihitung per periode langganan, bukan per tanggal kalender. Periode dimulai dari tanggal aktivasi paket.

### Fitur terkunci padahal paket aktif

1. Pastikan status paket `ACTIVE`, bukan `GRACE_PERIOD` atau `EXPIRED`.
2. Periksa apakah fitur termasuk paket di halaman **Tagihan** di dashboard (daftar hak paket dan kuota tampil di sana).
3. Kalau baru upgrade, tunggu beberapa detik lalu muat ulang.
4. Kalau memakai API, pastikan scope API key mencakup fitur tersebut.

### Apa yang terjadi kalau paket kedaluwarsa?

- Status menjadi `GRACE_PERIOD` (masa tenggang) bila dikonfigurasi.
- Selama grace period, akses baca dan API observability tetap ada, tetapi pengiriman baru, broadcast, jadwal, auto-reply, webhook, dan upload dibekukan.
- Setelah grace period, status menjadi `EXPIRED` dan pengiriman berhenti.

Perpanjang dari **Tagihan** sebelum masa tenggang habis.

---

## Media

### Upload gagal 413

File melebihi batas jenis filenya atau batas server.

1. Periksa batas jenis file: gambar 100 MB, video 64 MB, audio 100 MB, dokumen 500 MB — sama untuk semua paket.
2. Kecilkan file.
3. Untuk video, kompres ke bawah 64 MB (batas milik WhatsApp; pesan errornya menyebut WhatsApp).
4. Kalau memakai Nginx, pastikan `client_max_body_size` cukup besar (misalnya `505m` untuk dokumen 500 MB).

### Upload gagal 415

Format tidak didukung. Gunakan JPEG/PNG/WebP, MP4, MP3/OGG/M4A/WAV, PDF/DOCX/XLSX/PPTX/TXT.

### Upload berhasil, tetapi kirim media gagal

1. Ulangi cek batas: server menerima video sampai 64 MB, tetapi WhatsApp bisa menolak lebih awal. Kecilkan file atau kirim sebagai dokumen.
2. Periksa tipe media sesuai field URL.
3. Pastikan `mediaId` milik tenant Anda.
4. Coba kirim sebagai dokumen kalau gambar/video gagal.

### Media hilang setelah 24 jam

Retensi default media adalah 24 jam sejak diunggah. Kalau masih dibutuhkan, unduh atau upload ulang. Media yang dipakai workflow aktif dilindungi sampai workflow selesai.

---

## Broadcast

### Broadcast berhenti di tengah

Penyebab umum:

- Perangkat terputus.
- Kuota pesan habis.
- Terlalu banyak penerima tidak valid.
- Broadcast dijeda manual.

Perbaikan:

1. Buka detail broadcast.
2. Periksa status dan error.
3. Sambungkan perangkat.
4. Klik **Resume** kalau status `PAUSED`.
5. Perbaiki daftar penerima kalau banyak yang gagal.

### Banyak penerima dilewati

| Alasan | Arti |
| --- | --- |
| `RECIPIENT_SUPPRESSED` | Nomor ada di suppression |
| `OPT_IN_REQUIRED` | Kontak belum opt-in |
| `INVALID_RECIPIENT` | Nomor tidak valid |
| `DUPLICATE_RECIPIENT` | Nomor ganda |

Perbaiki daftar sebelum mengirim ulang.

### CSV ditolak

- Ukuran > 2 MB.
- Lebih dari 20 kolom.
- Tidak ada kolom nomor yang dikenali.
- Encoding bukan UTF-8.
- Template memakai variabel yang tidak ada di CSV.

Perbaiki file dan import ulang.

### Broadcast lambat

Broadcast memakai jeda yang Anda tentukan. Untuk 1.000 penerima dengan jeda 10–20 detik, waktu kirim sekitar 2,5–5,5 jam. Ini normal dan disengaja untuk mengurangi risiko diblokir.

---

## Auto-reply

### Auto-reply tidak membalas

Periksa berurutan:

1. Perangkat `CONNECTED`.
2. Aturan `isEnabled = true`.
3. Kata kunci cocok. Ingat: `EXACT` harus sama persis (tanpa membedakan huruf besar/kecil).
4. `triggerType` sesuai: `PRIVATE` hanya untuk chat pribadi, `GROUP` hanya grup.
5. Jadwal aktif (hari dan jam).
6. Cooldown belum aktif.
7. Rate limit kontak belum tercapai.
8. Chain depth belum tercapai.
9. Kuota pesan masih ada.
10. Log auto-reply menunjukkan alasan.

### Auto-reply membalas terlalu sering

Naikkan `cooldownSeconds`, turunkan `rateLimitCount`, atau turunkan `maxChainDepth`.

### Regex ditolak

PesanPro membatasi regex untuk keamanan. Yang tidak boleh:

- Lookaround `(?=...)`
- Named group `(?<...>...)`
- Backreference `\1`
- Group `(...)`
- Alternasi `|`
- `*` dan `+`
- Rentang `{2,}` atau `{2,5}`

Gunakan pola sederhana seperti `^INV-[0-9]{4}$`.

### Aturan bentrok

Dua aturan dengan kata kunci, jenis, dan prioritas sama. Ubah prioritas salah satunya. Aturan dengan prioritas lebih besar menang; kalau sama, aturan yang lebih lama menang.

### Balasan keluar di luar jam kerja (atau tidak keluar di luar jam kerja)

Jadwal aturan dihitung dengan `Timezone` aturan, bukan jam perangkat. Periksa:

1. `Hari aktif ISO` dan `Mulai`/`Selesai` pada aturan.
2. `Timezone` sudah benar (misalnya `Asia/Jakarta`, bukan UTC).
3. Jadwal yang melewati tengah malam (mis. `22:00`–`02:00`) memang didukung; jadwal kosong berarti aktif sepanjang hari.

Di luar jadwal, pesan masuk dicatat di log dengan alasan `OUTSIDE_SCHEDULE` dan tidak dibalas aturan itu. Kalau Anda ingin tetap membalas di luar jam kerja, buat aturan terpisah dengan jadwal malam atau aturan Fallback dengan jadwal malam.

### Fallback jalan padahal seharusnya tidak

Aturan `Fallback` hanya dipakai kalau **tidak ada aturan biasa yang cocok**. Kalau fallback terpicu padahal ada aturan lain yang seharusnya cocok:

1. Cek kata kunci aturan biasa — mungkin `Match type`-nya terlalu ketat (mis. `Exact` padahal pelanggan menulis tambahan).
2. Cek `Audience` — aturan `Group` tidak akan cocok untuk chat pribadi, dan sebaliknya (`AUDIENCE_MISMATCH` di log).
3. Cek jadwal aturan biasa — kalau semua aturan biasa di luar jadwal, fallback (yang aktif) yang jalan.

### Sapaan (welcome message) terkirim dua kali

Welcome message perangkat didesain maksimal satu kali per kontak; penandanya tersimpan di data kontak dan tidak ikut terhapus saat pesan lama dibersihkan. Kalau kontak tampak menerima sapaan dua kali, kemungkinan yang terjadi adalah dua hal berbeda: welcome message perangkat **dan** aturan auto-reply sapaan buatan Anda sendiri. Solusinya: matikan salah satu, atau ubah isi salah satunya.

### Sapaan tidak terkirim sama sekali

Kemungkinan penyebab (sesuai kode):

1. Kontak sudah pernah menerima sapaan sebelumnya — penanda satu-kali-per-kontak sudah terisi. Sapaan tidak akan dikirim ulang ke kontak yang sama.
2. Pesan berasal dari grup atau status — sapaan hanya untuk chat pribadi.
3. Pesan dikirim oleh nomor Anda sendiri — sapaan hanya untuk pesan masuk.
4. Isi welcome message pada pengaturan perangkat kosong — sapaan tidak akan dikirim.

Cara mengisi isi welcome message **tidak ditemukan di kode yang diperiksa**; lihat catatan di [03 — Auto-reply](03-auto-reply.md).

### Batas aturan tercapai

Jumlah aturan dibatasi paket: Starter 10, Bisnis 50, Pro tanpa batas. Kalau tercapai, muncul `AUTOREPLY_RULE_LIMIT_REACHED`. Hapus aturan yang tidak dipakai (tombol **Hapus** di kartu aturan) atau naik paket.

---

## Webhook

### Webhook tidak masuk

1. Periksa URL bisa diakses publik.
2. Pastikan HTTPS valid.
3. Periksa event yang dipilih.
4. Periksa delivery history di dashboard.
5. Pastikan server membalas `2xx`.
6. Pastikan tidak memblokir IP/User-Agent PesanPro.

### Signature tidak valid

1. Gunakan **raw body**, bukan JSON hasil parse ulang.
2. Rumus: `HMAC_SHA256(secret, timestamp + "." + eventId + "." + rawBody)`.
3. Timestamp 10 digit detik.
4. Bandingkan tanpa prefix `v1=`.
5. Pastikan secret yang dipakai adalah secret endpoint yang benar.

### Webhook diterima dua kali

Itu bisa terjadi saat retry. Simpan `x-pesanpro-event-id` dan abaikan duplikat selama minimal 10 menit.

### Webhook timeout

Server Anda terlalu lama membalas. Balas `2xx` dulu, proses event secara asinkron.

---

## API

### 401 Unauthorized

- Header `x-api-key` tidak ada.
- Key salah atau sudah dicabut.
- Key kedaluwarsa.
- IP Anda tidak ada di allowlist.

### 403 ENTITLEMENT_DENIED

- Paket belum aktif.
- Fitur tidak termasuk paket.
- Paket dalam grace period dan fitur dibekukan.
- Scope API key tidak mencukupi.

### 422 VALIDATION_ERROR

Baca `error.details`. Contoh penyebab:

- `recipient` kosong atau format salah.
- `text` lebih dari 4.096 karakter.
- `delayMaxMs` lebih kecil dari `delayMinMs`.
- `type` media tidak sesuai field URL.
- `cronExpression` tidak diisi untuk jadwal berulang.

### 429

- Kuota pesan habis (`QUOTA_EXCEEDED`).
- Rate limit per menit (`RATE_LIMITED`).
- Rate limit IP.

Gunakan exponential backoff. Jangan retry agresif.

### 500 INTERNAL_ERROR

Kesalahan server. Retry dengan backoff. Kalau berulang, hubungi admin dengan `requestId`.

---

## Keamanan dan privasi

### Apakah PesanPro menyimpan isi pesan?

Tidak. PesanPro menyimpan metadata pengiriman (status, waktu, penerima, kode error), bukan isi pesan. Webhook `message.received` meneruskan isi pesan secara live ke sistem Anda; sistem Andalah yang menentukan retensinya.

### Apakah nomor saya bisa diblokir WhatsApp?

Bisa, terutama kalau:

- Mengirim massal tanpa izin.
- Mengirim terlalu cepat.
- Pesan identik berulang.
- Banyak penerima melaporkan/block.

PesanPro menyediakan jeda, spintax, opt-in, dan suppression untuk mengurangi risiko, tetapi tidak bisa menjamin nomor tidak diblokir. Gunakan WhatsApp Business dan patuhi kebijakan WhatsApp.

### Siapa yang bisa melihat media saya?

Hanya tenant Anda. Media disimpan privat dan tidak bisa diakses tenant lain. Admin platform dapat mengakses untuk keperluan operasional dan dukungan.

### Bagaimana cara menghapus data?

- Hapus media dari dashboard/API.
- Hapus aturan auto-reply yang tidak dipakai.
- Hubungi admin untuk penghapusan akun dan data terkait.

---

## Kapan harus menghubungi admin

Hubungi admin kalau:

1. Pembayaran tidak aktif setelah 1×24 jam kerja.
2. Perangkat tidak bisa terhubung setelah 3 kali percobaan.
3. Error `500` berulang dengan `requestId` yang sama.
4. Kuota terlihat tidak sesuai padahal penggunaan wajar.
5. Webhook gagal terus padahal server Anda membalas `2xx`.
6. Anda mencurigai kebocoran API key.

Sertakan:

- Email akun.
- Waktu kejadian (zona waktu).
- `requestId` atau ID pesan.
- Tangkapan layar.
- Langkah yang sudah dicoba.

## Cara menghubungi admin

Buka menu **Bantuan** di dashboard. Halaman itu menampilkan tombol **Chat lewat WhatsApp** ke nomor yang diatur superadmin.

Kalau tombolnya tidak muncul, admin belum mengisi nomor bantuan. Sampaikan kendala lewat email yang dipakai saat mendaftar, atau minta admin mengisi **Settings → Support contact**.
