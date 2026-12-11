# 04 — Media dan batas upload

PesanPro bisa mengirim gambar, video, audio, dan dokumen sebagai lampiran pesan atau balasan auto-reply. Batas ukuran file ditentukan **jenis filenya** dan berlaku sama untuk semua paket.

> **Dua "upload" yang berbeda — jangan tertukar.**
>
> 1. **Upload bukti transfer** — satu gambar kecil (maksimal 5 MB) yang Anda lampirkan di halaman **Tagihan** saat membeli atau memperpanjang paket, supaya admin memverifikasi pembayaran. Pendaftaran akun tidak menagih apa pun, jadi bukti transfer hanya muncul saat membeli. Ini bukan media pesan.
> 2. **Upload media** — file (gambar/video/audio/dokumen) yang diunggah di dashboard untuk dikirim sebagai lampiran pesan atau balasan otomatis. Inilah yang dibahas di panduan ini: batas ukurannya per jenis file, dan filenya langsung ditulis ke disk selagi diunggah.

## Ringkasan batas upload

| Jenis file | Ukuran maksimal | Catatan |
| --- | --- | --- |
| Gambar (JPEG, PNG, WebP) | **100 MB** | |
| Video MP4 | **64 MB** | Batas milik WhatsApp, bukan batas PesanPro |
| Audio | **100 MB** | |
| Dokumen | **500 MB** | |

Batas ini berlaku sama untuk semua paket. Yang membedakan antar paket adalah jumlah pesan, jumlah perangkat, kuota broadcast, dan kuota fitur lain.

Angka di atas adalah batas yang ditegakkan server selagi file diunggah. File lebih besar ditolak lebih awal dengan kode `MEDIA_TOO_LARGE`; khusus video, ditolak dengan `MEDIA_VIDEO_TOO_LARGE` dan pesan yang menyebut batas WhatsApp.

> **Batas platform.** Operator bisa menurunkan semua batas lewat `MAX_UPLOAD_SIZE_MB` (default 500 MB). Nilai efektif per jenis adalah yang **paling kecil** antara batas jenis dan batas platform.

## Format yang didukung

| Jenis | Format | Ekstensi |
| --- | --- | --- |
| Gambar | JPEG, PNG, WebP | `.jpg`, `.jpeg`, `.png`, `.webp` |
| Video | MP4 | `.mp4` |
| Audio | MP3, OGG, M4A, WAV | `.mp3`, `.ogg`, `.m4a`, `.wav` |
| Dokumen | PDF, DOCX, XLSX, PPTX, TXT | `.pdf`, `.docx`, `.xlsx`, `.pptx`, `.txt` |

File divalidasi dari **isi file**, bukan hanya nama atau MIME yang dikirim browser. File yang isinya tidak cocok dengan tipe yang diklaim ditolak dengan `MEDIA_SIGNATURE_MISMATCH`.

## Penyimpanan saat upload

File langsung ditulis ke disk selagi diunggah, jadi memori server tetap stabil walau filenya besar. File disimpan apa adanya — tidak ada konversi atau kompresi otomatis pada media pesan. WhatsApp sendiri mengompres gambar dan video saat mengirim.

## Batas WhatsApp yang perlu Anda tahu

Server menolak video di atas 64 MB sejak awal karena WhatsApp sendiri menolaknya; pesan errornya menyebut WhatsApp, bukan batas PesanPro. Untuk jenis lain, WhatsApp juga punya batas internalnya sendiri — file yang diterima server tetap bisa gagal dikirim kalau WhatsApp menolaknya.

- Video besar: kompres dulu ke bawah 64 MB sebelum upload.
- Dokumen besar sampai 500 MB diterima server; kirim sebagai dokumen, bukan video.

Kalau Anda butuh video lebih kecil, kompres dengan aplikasi video editor atau `ffmpeg`:

```bash
ffmpeg -i input.mp4 -vf "scale=-2:720" -c:v libx264 -crf 28 -preset medium -c:a aac -b:a 96k output.mp4
```

Perintah di atas menurunkan resolusi ke 720p dan mengompres audio. Ukuran biasanya turun 50–80%.

## Upload lewat dashboard

1. Buka halaman yang memakai lampiran: **Kirim Massal**, **Jadwal Kirim**, atau **Balasan Otomatis**.
2. Cari bagian **Media (opsional)** di formulir.
3. Klik **Pilih file**, lalu pilih file. Petunjuk di sebelah tombol menampilkan batas per jenis file.
4. Tunggu sampai nama file muncul; tombolnya berubah menjadi **Ganti**.
5. Kalau file terlalu besar, pesan error muncul sebelum upload dikirim ke server.

Kalau paket belum aktif, tombol **upload media** di dashboard dinonaktifkan dan muncul pesan "Paket Anda belum aktif. Pilih paket di halaman Billing untuk mengunggah media."

## Upload lewat API

### 1. Upload file

```bash
curl -X POST "https://pesanpro.kingofcoding.my.id/api/v1/media" \
  -H "x-api-key: wag_xxxxxxxxxxxxxxxx" \
  -F "file=@katalog.pdf" \
  -F "sessionId=cs-utama"
```

`sessionId` opsional. Kalau diisi, media dikaitkan ke perangkat tersebut. Respons berisi `id` media yang dipakai untuk mengirim pesan.

Contoh respons:

