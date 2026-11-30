# Audit pra-jual PesanPro — 28 November 2026

**Vonis: BELUM SIAP.** Audit read-only di `origin/main` commit `5da892823549079de89e1ed3c1365ea8454ee650`. Gerbang 0 lolos: `/dashboard/media`, filter `SKIPPED` di auto-reply, dan tombol Perpanjang + email pending + job H-3/H-1 semuanya ada di main.

- Tidak ada file kode yang diubah. Tidak ada branch/PR baru dibuat (prefix `muse_ai-` tidak dipakai karena tidak ada branch/PR).
- `gh` tidak tersedia (`command not found`, exit 127): semua temuan di bawah adalah **draf issue**, bukan issue GitHub.
- Reproduksi berupa penelusuran jalur kode deterministik, ditambah uji browser nyata pada 29 November 2026 (lihat Fase 3). Item bersyarat ditandai jelas.
- `bsk` awalnya gagal (`bsk browsers` `[]`), lalu berhasil setelah ekstensi terhubung. Sesi uji `xeym` pada instance `cc9aece1` sudah di-stop; tidak ada kredensial yang diekstrak.

---

## Draf issue 1 — Akun PENDING bisa masuk dashboard kerja lewat URL langsung [P1]

**Repro:** daftar + unggah bukti → login → buka `/dashboard/billing` atau `/dashboard/sessions` langsung.
**Diharapkan:** tenant PENDING dengan bukti menunggu tetap di halaman tunggu sampai admin memutuskan.
**Terjadi:** halaman kerja dirender normal; gate hanya dipasang di root dashboard.
**File:** `src/lib/pending-activation.ts:5-9`; `src/app/dashboard/page.tsx:36-60,47`; `src/proxy.ts:201-213`; `src/app/dashboard/layout.tsx:15-60`.
**Bukti 1 (kode):** `shouldShowActivationWait` hanya dipanggil di `src/app/dashboard/page.tsx:47`.
**Bukti 2 (kode + dokumen):** `src/proxy.ts:201-213` hanya cek sesi/role; keputusan tertulis di `docs/qa/prompt-verifikasi-tes-launch-pesanpro-v4-2026-11-17.md:179`.

## Draf issue 2 — Ganti paket oleh admin menyisakan harga terkunci lama [P2]

**Repro:** tenant Starter dengan `lockedMonthlyPrice=20000` → admin PATCH paket ke Pro → tenant klik "Perpanjang paket ini" → penawaran Rp20.000, bukan Rp99.000.
**Diharapkan:** pindah paket mengunci harga paket baru saat pembelian.
**Terjadi:** `planId` berubah, kolom `locked*` tidak disentuh; jalur persetujuan dan quote menganggap `samePlan=true`.
**File:** `src/app/api/admin/subscriptions/[userId]/route.ts:52-71`; `src/lib/payment-verification-service.ts:162-168`; `src/lib/promo-service.ts:154-160`; `prisma/schema.prisma:463-467`.
**Bukti 1:** kode PATCH tidak memuat `lockedMonthlyPrice`/`lockedYearlyPrice`.
**Bukti 2:** dua konsumen harga memakai lock lama. Catatan: exposenya lewat API admin; tidak ada halaman SuperAdmin yang memanggil endpoint ini.

## Draf issue 3 — Tautan email admin untuk verifikasi salah tujuan [P2]

**Repro:** buka email "Bukti pembayaran baru" / pengingat admin → klik "Periksa pembayaran" → sampai di Ringkasan SuperAdmin, bukan antrean verifikasi.
**Diharapkan:** langsung ke halaman pembayaran yang perlu diproses, terutama saat H-1.
**Terjadi:** `/dashboard/commercial` redirect ke `/dashboard/superadmin`.
**File:** `src/lib/email-notifications.ts:131,156,469,500`; `src/app/dashboard/commercial/page.tsx:3-4`; `src/app/dashboard/superadmin/pembayaran/page.tsx:15-40`.
**Bukti 1:** `reviewUrl = appUrl("/dashboard/commercial")`.
**Bukti 2:** test mengunci URL lama (`src/lib/email-notifications.test.ts:41`, `src/lib/subscription-reminders.test.ts:308`) + redirect pada halaman tujuan.

## Draf issue 4 — Alert kapasitas 80% dikirim sehari sekali, bukan sejam sekali [P2]

