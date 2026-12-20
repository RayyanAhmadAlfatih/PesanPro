# 05 — API untuk developer

PesanPro menyediakan REST API untuk mengirim pesan WhatsApp, broadcast, jadwal, media, balasan otomatis, dan suppression dari aplikasi Anda sendiri. Halaman ini cukup untuk integrasi dari nol sampai pesan pertama terkirim dan statusnya terbaca, tanpa perlu bertanya ke admin.

Base URL semua endpoint di halaman ini:

```text
https://wagateway.kingofcoding.my.id/api/v1
```

> **API ini server-to-server.** Panggil dari backend, worker, atau script Anda. Jangan pernah menaruh API key di browser, aplikasi mobile, atau repositori publik — siapa pun yang melihat key itu bisa mengirim pesan atas nama perangkat Anda. API juga tidak membuka CORS untuk browser, jadi panggilan dari JavaScript di halaman web memang akan gagal.

## Mulai cepat 5 menit

1. Masuk dashboard PesanPro, sambungkan perangkat WhatsApp sampai statusnya **Connected**. Catat `sessionId` perangkat itu (terlihat di halaman Perangkat).
2. Buka menu **Kunci API**, buat key baru. Pilih scope sekecil kebutuhan Anda (untuk kirim pesan saja: `message:send` dan `message:read`). Secret key hanya ditampilkan **sekali** — simpan di environment variable server Anda, misalnya `PESANPRO_API_KEY`.
3. Kirim pesan teks pertama:

```bash
curl -X POST "https://wagateway.kingofcoding.my.id/api/v1/messages/text" \
  -H "x-api-key: $PESANPRO_API_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: tes-pertama-0001" \
  -d '{
    "sessionId": "cs-utama",
    "recipient": "628123456789",
    "text": "Halo, ini pesan tes dari API PesanPro."
  }'
```

Respons `202 Accepted` berarti pesan masuk antrean pengiriman:

```json
{
  "requestId": "c1f2e3d4-0000-4000-8000-000000000000",
  "data": {
    "id": "cmx0000000000000000000000",
    "status": "QUEUED",
    "type": "TEXT",
    "recipient": "628123456789@s.whatsapp.net",
    "whatsappMessageId": null,
    "attempts": 0,
    "maxAttempts": 5,
    "error": null,
    "availableAt": "2026-12-16T01:30:00.000Z",
    "sentAt": null,
    "deliveredAt": null,
    "readAt": null,
    "failedAt": null,
    "cancelledAt": null,
    "createdAt": "2026-12-16T01:30:00.000Z",
    "updatedAt": "2026-12-16T01:30:00.000Z"
  },
  "meta": { "idempotent": false }
}
```

4. Cek statusnya memakai `data.id` dari respons di atas:

```bash
curl "https://wagateway.kingofcoding.my.id/api/v1/messages/cmx0000000000000000000000" \
  -H "x-api-key: $PESANPRO_API_KEY"
```

Status bergerak `QUEUED` → `PROCESSING` → `SENT` → `DELIVERED` → `READ`, atau berhenti di `FAILED`/`CANCELLED` dengan rincian di field `error`. Untuk pemberitahuan real-time tanpa polling, pakai webhook ([06 — Webhook](06-webhook.md)).

Selesai. Sisanya di halaman ini adalah rincian tiap kebutuhan.

## Autentikasi dan scope

Setiap request memakai header `x-api-key`. Jangan memakai `Authorization: Bearer` untuk API key — header itu khusus token integrasi plugin form (`ppint_...`, lihat [07 — Integrasi tanpa kode](07-integrasi-tanpa-kode.md)).

