# PesanPro

Gateway WhatsApp untuk UMKM. Satu dashboard untuk menghubungkan nomor WhatsApp, mengirim broadcast, membalas otomatis, menjadwalkan pesan, dan memanggil REST API.

Versi paket: `0.4.0`. Akun baru mendapat trial 14 hari (500 pesan, 1 perangkat, 30 aturan balasan otomatis, dan broadcast maksimal 50 penerima sekali kirim). Paket berbayar diaktifkan setelah bukti transfer disetujui admin. Perubahan pada branch audit belum otomatis berarti sudah deploy.

Rilis terakhir menjalankan dua putaran audit bug senyap (`0.2.1`, `0.2.3`), perbaikan webhook (`0.2.4`), sinkronisasi panduan `/docs` dengan kode (`0.2.5`), halaman Token Integrasi (`0.3.0`), perbaikan Contact Form 7 (`0.3.1`), lalu integrasi form lengkap (`0.4.0`): pesan WhatsApp bisa disusun per form dan per status pesanan, dengan plugin WooCommerce dan Elementor Form baru serta pesan kustom untuk Google Forms. Rincian perbaikan ada di [`CHANGELOG.md`](CHANGELOG.md); laporan audit di [`docs/qa/AUDIT-REPORT-2026-11-01.md`](docs/qa/AUDIT-REPORT-2026-11-01.md) dan [`docs/qa/AUDIT-REPORT-R2-2026-11-01.md`](docs/qa/AUDIT-REPORT-R2-2026-11-01.md).

Dibuat dan dikembangkan oleh **wa-akg**.

## Fitur

- **Multi-tenant.** Setiap akun punya perangkat, kontak, kuota, dan kunci API sendiri.
- **Perangkat WhatsApp.** Hubungkan nomor lewat QR, pantau status koneksi, dan putuskan kapan saja.
- **Broadcast.** Kirim ke banyak penerima dengan jeda, impor CSV, variabel, spintax, dan daftar suppression.
- **Auto-reply.** Aturan `EXACT`, `CONTAINS`, `STARTS_WITH`, `REGEX`, dan `FALLBACK`, lengkap dengan prioritas, jadwal, cooldown, dan batas rantai.
- **Pesan terjadwal.** Simpan pesan untuk dikirim pada waktu tertentu.
- **REST API dan webhook.** Kunci API dengan scope, idempotency, dan event webhook bertanda tangan.
- **Media.** Unggah gambar, video, audio, dan dokumen dengan batas per paket.
- **Operasional admin.** Verifikasi pembayaran, assign paket, override entitlement, dan pemantauan antrean.

## Paket

| | Starter | Bisnis | Pro |
| --- | --- | --- | --- |
| Bulanan | Rp20.000 | Rp49.000 | Rp99.000 |
| Tahunan (10x bulanan) | Rp200.000 | Rp490.000 | Rp990.000 |
| Perangkat WhatsApp | 1 | 3 | 5 |
| Pesan/bulan | 3.000 | 12.000 | 40.000 |
| Penerima/broadcast sekali kirim | 500 | 1.500 | 3.000 |
| Auto-reply | 100 aturan | 300 aturan | Tanpa batas |
| Pesan terjadwal | 100 | 500 | Tanpa batas |
| Webhook | 5 | 15 | 50 |
| Kunci API | 5 | 10 | 25 |
| Upload per file | 100 MB gambar · 64 MB video · 100 MB audio · 500 MB dokumen | ← | ← |

Trial mempunyai batasan sendiri: 14 hari, 500 pesan, 1 perangkat, 30 aturan balasan otomatis, dan maksimal 50 penerima sekali broadcast. Broadcast tidak dibatasi jumlah kali; kuota dipotong per penerima. Jangan menyimpulkan kuota penyimpanan media dari tabel lama—media mempunyai aturan retensi dan perlindungan referensi workflow.

Pembayaran dilakukan lewat transfer manual. Pengguna mengirim bukti transfer, admin memverifikasi, lalu paket aktif. Tidak ada payment gateway otomatis.

## Stack

| Lapisan | Teknologi |
| --- | --- |
| Web | Next.js 16 (App Router), React 19, TypeScript |
| UI | Tailwind CSS 4, komponen bergaya shadcn/ui |
| Data | Prisma 5, MySQL |
| WhatsApp | Baileys |
| Realtime | Socket.IO |
| Auth | NextAuth, kata sandi dan OTP email |
| Uji | Vitest |