**Repro:** pemakaian 85% pada 03:05 dan 03:55 WIB tanggal sama → hanya satu email yang masuk antrean.
**Diharapkan:** paling banyak satu email per jam.
**Terjadi:** `eventKey` memakai tanggal saja; `skipDuplicates` membuang scan berikutnya.
**File:** `src/lib/capacity-alerts.ts:14`; `src/lib/email-notifications.ts:268-279`; `src/lib/capacity-alerts.test.ts:95-104`; `prisma/schema.prisma:632`.
**Bukti 1:** komentar kode menyatakan "satu per jam", implementasi `capacity-alert:${dayKey}:${recipient.id}`.
**Bukti 2:** test secara eksplisit assert jam berbeda dalam hari sama memakai key identik.

## Draf issue 5 — Rule auto-reply yang dinonaktifkan tetap mengunci media [P2]

**Repro:** upload media M → pasang rule R → toggle R mati → hapus M → 409 `MEDIA_IN_USE`; setelah 30 hari M juga tidak terpurge.
**Diharapkan:** rule mati bukan workflow aktif; kuota dilepas setelah retensi.
**Terjadi:** reference count hanya melihat `deletedAt`, bukan `isEnabled`.
**File:** `src/lib/private-media-lifecycle.ts:23,52`; `src/lib/autoreply-service.ts:151-159`; `docs/panduan/04-media-dan-limit-upload.md:187,193-195`.
**Bukti 1:** `tx.autoReply.count({ where: { mediaId, deletedAt: null } })` dipakai delete dan purge.
**Bukti 2:** toggle hanya menulis `isEnabled`, sementara hapus rule menulis `deletedAt`.

## Draf issue 6 — Broadcast bisa terkirim sebagian lalu gagal karena kuota pesan [P2]

**Repro:** kuota 3.000 pesan, kirim broadcast 5.000 penerima → request diterima, ~3.000 terkirim, lalu status `FAILED`.
**Diharapkan:** penolakan di awal sesuai panduan "Broadcast ke 500 penerima memakai 500 dari kuota".
**Terjadi:** awal hanya cek batas penerima & delay; `MESSAGES_MONTHLY` dipotong per penerima di worker.
**File:** `src/lib/broadcast-service.ts:154-164,245-253`; `src/lib/message-job-service.ts:137-145`; `src/lib/broadcast-queue.ts:245,262-270`; `docs/panduan/02-broadcast.md:22`.
**Bukti 1:** tidak ada `requireEntitlement("MESSAGES_MONTHLY")` pada jalur create.
**Bukti 2:** kegagalan kuota di worker diklasifikasikan `explicitlyDenied` → `FAILED` dengan penerima lain sudah `ENQUEUED`.

## Draf issue 7 — Antrean broadcast tidak punya batas retry / dead-letter [P2]

**Repro:** error retryable persisten pada broadcast → status kembali `QUEUED` tiap 5 detik tanpa batas, tidak pernah `FAILED`.
**Diharapkan:** retry terbatas lalu terminal, seperti antrean message/schedule/campaign.
**Terjadi:** tidak ada penghitung attempt di `BroadcastLog`.
**File:** `src/lib/broadcast-queue.ts:243-286`; `prisma/schema.prisma:1615-1662`; `src/lib/schedule-queue.ts:12-13,238`; `src/lib/broadcast-queue.test.ts:122-169`.
**Bukti 1:** `failClaimedBroadcast` selalu menulis `QUEUED` + `nextDispatchAt + 5000`.
**Bukti 2:** skema tanpa `attempts`, sementara tiga antrean lain punya batas dan dead-letter.

## Draf issue 8 — Delay anti-blokir tidak dihitung gabungan per perangkat [P2]

**Repro:** dua broadcast `QUEUED` pada device sama, `delayMinMs=2000`, diklaim paralel → laju gabungan jauh di atas 30 pesan/menit yang dipakai kirim tunggal.
**Diharapkan:** pembatasan laju bersama per nomor perangkat.
**Terjadi:** `nextDispatchAt` hanya dihitung per baris broadcast; worker tidak memanggil pembatas kirim langsung.
**File:** `src/lib/broadcast-queue.ts:31-54,119-126`; `src/app/api/messages/[sessionId]/[jid]/send/route.ts:53`; `src/lib/message-quota.ts:21`; `src/lib/message-job-service.ts:137-145`.
**Bukti 1:** `finalizeRecipient` menulis `nextDispatchAt` hanya untuk broadcast bersangkutan.
**Bukti 2:** `checkPersistentRateLimit` dan `message-device:` hanya dipanggil route kirim langsung.