```http
x-api-key: wag_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

Key bisa dibatasi scope, IP allowlist, dan tanggal kedaluwarsa. Buat key terpisah per aplikasi supaya satu key bocor tidak membuka semuanya, dan cabut key lama setelah rotasi.

| Scope | Memberi akses ke |
| --- | --- |
| `device:read` | Daftar dan detail perangkat |
| `device:write` | Buat, start, stop, restart, logout perangkat, dan ambil QR pairing |
| `message:read` | Daftar dan detail pesan |
| `message:send` | Kirim teks/media, batalkan, hapus, retry pesan |
| `media:read` | Daftar dan metadata media |
| `media:write` | Upload, impor, hapus media |
| `schedule:read` | Daftar dan detail jadwal |
| `schedule:write` | Buat, ubah, hapus jadwal |
| `broadcast:read` | Daftar/detail broadcast dan suppression |
| `broadcast:write` | Buat, pause, resume, batalkan broadcast; kelola suppression |
| `autoreply:read` | Daftar aturan dan log balasan otomatis |
| `autoreply:write` | Buat, ubah, hapus, toggle, preview aturan |
| `webhook:read` | Daftar webhook dan token integrasi |
| `webhook:write` | Buat, ubah, tes, rotasi secret webhook; buat/cabut token integrasi |

Aturan penolakan:

- Key tidak ada, salah, kedaluwarsa, dicabut, atau IP tidak diizinkan → `401` dengan `code: "INVALID_API_KEY"`.
- Scope kurang, atau path tidak dikenal gerbang API → `403` dengan `code: "SCOPE_FORBIDDEN"`. Salah ketik nama endpoint terlihat seperti masalah izin, jadi periksa penulisan path dulu sebelum menyalahkan scope.
- Request yang membawa `x-api-key` tidak pernah jatuh memakai cookie sesi dashboard. Model lengkapnya di [11 — Model autentikasi API](11-model-autentikasi-api.md).

## Bentuk respons

Sukses:

```json
{ "requestId": "...", "data": { } }
```

Sukses daftar dengan pagination memakai `meta.nextCursor`; kirim nilai itu sebagai query `cursor` untuk halaman berikutnya. `nextCursor: null` berarti sudah habis.

Error dari endpoint `/api/v1/*`:

```json
{
  "requestId": "...",
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [{ "path": "recipient", "message": "Required" }]
  }
}
```

Error dari gerbang API (key, scope, rate limit, kuota API) bentuknya lebih ringkas:

```json
{ "error": "Developer API rate limit exceeded", "code": "RATE_LIMITED" }
```

Simpan `requestId` (juga dikirim sebagai header `x-request-id`) di log aplikasi Anda. Anda boleh mengirim `x-request-id` sendiri, 1–100 karakter huruf, angka, titik, garis bawah, titik dua, atau garis hubung.

## Idempotency-Key: wajib untuk kirim

Endpoint kirim teks, kirim media, dan buat broadcast **wajib** membawa header `Idempotency-Key`. Tanpa header itu, atau formatnya salah, request ditolak `422 INVALID_IDEMPOTENCY_KEY`.

- Panjang 8–128 karakter: huruf, angka, titik, garis bawah, titik dua, garis hubung.
- Pakai ID bisnis yang stabil, misalnya `order-1042-notify`. Satu key untuk satu maksud kirim.
- Request ulang dengan key dan isi yang sama mengembalikan pekerjaan lama (`200` dengan `meta.idempotent: true`), bukan mengirim dua kali. Ini yang membuat retry jaringan aman.
- Key yang sama dengan isi berbeda ditolak `409 IDEMPOTENCY_CONFLICT`.
- Jangan membuat key acak baru saat retry — itu mengalahkan gunanya.

Endpoint lain (jadwal, balasan otomatis, media, suppression) tidak mewajibkan header ini, jadi jangan retry buta di sana: periksa dulu apakah data sudah terbentuk.

## Format nomor penerima

Nomor dinormalkan otomatis:

| Anda kirim | Disimpan sebagai |
| --- | --- |
| `08123456789` | `628123456789@s.whatsapp.net` |
| `+62 812-3456-789` | `628123456789@s.whatsapp.net` |
| `628123456789` | `628123456789@s.whatsapp.net` |
| `120363012345678901@g.us` | tetap (grup) |

Nomor telepon 7–20 digit. JID grup (`@g.us`), LID (`@lid`), dan channel (`@newsletter`) diterima apa adanya. Format lain ditolak `422 INVALID_RECIPIENT`. Untuk integrasi biasa, kirim ke nomor pribadi saja.

## Endpoint per kebutuhan

Semua path di bawah relatif terhadap `https://wagateway.kingofcoding.my.id`. Body JSON tidak boleh membawa field di luar skema — field asing ditolak `422 VALIDATION_ERROR`.

### Kirim pesan teks

`POST /api/v1/messages/text` — scope `message:send`, wajib `Idempotency-Key`.

| Field | Wajib | Aturan |
| --- | --- | --- |
| `sessionId` | ya | ID perangkat pengirim |
| `recipient` | ya | Nomor atau JID, lihat format di atas |
| `text` | ya | 1–4.096 karakter |

Contoh dan responsnya ada di Mulai cepat. Respons baru `202`, pengiriman ulang idempotent `200`.

### Kirim media

Ada dua jalan. Jalan yang disarankan: upload dulu, lalu kirim memakai `mediaId`. Jalan cepat: kirim dari URL publik.

Upload file (multipart, field file bernama `file`, `sessionId` opsional):

```bash
curl -X POST "https://wagateway.kingofcoding.my.id/api/v1/media" \
  -H "x-api-key: $PESANPRO_API_KEY" \
  -F "file=@invoice-1042.pdf" \
  -F "sessionId=cs-utama"
```

Respons `201` berisi `data.id` (mediaId), `mimeType`, `mediaType`, `sizeBytes` (string), dan `expiresAt`. Media yang tidak terpakai terhapus otomatis; batas ukuran per jenis ada di [04 — Media dan batas upload](04-media-dan-limit-upload.md).

Lalu kirim:

```bash
curl -X POST "https://wagateway.kingofcoding.my.id/api/v1/messages/media" \
  -H "x-api-key: $PESANPRO_API_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: invoice-1042-pdf" \
  -d '{
    "sessionId": "cs-utama",
    "recipient": "628123456789",
    "type": "DOCUMENT",
    "mediaId": "cmx0000000000000000000001",
    "caption": "Invoice #1042",
    "fileName": "invoice-1042.pdf",
    "mimeType": "application/pdf"
  }'
```

`POST /api/v1/messages/media` — scope `message:send`, wajib `Idempotency-Key`.

| Field | Wajib | Aturan |
| --- | --- | --- |
| `sessionId`, `recipient` | ya | Sama seperti kirim teks |
| `type` | ya | `IMAGE`, `VIDEO`, `AUDIO`, atau `DOCUMENT` |
| `mediaId` | salah satu | Dari upload/impor media |
| `imageUrl` / `videoUrl` / `audioUrl` / `documentUrl` | salah satu | URL publik; field harus cocok dengan `type` |
| `caption` | tidak | Maksimal 4.096 karakter |
| `fileName`, `mimeType` | tidak | Nama dan tipe file yang ditampilkan penerima |

Tepat satu sumber media: `mediaId` **atau** satu URL yang cocok dengan `type`. Dua-duanya, atau URL tidak cocok jenisnya, ditolak `422`. Media dari URL diunduh server saat pengiriman; pakai URL kecil dan stabil, dan untuk file besar pakai jalur upload.

Impor media dari URL tanpa langsung mengirim:

```bash
curl -X POST "https://wagateway.kingofcoding.my.id/api/v1/media/import" \
  -H "x-api-key: $PESANPRO_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{ "url": "https://toko.example.com/invoice-1042.pdf", "sessionId": "cs-utama" }'
```

### Cek status, daftar, batalkan, retry pesan

| Method dan path | Scope | Keterangan |
| --- | --- | --- |
| `GET /api/v1/messages/{id}` | `message:read` | Detail satu pesan dan status terakhir |
| `GET /api/v1/messages?status=FAILED&limit=25&cursor=...` | `message:read` | Daftar pesan; `status` opsional, `limit` bawaan 25 |
| `DELETE /api/v1/messages/{id}` | `message:send` | Batalkan pesan `QUEUED` |
| `DELETE /api/v1/messages/{id}?mode=delete` | `message:send` | Hapus permanen riwayat pesan yang sudah selesai |
| `POST /api/v1/messages/{id}/retry` | `message:send` | Kirim ulang pesan `FAILED` |

Pesan `PROCESSING` tidak bisa dibatalkan atau dihapus; penolakan state memakai `409 INVALID_JOB_STATE`. Setelah riwayat dihapus dengan `mode=delete`, `Idempotency-Key` yang sama bisa dipakai lagi dan akan membuat pengiriman baru.

### Broadcast

`POST /api/v1/broadcasts` — scope `broadcast:write`, wajib `Idempotency-Key`.

```bash
curl -X POST "https://wagateway.kingofcoding.my.id/api/v1/broadcasts" \
  -H "x-api-key: $PESANPRO_API_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: promo-desember-2026" \
  -d '{
    "sessionId": "cs-utama",
    "name": "Promo Desember",
    "recipients": ["628123456789", "628987654321"],
    "message": "Halo, promo Desember sudah dimulai.",
    "delayMinMs": 20000,
    "delayMaxMs": 30000
  }'
```

| Field | Wajib | Aturan |
| --- | --- | --- |
| `sessionId` | ya | Perangkat pengirim |
| `name` | tidak | 2–100 karakter |
| `recipients` | salah satu | Array nomor, 1–5.000 |
| `recipientData` | salah satu | Array `{ "recipient": "...", "variables": { "nama": "Ayu" } }` untuk pesan personal; maksimal 20 variabel per penerima |
| `message` | ya | 1–4.096 karakter; boleh memakai variabel dan spintax |
| `mediaId` | tidak | Lampiran dari upload media |
| `delayMinMs` / `delayMaxMs` | tidak | Jeda acak antar penerima dalam milidetik; bawaan 10.000–20.000, minimum 2.000. Pakai 20.000–30.000 supaya nomor tidak terlihat seperti spam |
| `requireOptIn` | tidak | `true` berarti hanya penerima yang opt-in yang dikirimi |

Respons baru `201`, idempotent `200`. Isi `data` antara lain `id`, `status` (`QUEUED`, `RUNNING`, `PAUSED`, `COMPLETED`, `CANCELLED`, `FAILED`), dan `progress` berisi `total`, `enqueued`, `failed`, `skipped`, `cancelled`, `pending`, `percent`. Status `COMPLETED` berarti semua penerima sudah masuk antrean kirim; status per penerima ada di `data.recipients` pada detail broadcast.

| Method dan path | Scope | Keterangan |
| --- | --- | --- |
| `GET /api/v1/broadcasts?sessionId=cs-utama` | `broadcast:read` | Daftar broadcast perangkat; `sessionId` wajib |
| `GET /api/v1/broadcasts/{id}` | `broadcast:read` | Detail + progres + penerima |
| `POST /api/v1/broadcasts/{id}/pause` | `broadcast:write` | Jeda |
| `POST /api/v1/broadcasts/{id}/resume` | `broadcast:write` | Lanjutkan |
| `DELETE /api/v1/broadcasts/{id}` | `broadcast:write` | Batalkan broadcast aktif |
| `DELETE /api/v1/broadcasts/{id}?mode=delete` | `broadcast:write` | Hapus riwayat `COMPLETED`/`CANCELLED` |
| `POST /api/v1/broadcasts/recipients/import` | `broadcast:write` | Impor penerima dari CSV |
| `POST /api/v1/broadcasts/spintax/preview` | `broadcast:write` | Pratinjau variasi spintax, body `{ "message": "...", "count": 5 }` |

Kuota pesan dipotong sejumlah penerima yang dikirimi; nomor duplikat dalam satu broadcast hanya dikirimi sekali. Panduan operasional broadcast ada di [02 — Broadcast](02-broadcast.md).

### Jadwal kirim

`POST /api/v1/schedules` — scope `schedule:write`.

```bash
curl -X POST "https://wagateway.kingofcoding.my.id/api/v1/schedules" \
  -H "x-api-key: $PESANPRO_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "sessionId": "cs-utama",
    "recipient": "628123456789",
    "text": "Pengingat: besok toko tutup pukul 12.00.",
    "localDateTime": "2026-12-17T08:00:00",
    "timezone": "Asia/Jakarta",
    "kind": "ONE_TIME",
    "missedRunPolicy": "SEND_LATE",
    "misfireGraceSeconds": 300
  }'
```

Wajib `sessionId`, `recipient`, `localDateTime` (format `YYYY-MM-DDTHH:mm:ss`, jam lokal), `timezone` (nama IANA seperti `Asia/Jakarta`), dan salah satu dari `text` atau `mediaId`. Untuk berulang pakai `"kind": "RECURRING"` plus `cronExpression` 5 field, misalnya `0 8 * * 1-5` untuk Senin–Jumat 08.00. `missedRunPolicy`: `SEND_LATE` (kirim terlambat), `SKIP` (lewati), `CANCEL` (batalkan jadwal) bila server sempat mati.

| Method dan path | Scope | Keterangan |
| --- | --- | --- |
| `GET /api/v1/schedules?sessionId=cs-utama` | `schedule:read` | Daftar jadwal |
| `GET /api/v1/schedules/{id}?sessionId=cs-utama` | `schedule:read` | Detail; query `sessionId` wajib |
| `PUT /api/v1/schedules/{id}` | `schedule:write` | Ubah; `sessionId` ada di body |
| `DELETE /api/v1/schedules/{id}?sessionId=cs-utama` | `schedule:write` | Hapus; query `sessionId` wajib |

### Balasan otomatis

`POST /api/v1/autoreplies` — scope `autoreply:write`.

```bash
curl -X POST "https://wagateway.kingofcoding.my.id/api/v1/autoreplies" \
  -H "x-api-key: $PESANPRO_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "sessionId": "cs-utama",
    "name": "Harga",
    "keyword": "harga",
    "matchType": "CONTAINS",
    "response": "Daftar harga: https://toko.example.com/harga",
    "triggerType": "PRIVATE",
    "priority": 150,
    "timezone": "Asia/Jakarta",
    "isEnabled": true
  }'
```

`matchType`: `EXACT`, `CONTAINS`, `STARTS_WITH`, `REGEX`, atau `FALLBACK` (keyword harus kosong, membalas pesan yang tidak kena aturan lain). Wajib salah satu dari `response` atau `mediaId`. `triggerType` bawaan `ALL` — aturan itu juga membalas di grup; untuk chat pribadi saja pakai `PRIVATE`. Field opsional lain: `activeDays` (1–7), `activeStartTime`/`activeEndTime` (`HH:mm`, harus sepasang), `cooldownSeconds`, `rateLimitCount`, `rateLimitWindowSeconds`, `maxChainDepth`.

| Method dan path | Scope | Keterangan |
| --- | --- | --- |
| `GET /api/v1/autoreplies?sessionId=cs-utama` | `autoreply:read` | Daftar aturan |
| `PUT /api/v1/autoreplies/{id}` | `autoreply:write` | Ubah aturan; `sessionId` di body |
| `DELETE /api/v1/autoreplies/{id}?sessionId=cs-utama` | `autoreply:write` | Hapus; query `sessionId` wajib |
| `POST /api/v1/autoreplies/{id}/toggle` | `autoreply:write` | Body `{ "sessionId": "cs-utama", "isEnabled": false }` |
| `POST /api/v1/autoreplies/preview` | `autoreply:write` | Uji tanpa kirim; body `{ "sessionId": "cs-utama", "text": "harga dong", "isGroup": false }` |
| `GET /api/v1/autoreplies/logs?sessionId=cs-utama` | `autoreply:read` | Log pemicu |

Panduan perilakunya ada di [03 — Auto-reply](03-auto-reply.md).

### Suppression (daftar jangan kirim)

Nomor di suppression tidak akan dikirimi broadcast.

```bash
curl -X POST "https://wagateway.kingofcoding.my.id/api/v1/suppressions" \
  -H "x-api-key: $PESANPRO_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{ "recipient": "628123456789", "reason": "MANUAL" }'
```

`GET /api/v1/suppressions` (scope `broadcast:read`) untuk daftar, `DELETE /api/v1/suppressions/{recipient}` (scope `broadcast:write`) untuk menghapus. `reason` hanya `MANUAL` atau `ADMIN`.

### Media: daftar, metadata, hapus

| Method dan path | Scope | Keterangan |
| --- | --- | --- |
| `GET /api/v1/media?limit=50` | `media:read` | Daftar media Anda |
| `GET /api/v1/media/{id}?metadata=1` | `media:read` | Metadata satu media |
| `DELETE /api/v1/media/{id}` | `media:write` | Hapus media |

### Perangkat, webhook, token integrasi

Endpoint ini di luar `/api/v1`, tetapi memakai API key dan scope yang sama:

| Method dan path | Scope | Keterangan |
| --- | --- | --- |
| `GET /api/sessions` | `device:read` | Daftar perangkat |
| `POST /api/sessions` | `device:write` | Buat perangkat |
| `GET /api/sessions/{sessionId}` | `device:read` | Detail perangkat |
| `GET /api/sessions/{sessionId}/qr` | `device:write` | QR / pairing code — ini kredensial, karena itu butuh scope tulis |
| `POST /api/sessions/{sessionId}/start` (juga `stop`, `restart`, `logout`) | `device:write` | Kendali perangkat |
| `GET/POST /api/webhooks/{sessionId}` | `webhook:read` / `webhook:write` | Daftar / buat webhook |
| `PUT/DELETE /api/webhooks/{sessionId}/{id}` | `webhook:write` | Ubah / hapus webhook |
| `POST /api/webhooks/{sessionId}/{id}/test` | `webhook:write` | Kirim event uji |
| `GET /api/webhooks/{sessionId}/{id}/logs` | `webhook:read` | Log pengiriman |
| `POST /api/webhooks/{sessionId}/{id}/rotate-secret` | `webhook:write` | Rotasi signing secret |
| `POST /api/webhooks/{sessionId}/{id}/deliveries/{deliveryId}/replay` | `webhook:write` | Kirim ulang delivery gagal |
| `POST /api/v1/integration-tokens` | `webhook:write` | Buat token plugin form |
| `GET /api/v1/integration-tokens` | `webhook:read` | Daftar token |
| `DELETE /api/v1/integration-tokens/{id}` | `webhook:write` | Cabut token |

Payload event, verifikasi signature, dan retry webhook dijelaskan di [06 — Webhook](06-webhook.md). Token integrasi untuk plugin WordPress/CF7/WooCommerce/Elementor/Google Forms dijelaskan di [07 — Integrasi tanpa kode](07-integrasi-tanpa-kode.md).

## Rate limit dan kuota

Ada tiga batas berbeda. Ketiganya per tenant (per akun), bukan per API key — membuat key tambahan tidak menaikkan batas.

| Paket | Request API per menit | Kuota request API per bulan | Maksimal API key |
| --- | ---: | ---: | ---: |
| Trial | 15 | 5.000 | 2 |
| Starter | 30 | tanpa batas bulanan | 2 |
| Bisnis | 60 | tanpa batas bulanan | 5 |
| Pro | 150 | tanpa batas bulanan | 10 |

- Melewati request per menit → `429` dengan `code: "RATE_LIMITED"`. Respons sukses dan 429 membawa header `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset` (detik), dan `Retry-After` saat kena limit. Hormati `Retry-After`, lalu backoff.
- Melewati kuota request bulanan trial → `429` dengan `code: "QUOTA_EXCEEDED"`.
- Kuota pesan paket adalah batas terpisah: setiap pesan terkirim dan setiap penerima broadcast memotong kuota pesan. Kuota pesan habis → `429 QUOTA_EXCEEDED` dengan `details.feature` menunjukkan fitur yang habis.
- Fitur yang tidak termasuk paket, atau langganan tidak aktif → `403 ENTITLEMENT_DENIED`.

Retry yang benar: ulangi hanya error sementara (`429`, `500`, timeout jaringan) dengan backoff 1, 2, 4, 8 detik dan `Idempotency-Key` yang sama. Jangan retry `400`, `401`, `403`, `409`, `422` — perbaiki request-nya dulu.

## Error umum

| HTTP | Code | Arti | Yang Anda lakukan |
| --- | --- | --- | --- |
| 400 | `INVALID_MULTIPART_BODY` | Body upload rusak | Perbaiki form multipart |
| 401 | `INVALID_API_KEY` | Key salah/kedaluwarsa/dicabut/IP ditolak | Periksa header `x-api-key` dan status key di dashboard |
| 401 | `UNAUTHORIZED` | Request sampai endpoint tanpa autentikasi | Kirim `x-api-key` |
| 403 | `SCOPE_FORBIDDEN` | Scope kurang atau path salah ketik | Tambah scope key, atau perbaiki path |
| 403 | `ENTITLEMENT_DENIED` | Paket tidak mencakup fitur / langganan tidak aktif | Aktifkan atau naikkan paket |
| 404 | `SESSION_NOT_FOUND` | `sessionId` tidak ada atau bukan milik Anda | Periksa ID perangkat |
| 404 | `MEDIA_NOT_FOUND` | `mediaId` tidak ada atau bukan milik Anda | Upload ulang media |
| 409 | `IDEMPOTENCY_CONFLICT` | Key sama, isi request berbeda | Pakai key baru untuk maksud baru |
| 409 | `INVALID_JOB_STATE` | State pesan/broadcast tidak mengizinkan aksi itu | Baca status terakhir dulu |
| 413 | `MEDIA_TOO_LARGE` | File melebihi batas jenisnya | Kecilkan file |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | Format file tidak didukung | Konversi file |
| 422 | `VALIDATION_ERROR` | Field salah/kurang/asing | Baca `error.details`, perbaiki field-nya |
| 422 | `INVALID_IDEMPOTENCY_KEY` | Header idempotency tidak ada/format salah | Kirim key 8–128 karakter yang valid |
| 422 | `INVALID_RECIPIENT` | Nomor tidak valid | Perbaiki format nomor |
| 429 | `RATE_LIMITED` | Terlalu banyak request semenit | Tunggu `Retry-After`, backoff |
| 429 | `QUOTA_EXCEEDED` | Kuota API bulanan atau kuota pesan habis | Tunggu periode berikutnya atau naikkan paket |
| 500 | `INTERNAL_ERROR` | Kesalahan server | Retry dengan backoff dan key yang sama; catat `requestId` |

Resource milik tenant lain selalu dijawab `404`, bukan `403`, supaya keberadaannya tidak bocor.

## Contoh Node.js

```js
const BASE_URL = "https://wagateway.kingofcoding.my.id";

async function sendText({ sessionId, recipient, text, idempotencyKey }) {
  const response = await fetch(`${BASE_URL}/api/v1/messages/text`, {
    method: "POST",
    headers: {
      "x-api-key": process.env.PESANPRO_API_KEY,
      "Content-Type": "application/json",
      "Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify({ sessionId, recipient, text }),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(payload?.error?.message ?? payload?.error ?? `HTTP ${response.status}`);
    error.code = payload?.error?.code ?? payload?.code;
    error.status = response.status;
    error.requestId = payload?.requestId;
    throw error;
  }
  return payload.data;
}

const job = await sendText({
  sessionId: "cs-utama",
  recipient: "628123456789",
  text: "Halo Ayu, pesanan #1042 sudah kami terima.",
  idempotencyKey: "order-1042-notify",
});
console.log(job.id, job.status);
```

## Tanya jawab

**Kenapa request saya 403 `SCOPE_FORBIDDEN`, padahal key-nya benar?**
Scope key tidak mencakup endpoint itu, atau path-nya salah ketik. Cek tabel scope di atas; untuk QR pairing misalnya butuh `device:write`, bukan `device:read`.

**Kenapa pesan statusnya `QUEUED` terus?**
Pesan menunggu antrean: perangkat belum Connected, jeda broadcast belum lewat, atau antrean sedang penuh. Cek status perangkat di dashboard dan status pesan lewat `GET /api/v1/messages/{id}`. Jangan kirim ulang dengan key baru — itu membuat pesan ganda.

**Bolehkah memanggil API dari browser supaya cepat?**
Tidak. API key akan terlihat semua pengunjung dan bisa dipakai orang lain mengirim pesan atas nama Anda, dan API memang tidak membuka CORS. Buat endpoint kecil di backend Anda yang memanggil PesanPro.

**Retry saya membuat pesan terkirim dua kali. Kenapa?**
Hampir selalu karena `Idempotency-Key` diganti saat retry. Pakai key yang sama persis untuk maksud kirim yang sama; server mengembalikan pekerjaan lama tanpa mengirim lagi.

**Berapa lama media hasil upload disimpan?**
Media yang tidak terpakai terhapus otomatis (lihat `expiresAt` pada respons upload). Upload dekat waktu kirim, jangan jadikan PesanPro penyimpanan file.

**Bagaimana tahu pesan benar-benar sampai?**
Polling `GET /api/v1/messages/{id}` sampai `DELIVERED`/`READ`, atau terima event webhook `message.status` ([06 — Webhook](06-webhook.md)). `SENT` berarti sudah keluar ke WhatsApp, belum tentu dibaca penerima.

**API key saya bocor. Apa yang dilakukan?**
Cabut key itu di dashboard sekarang juga, buat key baru, ganti di server Anda. Key yang dicabut langsung ditolak `401`.

**Cek server hidup bagaimana?**

```bash
curl "https://wagateway.kingofcoding.my.id/api/health/live"
curl "https://wagateway.kingofcoding.my.id/api/health/ready"
```

`live` berarti proses hidup, `ready` berarti database dan worker siap menerima pekerjaan.
