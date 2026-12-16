# Webhook: terima kabar dari PesanPro secara otomatis

## Ringkasan

Webhook itu kabar otomatis. Setiap ada kejadian penting, misalnya pesan WhatsApp masuk, PesanPro mengirim data ke alamat server Anda. Server Anda menerima, memeriksa tanda tangannya, lalu membalas cepat.

Halaman ini untuk developer. Kalau Anda hanya memakai dashboard PesanPro, Anda tidak perlu webhook.

Tiga aturan paling penting:

1. Alamat penerima wajib **HTTPS port 443** dan tidak boleh redirect ke domain lain.
2. Selalu periksa **signature** sebelum percaya isi data.
3. Balas **2xx cepat**, lalu proses datanya di antrean server Anda sendiri.

## Langkah membuat webhook

1. Buka dashboard PesanPro, masuk menu **Integrasi**, lalu bagian webhook.
2. Pilih perangkat WhatsApp yang mau dipantau.
3. Isi nama webhook. Nama ini hanya untuk Anda.
4. Isi alamat penerima, contoh `https://server-anda.com/webhooks/pesanpro`.
5. Pilih event yang dibutuhkan. Pilih seperlunya saja. Untuk AI CS, biasanya cukup `message.received`.
6. Simpan, lalu **salin secret sekarang**. Secret hanya ditampilkan sekali. Simpan di environment variable server Anda, contoh nama `PESANPRO_WEBHOOK_SECRET`. Jangan tulis secret di kode dan jangan kirim ke siapa pun.
7. Klik tombol **Test**. Server Anda akan menerima event `test`.
8. Kirim satu pesan WhatsApp sungguhan ke perangkat itu dan pastikan event-nya sampai.

Alamat penerima tidak boleh mengarah ke jaringan dalam, misalnya `localhost`, `127.0.0.1`, IP privat, atau alamat metadata cloud. PesanPro memblokirnya demi keamanan.

## Event yang tersedia

| Event | Artinya |
| --- | --- |
| `message.received` | Ada pesan masuk |
| `message.sent` | Pesan keluar berhasil dikirim |
| `message.status` | Status pesan berubah, misalnya terkirim, diterima, dibaca, atau gagal |
| `connection.update` | Status perangkat berubah, misalnya tersambung atau terputus |
| `group.update` | Info grup berubah |
| `group.participant` | Anggota grup berubah |
| `message.deleted` | Pesan dihapus |
| `message.edited` | Pesan diedit |
| `schedule.status` | Jadwal kirim berubah status |
| `broadcast.status` | Broadcast berubah status |
| `test` | Event uji dari tombol Test |

## Bentuk data yang dikirim

Semua event memakai bentuk luar yang sama. Bagian yang berubah adalah `event` dan isi `data`.

```json
{
  "id": "wh_evt_01J...",
  "event": "message.received",
  "apiVersion": "2026-09-04",
  "createdAt": "2026-10-31T08:00:00.000Z",
  "sessionId": "cs-utama",
  "data": {
    "key": {
      "id": "3EB0...",
      "remoteJid": "628123456789@s.whatsapp.net",
      "fromMe": false,
      "participant": null
    },
    "pushName": "Ayu",
    "messageTimestamp": 1761897600,
    "from": "628123456789@s.whatsapp.net",
    "receiver": "628111111111@s.whatsapp.net",
    "sender": "628123456789@s.whatsapp.net",
    "isGroup": false,
    "chatType": "PERSONAL",
    "type": "TEXT",
    "content": "berapa harga paket B?",
    "caption": null,
    "quoted": null
  }
}
```

Contoh event lain:

Pesan terkirim:

```json
{
  "id": "wh_evt_01J...",
  "event": "message.sent",
  "apiVersion": "2026-09-04",
  "createdAt": "2026-10-31T08:00:02.000Z",
  "sessionId": "cs-utama",
  "data": {
    "jobId": "msg_01J...",
    "key": { "id": "3EB0...", "remoteJid": "628123456789@s.whatsapp.net", "fromMe": true },
    "from": "628111111111@s.whatsapp.net",
    "receiver": "628123456789@s.whatsapp.net",
    "sender": "ME",
    "isGroup": false,
    "chatType": "PERSONAL",
    "type": "TEXT",
    "content": "Halo Ayu",
    "caption": null,
    "quoted": null,
    "timestamp": 1761897602000
  }
}
```

`jobId` hanya ada kalau pesan dikirim lewat antrean PesanPro.

Status pesan:

```json
{
  "id": "wh_evt_01J...",
  "event": "message.status",
  "apiVersion": "2026-09-04",
  "createdAt": "2026-10-31T08:00:05.000Z",
  "sessionId": "cs-utama",
  "data": {
    "messageId": "3EB0...",
    "recipient": "628123456789@s.whatsapp.net",
    "keyId": "3EB0...",
    "remoteJid": "628123456789@s.whatsapp.net",
    "status": "DELIVERED"
  }
}
```