## Draf issue 9 — Idempotency-Key invalid diterima diam-diam di route broadcast legacy [P2]

**Repro:** POST `/api/messages/{sessionId}/broadcast` dua kali dengan key `bad!` tanpa header sah → dua broadcast dibuat.
**Diharapkan:** 422 `INVALID_IDEMPOTENCY_KEY`, konsisten dengan API v1.
**Terjadi:** key diganti `legacy-${crypto.randomUUID()}`.
**File:** `src/app/api/messages/[sessionId]/broadcast/route.ts:25-28`; `src/lib/api-v1.ts:51-56`; `src/app/api/v1/broadcasts/route.ts:40`; `docs/panduan/02-broadcast.md:170`.
**Bukti 1:** regex gagal → kunci acak baru.
**Bukti 2:** helper v1 menolak key sama dan docs menyatakan key wajib.

## Draf issue 10 — IP klien jadi satu di belakang proxy, melemahkan rate limit dan allowlist [P2, bergantung deployment]

**Repro:** jalankan stack dengan reverse proxy, kirim dari dua klien → `getClientIp()` sama (`127.0.0.1`/IP gateway).
**Diharapkan:** IP asli per klien.
**Terjadi:** `TRUST_PROXY` default false sehingga header `x-forwarded-for` diabaikan.
**File:** `src/lib/env.ts:108-112`; `src/lib/client-ip.ts:49-51`; `src/server/runtime.ts:51-56`; `src/lib/rate-limit.ts:129-146`; `docker-compose.yml`.
**Bukti 1:** kode + konfigurasi compose tanpa `TRUST_PROXY`.
**Bukti 2:** `docs/audit-2026-10-06-issues.md:65-66` dan `src/lib/client-ip.test.ts:29-42`.
Terdampak: `login-ip:`, `register:`, `integration-connector:`, dan `isIpAllowed` API key.

## Draf issue 11 — API key legacy mendapat semua scope tanpa revocation/expiry/IP allowlist [P2, bersyarat]

**Repro (bersyarat):** jika masih ada baris `User.apiKey` lama, kirim `x-api-key` lama dari IP mana pun → lolos dengan seluruh scope.
**Diharapkan:** key lama tunduk pada scope/allowlist/revokasi atau ditolak.
**Terjadi:** fallback legacy mengembalikan `DEFAULT_API_KEY_SCOPES` tanpa tiga pemeriksaan.
**File:** `src/lib/api-key-auth.ts:68-98`; `src/lib/api-key-service.ts:28`; `src/lib/api-auth.ts:174-178`.
**Bukti 1:** jalur `ApiKey` baru memeriksa `revokedAt`, `expiresAt`, `ipAllowlist`; jalur `User.apiKey` tidak.
**Bukti 2:** tidak ada `api-key-auth.test.ts`; test yang ada hanya format/hash.
Keberadaan baris legacy di DB tidak diverifikasi — tetap hipotesis.

## Draf issue 12 — CSRF menerima mutasi tanpa Origin/Referer [P3]

**Repro:** POST ke endpoint session-based dengan cookie valid, tanpa `Origin` dan `Referer` → lolos.
**Diharapkan:** perlindungan berlapis juga menolak klien tanpa header.
**Terjadi:** fungsi mengembalikan `true`.
**File:** `src/lib/api-auth.ts:134-138`; `src/proxy.ts:174-185`; `src/lib/api-auth.csrf.test.ts:62-64`.
**Bukti 1:** komentar kode mengasumsikan browser selalu mengirim header.
**Bukti 2:** test menegaskan `true`. Eksploitasi browser nyata tidak terbukti; Origin `null`/asing ditolak.

## Draf issue 13 — Voucher tersisa saat klik Perpanjang membuat form gagal [P3]

**Repro:** isi voucher `HEMAT20` → klik "Perpanjang paket ini" → quote 409, tombol "Kirim bukti pembayaran" tetap mati sampai voucher dihapus manual.
**Diharapkan:** perpanjangan mengabaikan/menghapus voucher otomatis.
**Terjadi:** `startRenewal` tidak menghapus `voucherCode`.
**File:** `src/app/dashboard/billing/page.tsx:302,404,486,529-537,903`; `src/lib/promo-service.ts:150-153`.
**Bukti 1:** state voucher tidak di-reset saat renewal.
**Bukti 2:** server melempar `PROMO_HANYA_PEMBELIAN_PERTAMA` bila voucher terisi dan bukan pembelian pertama.