Runtime memakai server sendiri, `src/server/index.ts`, bukan `next dev`. Server ini menjalankan HTTP Next.js, Socket.IO, dan worker di proses yang sama.

## Menjalankan di lokal

Prasyarat: Node.js 20 atau lebih baru, MySQL 8, dan npm.

```bash
git clone git@github.com:RayyanAhmadAlfatih/PesanPro.git
cd PesanPro
npm ci
cp .env.example .env
```

Isi minimal variabel berikut di `.env`:

| Variabel | Keterangan |
| --- | --- |
| `DATABASE_URL` | Koneksi MySQL, contoh `mysql://root:password@localhost:3306/pesanpro_db` |
| `AUTH_SECRET` | String acak minimal 32 karakter |
| `ENCRYPTION_KEY` | 64 karakter hex untuk enkripsi sesi WhatsApp |
| `BASE_URL` | Alamat aplikasi, contoh `http://localhost:3000` |
| `PORT` | Port server, default `3000` |

Buat secret dengan `openssl rand -base64 32` dan `openssl rand -hex 32`. Variabel lain yang tersedia (SMTP, storage media, dan seterusnya) ada di `.env.example`.

```bash
npx prisma migrate deploy
npx prisma generate
npm run dev
```

Buka `http://localhost:3000`. Cek kesehatan server di `/api/health/live`.

Untuk membuat akun superadmin pertama:

```bash
npm run make-admin
```

## Perintah penting