Kalau pesan gagal dari antrean, `data` juga bisa berisi `jobId` dan `errorCode`, contohnya `RECIPIENT_NOT_ON_WHATSAPP` untuk nomor yang tidak terdaftar di WhatsApp.

Status perangkat:

```json
{
  "id": "wh_evt_01J...",
  "event": "connection.update",
  "apiVersion": "2026-09-04",
  "createdAt": "2026-10-31T08:01:00.000Z",
  "sessionId": "cs-utama",
  "data": { "status": "CONNECTED" }
}
```

QR pairing **tidak pernah** dikirim lewat webhook. QR itu kunci untuk menghubungkan perangkat, jadi tidak boleh ikut data webhook. Kalau statusnya `QR_REQUIRED`, buka dashboard PesanPro untuk memindai QR.

Status broadcast dan jadwal:

```json
{ "event": "broadcast.status", "data": { "broadcastId": "bc_01J...", "status": "COMPLETED" } }
{ "event": "schedule.status", "data": { "scheduleId": "sch_01J...", "executionId": "exe_01J...", "status": "ENQUEUED", "errorCode": null } }
```

Untuk `group.update`, `group.participant`, `message.deleted`, dan `message.edited`, isi `data` mengikuti perubahan yang terjadi. Baca `event` dulu, lalu ambil field yang Anda butuhkan. Jangan anggap semua field selalu ada.

Catatan privasi: `content` berisi isi pesan pelanggan. PesanPro menyimpan payload webhook maksimal **30 hari** untuk antrean dan riwayat pengiriman. Jangan log data webhook utuh di server Anda, dan atur masa simpan data di sisi Anda sendiri.

## Memeriksa signature

Setiap kiriman webhook membawa header ini:

| Header | Contoh | Arti |
| --- | --- | --- |
| `X-PesanPro-Event-Id` | `wh_evt_01J...` | ID unik event, dipakai untuk dedupe |
| `X-PesanPro-Delivery-Id` | ID pengiriman | ID percobaan kirim ini |
| `X-PesanPro-Timestamp` | `1761897600` | Waktu kirim, unix timestamp dalam detik |
| `X-PesanPro-Payload-Version` | `2026-09-04` | Versi bentuk data |
| `X-PesanPro-Signature` | `v1=ab12...` | Tanda tangan HMAC SHA-256 |

Rumus tanda tangannya:

```text
signature = HMAC_SHA256(secret, timestamp + "." + eventId + "." + rawBody)
```

Yang ditandatangani adalah **raw body**, yaitu isi request persis seperti diterima, sebelum di-parse jadi JSON. Kalau Anda parse dulu lalu menyusun ulang JSON-nya, tanda tangannya hampir pasti tidak cocok.

Aturan pemeriksaannya:

- Timestamp harus 10 digit detik dan selisihnya dari waktu server Anda maksimal **300 detik** (5 menit). Lebih lama dari itu, tolak.
- Bandingkan signature dengan cara timing-safe, bukan `==` biasa.
- Sesudah secret diganti (rotasi), selama 24 jam PesanPro juga mengirim header `X-PesanPro-Signature-Previous` berisi tanda tangan secret lama. Signature utama selalu memakai secret baru. Header lama hanya untuk masa transisi.

### Contoh Node.js (Express)

```js
import crypto from "node:crypto";
import express from "express";

const app = express();

app.post(
  "/webhooks/pesanpro",
  express.raw({ type: "application/json" }),
  (req, res) => {
    const eventId = req.header("x-pesanpro-event-id");
    const timestamp = req.header("x-pesanpro-timestamp");
    const signature = req.header("x-pesanpro-signature");
    const secret = process.env.PESANPRO_WEBHOOK_SECRET;

    if (!eventId || !timestamp || !signature || !secret) {
      return res.status(400).send("Missing signature headers");
    }
    if (Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp)) > 300) {
      return res.status(400).send("Stale timestamp");
    }

    const body = req.body.toString("utf8");
    const expected = crypto
      .createHmac("sha256", secret)
      .update(`${timestamp}.${eventId}.${body}`)
      .digest("hex");
    const actual = signature.replace(/^v1=/, "");
    const valid =
      actual.length === expected.length &&
      crypto.timingSafeEqual(Buffer.from(actual, "hex"), Buffer.from(expected, "hex"));
    if (!valid) return res.status(401).send("Invalid signature");

    const payload = JSON.parse(body);
    // Masukkan payload ke antrean Anda di sini, lalu balas cepat.
    console.log("PesanPro event:", payload.event, payload.id);
    res.status(200).json({ received: true });
  }
);

app.listen(3000);
```

### Contoh PHP