## Draf issue 14 — Kartu trigger log bisa kosong walau ada log ENQUEUED [P3]

**Repro:** 30 pesan terbaru semuanya SKIPPED, satu log ENQUEUED di urutan ke-31 → kartu menampilkan "Belum ada pesan...".
**Diharapkan:** menampilkan trigger terbaru yang tidak SKIPPED.
**Terjadi:** filter `SKIPPED` diterapkan setelah pengambilan 30 baris.
**File:** `src/app/dashboard/autoreply/page.tsx:110,121,236`; `src/lib/autoreply-service.ts:187-199`.
**Bukti 1:** `getAutoReplyLogs(sessionId, 30)` lalu filter.
**Bukti 2:** service mengambil dari DB tanpa filter status.
**Bukti 3 (UI nyata, 29 Nov):** kartu "Trigger log terbaru" menampilkan "Belum ada pesan yang memicu auto-reply. Pesan yang tidak cocok dengan rule tidak ditampilkan di sini." setelah tombol Refresh diklik; screenshot `.qa-tmp/autoreply.png`. Ini mengonfirmasi penyembunyian UI, bukan isi DB.

## Draf issue 15 — Progress kuota media lebih kecil dari kuota server [P3]

**Repro:** tenant dengan >100 file → progress bar menghitung 100 file terbaru saja; tombol unggah aktif sampai server menolak `QUOTA_EXCEEDED`.
**Diharapkan:** tampilan mengikuti `UsageCounter`.
**Terjadi:** undercount yang disadari kode tetapi tetap menyesatkan.
**File:** `src/components/dashboard/media-library.tsx:164,193-196,342`; `src/lib/private-media.ts:128-136`; `src/lib/usage.ts:85-93,196-198`.
**Bukti 1:** UI `limit=100` dan `usedBytes` dari `items`.
**Bukti 2:** server memakai counter tanpa batas 100 untuk menolak upload.
**Bukti 3 (UI nyata, 29 Nov):** halaman media menampilkan teks "Dihitung dari media aktif yang tampil di daftar ini. Daftar menampilkan maksimal 100 media terbaru" dan "4 KB / Tanpa batas"; screenshot `.qa-tmp/media.png`.

## Draf issue 16 — Editor promo VOUCHER menampilkan dua field yang saling menolak [P3]

**Repro:** VOUCHER, isi persen 20 dan harga tetap 30000 → API 400 "Voucher persen tidak boleh mengisi harga tetap".
**Diharapkan:** UI menyembunyikan salah satu input.
**Terjadi:** kedua field terlihat dan kedua nilai dikirim.
**File:** `src/components/dashboard/superadmin/promo-editor.tsx:48,58,110-144`; `src/lib/promo-input.ts:98-103`.
**Bukti 1:** syarat tampil `kind !== "FIXED"` dan `kind !== "PERCENT"`.
**Bukti 2:** validasi input menolak kombinasi keduanya.
**Bukti 3 (UI nyata, 29 Nov):** jenis "Kode voucher" dipilih, kolom "Persen diskon" dan "Harga akhir Starter/Bisnis/Pro" tetap tampil bersamaan; screenshot `.qa-tmp/promo-editor.png`. Form ditutup tanpa menyimpan.

## Draf issue 17 — Editor promo tahunan memakai referensi harga bulanan [P3]

**Repro:** promo FIXED scope Tahunan, paket Starter → UI referensi "Rp20.000/bulan"; input 150000 diterima karena batas tahunan 200000.
**Diharapkan:** referensi "Rp200.000/tahun".
**Terjadi:** label selalu memakai `priceMonthly`.
**File:** `src/components/dashboard/superadmin/promo-editor.tsx:100-108,133`; `src/lib/promo-pricing.ts:103-120`; `src/lib/superadmin-pricing.test.ts:151-157`.
**Bukti 1:** UI hanya merender `formatRupiah(plan.priceMonthly)`.
**Bukti 2:** validasi dan test memakai siklus terpilih.
**Bukti 3 (UI nyata, 29 Nov):** siklus "Tahunan saja" dipilih, label paket tetap "Starter · Rp20.000/bulan", "Bisnis · Rp49.000/bulan", "Pro · Rp99.000/bulan"; screenshot `.qa-tmp/promo-editor.png`.

## Draf issue 18 — Worker email hanya aktif bila SMTP_HOST ada [P2, tidak diverifikasi di produksi]