| Perintah | Fungsi |
| --- | --- |
| `npm run dev` | Menjalankan server pengembangan (`src/server/index.ts`) beserta worker |
| `npm run build` | Build produksi Next.js dengan webpack dan heap 2 GB |
| `npm start` | Menjalankan server produksi (`NODE_ENV=production`) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm test` | Vitest dengan satu worker |
| `npm run db:migrate` | `prisma migrate deploy` lalu `prisma generate` |
| `npm run backup:create` | Backup MySQL, media lokal, dan objek B2 saat driver B2 aktif |
| `npm run backup:restore -- --file=... --confirm=RESTORE_TO_EMPTY_ENVIRONMENT` | Restore hanya ke database dan media yang kosong di environment terisolasi |
| `npm run release:preflight` | Pemeriksaan sebelum rilis |
| `npm run make-admin` | Membuat atau menaikkan akun menjadi superadmin |

Impor MySQL tidak atomik. Jika restore terputus setelah impor dimulai, penanda restore akan menahan retry otomatis; gunakan environment kosong baru sesuai pesan error, jangan menimpa database parsial.

## Struktur repositori

```
src/app          Halaman dashboard, halaman publik, dan route API
src/server       Runtime HTTP, Socket.IO, dan bootstrap worker
src/worker       Worker pengiriman pesan
src/scheduler    Penjadwal pesan
src/broadcast    Pengirim broadcast
src/autoreply    Mesin auto-reply
src/webhook      Pengirim webhook
src/lib          Logika domain: billing, entitlement, media, auth, audit
prisma           Skema dan migrasi database
docs/panduan     Panduan UMKM dan developer
docs/qa          Catatan QA, issue, dan panduan runtime VPS
scripts          Backup, migrasi media, pembuatan admin
```

## Dokumentasi

Panduan lengkap ada di [`docs/panduan`](docs/panduan/README.md):

| Panduan | Untuk |
| --- | --- |
| [01 Memulai untuk UMKM](docs/panduan/01-memulai-umkm.md) | Daftar, pilih paket, bayar, hubungkan WhatsApp, kirim pesan pertama |
| [02 Broadcast](docs/panduan/02-broadcast.md) | Kirim massal, CSV, variabel, spintax, opt-in, daftar jangan kirim |
| [03 Auto-reply](docs/panduan/03-auto-reply.md) | Semua jenis aturan, prioritas, jadwal, cooldown, kode alasan log, glosarium |
| [04 Media dan batas upload](docs/panduan/04-media-dan-limit-upload.md) | Format, batas per paket, penyimpanan |
| [05 API untuk developer](docs/panduan/05-api-developer.md) | Autentikasi, scope, idempotency, endpoint, contoh cURL/Node.js/PHP |
| [06 Webhook](docs/panduan/06-webhook.md) | Event, payload, signature, retry |
| [07 Integrasi tanpa kode](docs/panduan/07-integrasi-tanpa-kode.md) | WordPress, WooCommerce, Google Forms |
| [08 Troubleshooting](docs/panduan/08-troubleshooting-faq.md) | Error umum, status antrean, kuota, FAQ auto-reply |
| [09 Paket dan margin](docs/panduan/09-paket-dan-margin.md) | Matriks harga, biaya, dan hitungan margin |
| [10 Panduan admin](docs/panduan/10-panduan-admin.md) | Verifikasi pembayaran, paket, operasional |
| [11 Model autentikasi API](docs/panduan/11-model-autentikasi-api.md) | Kapan memakai API key, cookie login, dan aturan keamanannya |
| [12 Menu pengiriman](docs/panduan/12-menu-pengiriman.md) | Perbedaan antrean, broadcast, jadwal, dan balasan otomatis |
| [13 Promo dan voucher](docs/panduan/13-promo-dan-voucher.md) | Potongan pembelian pertama dan pemakaian voucher |
| [14 Jadwal kirim](docs/panduan/14-jadwal-kirim.md) | Kirim sekali atau berulang pada waktu yang ditentukan |
| [15 Tagihan dan pembayaran](docs/panduan/15-tagihan-dan-pembayaran.md) | Pilih paket, transfer, bukti, dan perpanjangan |
| [16 Perangkat dan QR](docs/panduan/16-perangkat-dan-qr.md) | Sambungkan perangkat, status, putus, dan sambung lagi |
| [17 Keamanan akun](docs/panduan/17-keamanan-akun.md) | Password, API key, dan langkah saat kredensial bocor |
| [18 Katalog](docs/panduan/18-katalog.md) | Produk, harga, stok, dan link katalog |
| [19 Follow-up](docs/panduan/19-followup.md) | Follow-up pelanggan diam dan pengingat order |

Panduan yang sama juga tersedia di dalam aplikasi pada halaman [`/docs`](https://wagateway.kingofcoding.my.id/docs), dan bisa dibuka dari menu **Dokumentasi** di dashboard. Halaman itu dirender langsung dari `docs/panduan/`, jadi mengubah panduan berarti mengubah website setelah build dan deploy.

Aturan kerja untuk agen AI ada di [`docs/AGENT-PLAYBOOK.md`](docs/AGENT-PLAYBOOK.md). Draf materi marketing ada di [`docs/marketing`](docs/marketing/README.md).

Status verifikasi dokumen (20 Desember 2026): matriks trial/paket, domain, dan retensi pada bagian yang diubah dicocokkan ke migrasi dan kode. Tampilan live serta seluruh label menu belum diverifikasi; temuan `welcomeMessage` perangkat yang tidak punya jalur pengisian lewat UI atau API (dicatat di panduan 03) tetap terbuka.

## Deploy

Panduan langkah demi langkah ada di [`docs/qa/VPS-RUNTIME-GUIDE-2026-10-12.md`](docs/qa/VPS-RUNTIME-GUIDE-2026-10-12.md). Urutan dasarnya:

1. Backup database dengan `npm run backup:create`.
2. `git pull` di direktori aplikasi.
3. `npm ci`.
4. `npx prisma migrate deploy && npx prisma generate`.
5. `npm run build`.
6. `pm2 restart pesanpro`.

Penting: runtime membaca kode dari `src/`, bukan dari `.next`. Deploy yang hanya mengganti hasil build tidak mengaktifkan perubahan pada worker, webhook, atau logika server. `git pull` dan restart proses selalu diperlukan.

## Konvensi kerja

- Branch fitur memakai awalan `workbuddy-`, `codex-`, atau `fix/`.
- Commit mengikuti gaya Conventional Commits, contoh `feat(billing): ...` dan `docs(qa): ...`.
- Perubahan yang sudah selesai dicatat di [`CHANGELOG.md`](CHANGELOG.md).
- Jangan commit `.env`, kunci, atau artefak QA lokal.

## Lisensi

MIT. Lihat [`LICENSE`](LICENSE).

## Kredit

PesanPro dibuat dan dikembangkan oleh **wa-akg**.