```json
{
  "requestId": "2f1c...",
  "data": {
    "id": "med_01J...",
    "originalName": "katalog.pdf",
    "mimeType": "application/pdf",
    "mediaType": "DOCUMENT",
    "sizeBytes": "842133",
    "status": "ACTIVE",
    "expiresAt": "2026-11-30T08:00:00.000Z"
  }
}
```

### 2. Kirim media

```bash
curl -X POST "https://pesanpro.kingofcoding.my.id/api/v1/messages/media" \
  -H "x-api-key: wag_xxxxxxxxxxxxxxxx" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: kirim-katalog-001" \
  -d '{
    "sessionId": "cs-utama",
    "recipient": "628123456789",
    "type": "DOCUMENT",
    "mediaId": "med_01J...",
    "caption": "Katalog terbaru kami",
    "fileName": "katalog.pdf",
    "mimeType": "application/pdf"
  }'
```

### 3. Kirim dari URL publik

```bash
curl -X POST "https://pesanpro.kingofcoding.my.id/api/v1/messages/media" \
  -H "x-api-key: wag_xxxxxxxxxxxxxxxx" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: kirim-gambar-001" \
  -d '{
    "sessionId": "cs-utama",
    "recipient": "628123456789",
    "type": "IMAGE",
    "imageUrl": "https://cdn.example.com/produk.jpg",
    "caption": "Produk baru"
  }'
```

Aturan URL:

- Harus publik, HTTP/HTTPS.
- Tidak boleh mengarah ke alamat internal/private (SSRF protection).
- Maksimal 2.048 karakter.
- Untuk `type` `IMAGE`, isi `imageUrl`; `VIDEO` → `videoUrl`; `AUDIO` → `audioUrl`; `DOCUMENT` → `documentUrl`.
- Isi **salah satu**: `mediaId` atau URL yang sesuai. Jangan keduanya.

> Untuk file yang ukurannya harus dijamin, gunakan `mediaId` (upload dulu). URL publik diunduh oleh klien WhatsApp, sehingga batas ukuran mengikuti WhatsApp, bukan paket Anda.

### 4. Impor media dari URL

Kalau ingin file dari URL diunduh dan disimpan sebagai media tenant (terkena batas jenis file dan retensi yang sama):

```bash
curl -X POST "https://pesanpro.kingofcoding.my.id/api/v1/media/import" \
  -H "x-api-key: wag_xxxxxxxxxxxxxxxx" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://cdn.example.com/katalog.pdf",
    "sessionId": "cs-utama",
    "fileName": "katalog.pdf"
  }'
```

### 5. Lihat dan hapus media

```bash
# Daftar media
curl "https://pesanpro.kingofcoding.my.id/api/v1/media?limit=50" \
  -H "x-api-key: wag_xxxxxxxxxxxxxxxx"

# Metadata satu media
curl "https://pesanpro.kingofcoding.my.id/api/v1/media/MEDIA_ID?metadata=1" \
  -H "x-api-key: wag_xxxxxxxxxxxxxxxx"

# Hapus media
curl -X DELETE "https://pesanpro.kingofcoding.my.id/api/v1/media/MEDIA_ID" \
  -H "x-api-key: wag_xxxxxxxxxxxxxxxx"
```

Media yang masih dipakai workflow aktif (broadcast berjalan, jadwal aktif, aturan auto-reply) tidak bisa dihapus. Anda akan menerima `MEDIA_IN_USE`.

## Retensi media

- Media disimpan privat, bukan di folder publik.
- Setiap file milik tenant tertentu; tenant lain tidak bisa mengaksesnya.
- Retensi default **24 jam** sejak upload, lalu dihapus otomatis.
- Media milik aturan balasan otomatis bertahan **selama aturannya ada** — termasuk saat aturannya dimatikan.
- Media milik pesan terjadwal bertahan **sampai jadwal kirinya lewat 24 jam**.
- Media yang dipakai workflow aktif (pesan dalam antrean, broadcast berjalan, kampanye) dilindungi sampai workflow selesai.
- Tidak ada kuota penyimpanan yang perlu dipantau; penghapusan berjalan otomatis.

## Ukuran praktis untuk UMKM

| Kebutuhan | Saran |
| --- | --- |
| Foto produk | JPEG/PNG, sisi terpanjang 1.080–1.600 px, biasanya < 1 MB |
| Katalog PDF | Kompres PDF, target < 5 MB |
| Video promo | 720p, 15–30 detik, target < 10 MB |
| Bukti transfer | JPG/PNG, < 2 MB |
| Dokumen invoice | PDF, < 1 MB |

## Error umum

| Kode | Arti | Perbaikan |
| --- | --- | --- |
| `MEDIA_TOO_LARGE` | Melebihi batas jenis file | Kecilkan file |
| `MEDIA_VIDEO_TOO_LARGE` | Video melebihi 64 MB | Kompres video; batasnya milik WhatsApp |
| `UNSUPPORTED_MEDIA_TYPE` | Format tidak didukung | Konversi ke format yang didukung |
| `MEDIA_SIGNATURE_MISMATCH` | Isi file tidak cocok dengan tipe | Simpan ulang dengan format yang benar |
| `EMPTY_MEDIA` | File kosong | Pilih file lain |
| `MEDIA_UPLOAD_BUSY` | Terlalu banyak upload bersamaan | Coba lagi beberapa detik |
| `MEDIA_IN_USE` | Media dipakai workflow aktif | Hentikan workflow dulu |
| `MEDIA_NOT_FOUND` | Media tidak ada atau milik tenant lain | Periksa ID dan kepemilikan |