**Diharapkan:** email pending, persetujuan, dan pengingat benar-benar terkirim.
**Terjadi:** email masuk antrean; pengirim tidak start tanpa `SMTP_HOST`, dengan log "notifications remain queued".
**File:** `src/server/runtime.ts:172-182,196`; `src/lib/env.ts:27,32,122-128`; `src/lib/email-transport.ts:20-22`.
**Bukti 1:** kode gate startup.
**Bukti 2:** test/env menunjukkan variabel opsional. Status produksi tidak dibaca — bukan klaim kegagalan produksi.

---

## Alur yang sudah sesuai (diperiksa dan cocok)

- Daftar tanpa trial, default `plan_pending`: `src/lib/billing.ts:152-190`; migrasi `20261031000000_premium_plans_and_upload_limits/migration.sql:60-85,103-118`; `src/lib/pending-activation.test.ts:9-26`.
- Bukti daftar/ulang → email admin + user searah transaksi: `src/app/api/auth/register/route.ts:165-207`; `src/app/api/payment-verifications/route.ts:175-248`; test keduanya.
- Persetujuan → aktif + email user; penolakan tidak mengubah langganan: `src/lib/payment-verification-service.ts:124-131,169-229`; `payment-verification-service.test.ts:125-171,238-250`.
- H-3/H-1 idempoten, H-1 dengan bukti pending ke admin: `src/lib/subscription-reminders.ts:91-168`; `src/lib/email-notifications.ts:505-546`; `subscription-reminders.test.ts:163-232`.
- Perpanjangan awal menambah masa dari `endsAt`: `src/lib/payment-verification-service.ts:51-76`; test `:67,203`.
- Promo hanya pembelian pertama, harga normal yang di-snapshot: `src/lib/promo-pricing.ts:264-270`; `src/lib/promo-service.ts:149-177`; `src/lib/superadmin-pricing.test.ts:74-109`.
- SKIPPED hanya disembunyikan UI, tetap di DB 30 hari: `src/app/dashboard/autoreply/page.tsx:121`; `src/lib/autoreply-service.ts:187-199`; `src/lib/operations-maintenance.ts:49-54`; `src/lib/env.ts:76`.
- Media privat tenant-scoped, signature/size divalidasi, 409 `MEDIA_IN_USE`: `src/lib/private-media.ts:54-67,106-154`; `src/lib/private-media-upload.ts:44-47,68-101`; `src/lib/private-media-validation.ts:30-49`; `src/lib/api-v1.ts:28-29`.
- Broadcast: CAS/lease/heartbeat, delay benar dipakai, spintax aman, CSV dibatasi 2 MB/5.000 baris: `src/lib/broadcast-queue.ts:31-54,69-75,89-148`; `src/lib/broadcast-template.ts:35-70`; `src/lib/broadcast-csv.ts:4,64,70,139`.
- Isolasi tenant pada sampel luas route: `src/lib/api-auth.ts:230-247`; `src/lib/api-auth.tenant.test.ts:22-68`; `src/lib/webhook-service.ts:157-165`; `src/app/api/sessions/[sessionId]/route.ts:20-23`; seluruh 30 route `/api/admin/**` memakai auth + `isAdmin`.
- Sub-menu SuperAdmin, promo, dan rumus pemasukan: `src/components/dashboard/superadmin/sub-nav.tsx:7-14`; `src/lib/revenue-report.ts:217-245`; `src/lib/revenue-report.test.ts:27-29,72-73`.
- Worker dan job retention benar-terdaftar di runtime: `src/server/runtime.ts:84-232`; `src/lib/operations-maintenance.ts:33-120`.

## Fase 3 — uji browser nyata (29 November 2026)