```php
<?php

$secret = getenv('PESANPRO_WEBHOOK_SECRET');
$rawBody = file_get_contents('php://input');
$eventId = $_SERVER['HTTP_X_PESANPRO_EVENT_ID'] ?? '';
$timestamp = $_SERVER['HTTP_X_PESANPRO_TIMESTAMP'] ?? '';
$signature = $_SERVER['HTTP_X_PESANPRO_SIGNATURE'] ?? '';

if ($eventId === '' || $timestamp === '' || $signature === '' || $secret === false) {
    http_response_code(400);
    exit('Missing signature headers');
}
if (abs(time() - (int) $timestamp) > 300) {
    http_response_code(400);
    exit('Stale timestamp');
}

$expected = hash_hmac('sha256', $timestamp . '.' . $eventId . '.' . $rawBody, $secret);
$actual = preg_replace('/^v1=/', '', $signature);
if (!hash_equals($expected, $actual)) {
    http_response_code(401);
    exit('Invalid signature');
}

$payload = json_decode($rawBody, true);
if (!is_array($payload) || !isset($payload['event'])) {
    http_response_code(422);
    exit('Invalid payload');
}

// Masukkan $payload ke antrean Anda di sini, lalu balas cepat.
http_response_code(200);
header('Content-Type: application/json');
echo json_encode(['received' => true]);
```

## Event yang sama bisa datang dua kali

Webhook PesanPro bersifat at-least-once: event yang sama bisa terkirim lebih dari sekali, dan urutannya tidak dijamin. Ini normal.

Solusinya dedupe: simpan `X-PesanPro-Event-Id` yang sudah diproses, lalu abaikan kalau ID yang sama datang lagi. Simpan minimal 10 menit, lebih lama lebih aman.

Contoh dengan Redis:

```js
const firstTime = await redis.set(`pesanpro:event:${eventId}`, "1", { NX: true, EX: 600 });
if (!firstTime) return res.status(200).json({ duplicate: true });
```

## Kalau server Anda mati atau lambat

PesanPro mencoba ulang pengiriman yang gagal:

- Maksimal **10 percobaan**, timeout **10 detik** per percobaan.
- Jeda antar percobaan membesar mulai sekitar 1 menit, maksimal 30 menit. Total jendelanya kira-kira **2,5 jam**. Sesudah itu PesanPro menyerah dan event masuk dead-letter.
- Balasan 2xx dianggap berhasil. Balasan 408, 425, 429, 5xx, dan gagal jaringan dicoba ulang. Balasan 4xx lain dianggap gagal permanen dan tidak dicoba ulang.

Artinya server penerima masih bisa mati sampai sekitar 2,5 jam dan event tetap dicoba lagi. Event lama bisa datang terlambat, jadi dedupe pakai Event-Id itu wajib. Kalau kejadian, event yang menyerah bisa dikirim ulang manual lewat tombol **replay** di riwayat pengiriman dashboard.

Supaya tidak kena timeout: balas 2xx secepat mungkin, proses beratnya lempar ke antrean Anda sendiri.

## Kesalahan umum

**Signature selalu tidak cocok.** Penyebab paling sering: body di-parse dulu lalu disusun ulang, secret salah salin, atau secret lama masih dipakai sesudah rotasi. Periksa raw body dan secret-nya.

**Timestamp ditolak.** Jam server Anda meleset lebih dari 5 menit. Nyalakan sinkronisasi waktu (NTP) di server penerima.

**Event tidak datang sama sekali.** Periksa alamat penerima bisa diakses dari internet, HTTPS-nya valid (bukan self-signed), dan event yang dipilih di dashboard sudah benar. Lihat riwayat pengiriman di dashboard untuk melihat jawaban server Anda.

**Event datang dobel.** Itu at-least-once, bukan bug. Pasang dedupe pakai `X-PesanPro-Event-Id`.

**Server saya redirect.** Jangan pasang alamat webhook yang redirect ke domain lain. Isi data dan signature akan diteruskan ke alamat tujuan redirect. Pakai alamat akhir langsung.

## Tanya jawab

**Bisa pakai HTTP biasa?** Di produksi tidak bisa. Wajib HTTPS port 443.

**Secret saya hilang.** Secret hanya ditampilkan sekali dan tidak bisa dilihat lagi. Buat secret baru lewat rotasi di dashboard, lalu perbarui environment variable server Anda. Secret lama masih berlaku 24 jam untuk transisi.

**Berapa lama data webhook disimpan PesanPro?** Maksimal 30 hari, untuk antrean dan riwayat pengiriman.

**QR perangkat bisa diambil lewat webhook?** Tidak. QR hanya tampil di dashboard.

**Event apa yang dipilih untuk AI CS?** Cukup `message.received`. Tambahkan `connection.update` kalau Anda mau tahu perangkat terputus.