- Sesi `bsk` `xeym`, instance `cc9aece1`, browser terhubung, sesi di-stop setelah selesai. Akun yang tampil: SuperAdmin pemilik (`pesanpro@kingofcoding.my.id`, v0.4.0). Karena itu semua aksi dibatasi baca/klik menu dan form yang tidak menyimpan.
- `/dashboard/media` dibuka dan diamati: tombol "Unggah media", "PEMAKAIAN PENYIMPANAN 4 KB / Tanpa batas", teks "Dihitung dari media aktif yang tampil di daftar ini. Daftar menampilkan maksimal 100 media terbaru", satu file aktif, dan tombol "Hapus" tersedia tetapi tidak ditekan. Screenshot: `.qa-tmp/media.png`. Ini mengonfirmasi draf issue 15 di UI nyata.
- `/dashboard/autoreply` dibuka, tombol "Refresh" diklik, halaman diamati ulang: "Rule nonaktif tetap tersimpan" dan "Belum ada pesan yang memicu auto-reply. Pesan yang tidak cocok dengan rule tidak ditampilkan di sini." Screenshot: `.qa-tmp/autoreply.png`. Ini mengonfirmasi bahwa SKIPPED memang disembunyikan dari tampilan; keberadaannya di DB tetap dibuktikan oleh kode + test, bukan oleh browser ini.
- `/dashboard/billing` dibuka lewat menu: akun SuperAdmin menampilkan "Aktif Superadmin", kuota tanpa batas, dan **tidak ada** tombol Perpanjang. Ini sesuai aturan kode, tetapi tidak menguji tombol pada akun berbayar. Screenshot tidak diambil.
- `/dashboard/superadmin` dibuka: sub-menu Ringkasan, Pemasukan, Promo & Voucher, VPS & Kapasitas, Verifikasi Pembayaran, Harga Paket semuanya tampil; kapasitas 67,1% terpakai. Tombol verifikasi tidak ditekan.
- Form "Buat promo" dibuka lalu jenis diubah menjadi **Kode voucher** dan siklus menjadi **Tahunan saja**, tanpa menekan "Simpan promo". UI tetap menampilkan "Persen diskon" **dan** "Harga akhir Starter/Bisnis/Pro" bersamaan, dengan referensi "Starter · Rp20.000/bulan", "Bisnis · Rp49.000/bulan", "Pro · Rp99.000/bulan" walaupun siklus tahunan dipilih. Screenshot: `.qa-tmp/promo-editor.png`. Ini mengonfirmasi draf issue 16 dan 17 di UI nyata. Form ditutup lewat "Batal"; tidak ada promo yang dibuat.
- `/dashboard/broadcast` dibuka: tersedia import CSV, spintax `{Halo|Hai}`, variabel `{{name}}`, delay minimum/maksimum, opsi "Wajib opt-in", dan tombol "Simpan & antrekan" dalam keadaan disabled karena belum ada penerima. Tidak ada broadcast yang dikirim.
- Tidak ada tombol hapus, suspend, ubah paket, verifikasi pembayaran, atau pengiriman pesan yang ditekan. Tidak ada token, cookie, password, atau API key yang dibaca dari browser.

## Area BELUM diaudit / belum terverifikasi

- Alur tenant yang memerlukan login berbayar/PENDING belum diuji di browser: tombol Perpanjang, unggah bukti, halaman tunggu, dan email pending. Browser yang tersedia masuk sebagai SuperAdmin pemilik, dan kredensial akun uji tidak diberikan pada sesi ini. Ini tetap berbasis kode + test, bukan UI nyata.
- Konfigurasi produksi: `.env` produksi, `TRUST_PROXY`, `SMTP_HOST`, PM2, log runtime, dan isi DB tidak dibaca (dilarang menyentuh VPS/PM2/.env).
- Test/build gates tidak dijalankan: `npm run typecheck`, `lint`, `test`, `build`, `audit`, `git diff --check` tidak dieksekusi pada audit ini; temuan mengandalkan kode + test yang dibaca.
- Tidak semua 117 route API dibaca penuh; sebagian diklasifikasikan dan dibaca secara target. `src/modules/whatsapp/**`, detail worker campaign/schedule/webhook, `scripts/**`, dan aset `public/` tidak dibaca menyeluruh.
- Tidak ada issue GitHub yang dibuat karena `gh` tidak tersedia.

## Yang butuh keputusan pemilik

- Domain kanonik bertolak belakang: `AGENTS.md:23-25` (gateway `wagateway...`) vs `docs/panduan/README.md:36-38` dan `src/app/page.tsx:710` (keduanya `pesanpro...`).
- Versi rilis: `README.md:5` masih "pra-rilis 0.3.1" vs `package.json:3` = `0.4.0` dan `CHANGELOG.md:56`.
- Klaim retensi pesan tiga versi: keputusan 30 hari vs `docs/marketing/kebijakan-privasi.md:9,71` yang masih "belum diputuskan"/"tidak lagi disimpan".
- Aturan promo "pembelian pertama" belum ada di `docs/panduan/`; hanya di skema, kode, dan catatan QA.
- Klaim harga lama 75/149/299rb masih tercatat sebagai kondisi landing live; perlu pengecekan situs live yang tidak bisa dilakukan lewat `bsk`.
- Apakah baris API key legacy dan `TRUST_PROXY` salah konfigurasi benar-benar ada di produksi — perlu izin akses baca ke pemilik.
