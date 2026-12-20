# 11 — Model autentikasi API: kunci, cookie, dan origin

Halaman ini menjelaskan kapan request ke PesanPro diterima dan kapan ditolak, supaya Anda tidak menebak-nebak saat integrasi. Untuk daftar endpoint dan contoh kirim, baca [05 — API untuk developer](05-api-developer.md).

## Ringkasan: tiga kredensial, tiga kegunaan

| Kredensial | Bentuk | Dipakai siapa | Cara kirim |
| --- | --- | --- | --- |
| **API key** | `wag_...` | Backend/script Anda sendiri | Header `x-api-key` |
| **Token integrasi** | `ppint_...` | Plugin form/toko (WordPress, CF7, WooCommerce, Elementor, Google Forms) | Header `x-integration-token` atau `Authorization: Bearer` |
| **Cookie sesi dashboard** | cookie login browser | Dashboard web PesanPro saja | Otomatis oleh browser |

Aturan terpenting: **ketiganya tidak saling menggantikan.** Request yang membawa `x-api-key` dinilai murni sebagai request API. Kalau key-nya salah atau scope-nya kurang, request ditolak — server tidak beralih memakai cookie sesi yang kebetulan ikut terkirim.

## API key (`wag_...`)

API key dibuat di dashboard menu **Kunci API**. Secret hanya ditampilkan sekali saat dibuat atau di-rotate; server hanya menyimpan hash-nya, jadi key yang hilang tidak bisa ditampilkan lagi — buat yang baru dan cabut yang lama.

```bash
curl -X POST "https://wagateway.kingofcoding.my.id/api/v1/messages/text" \
  -H "x-api-key: $PESANPRO_API_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: order-1042-notify" \
  -d '{"sessionId":"cs-utama","recipient":"628123456789","text":"Halo"}'
```

Setiap request ber-key melewati gerbang berikut, berurutan:

1. **Key valid?** Key harus ada, belum kedaluwarsa, belum dicabut, akun pemilik aktif, dan IP pemanggil lolos IP allowlist bila diatur. Gagal → `401` dengan `code: "INVALID_API_KEY"`. Semua kegagalan ini dijawab sama supaya tidak bisa dipakai menebak key mana yang pernah ada.
2. **Scope cukup?** Setiap endpoint menuntut satu scope, misalnya kirim pesan menuntut `message:send`, ambil QR pairing menuntut `device:write`. Kurang → `403` dengan `code: "SCOPE_FORBIDDEN"`. Path yang tidak dikenal gerbang juga dijawab `403` yang sama, jadi periksa ejaan path sebelum menyalahkan scope. Tabel scope lengkap ada di [05 — API untuk developer](05-api-developer.md#autentikasi-dan-scope).
3. **Paket mengizinkan?** Fitur di luar paket atau langganan tidak aktif → `403` dengan `code: "ENTITLEMENT_DENIED"`.
4. **Rate limit dan kuota API.** Batas request per menit dan kuota request bulanan dihitung **per tenant**, bukan per key. Melewati batas menit → `429 RATE_LIMITED` dengan header `Retry-After`; melewati kuota bulanan → `429 QUOTA_EXCEEDED`. Angka per paket ada di [05 — API untuk developer](05-api-developer.md#rate-limit-dan-kuota).

Jangan mengirim API key lewat `Authorization: Bearer` — header itu tidak dikenali sebagai API key dan request akan ditolak.

### Praktik aman API key

- Simpan di environment variable/secret manager server. **Jangan pernah di browser**, aplikasi mobile, atau repositori — key yang terlihat publik harus dianggap bocor: cabut, buat baru.
- Satu key per aplikasi, scope sekecil kebutuhan. Key kirim pesan tidak perlu `device:write` atau `webhook:write`.
- Atur tanggal kedaluwarsa dan IP allowlist bila server Anda IP-nya tetap.
- Jumlah key dibatasi paket: Trial 2, Starter 2, Bisnis 5, Pro 10.
- Rotasi berkala: buat key baru, deploy, pastikan jalan, lalu cabut key lama.

## Token integrasi (`ppint_...`)

Token integrasi dibuat khusus untuk plugin form dan toko online. Berbeda dari API key, token ini terikat ke **satu perangkat dan satu jenis integrasi** (misalnya Contact Form 7), hanya boleh mengirim pesan lewat jalur integrasinya, dan bisa membawa mapping penerima serta template pesan. Token yang bocor tidak bisa dipakai membaca data, mengelola perangkat, atau memanggil API umum.

Token dikirim plugin lewat header `x-integration-token` atau `Authorization: Bearer`. Anda tidak perlu memanggilnya manual kecuali sedang menguji plugin; panduannya di [07 — Integrasi tanpa kode](07-integrasi-tanpa-kode.md). Beri masa berlaku saat membuat token, dan cabut token di dashboard bila plugin dicopot dari situs.

## Cookie sesi dashboard dan aturan origin (anti-CSRF)

Cookie sesi hanya untuk dashboard web. Tombol di dashboard memanggil API dari origin yang sama, jadi berjalan normal tanpa API key.

Untuk request pengubah data (POST/PUT/PATCH/DELETE) yang diautentikasi cookie, server memeriksa asal request. Ini perlindungan CSRF: situs jahat tidak boleh memanfaatkan cookie login yang masih aktif di browser Anda untuk mengirim request atas nama Anda.

- Origin sama dengan situs PesanPro → diterima.
- Origin situs lain, header `Sec-Fetch-Site: cross-site`, atau Referer situs lain saat Origin tidak ada → ditolak `403` dengan `code: "CSRF_ORIGIN_REJECTED"`, sekalipun cookie-nya valid. Penolakan terjadi sebelum handler berjalan, jadi tidak ada pesan yang masuk antrean.
- Tanpa Origin dan Referer sama sekali (misalnya `curl` manual) → diterima, karena browser selalu mengirim salah satunya untuk request pengubah data.

Request ber-`x-api-key` tidak terpengaruh aturan origin — server-to-server dari mana pun boleh, asal key dan scope valid. Karena itu juga jangan menyalin cookie sesi dashboard ke script eksternal: itu bukan cara pakai API, bisa ditolak aturan origin, dan cookie itu memberi akses seluas akun Anda. Pakai API key dengan scope sempit.

## Contoh penolakan yang sering membingungkan

| Kejadian | Jawaban server | Sebab sebenarnya |
| --- | --- | --- |
| Key benar, kirim pesan, tapi key hanya `message:read` | `403 SCOPE_FORBIDDEN` | Scope kurang; cookie dashboard yang ikut terkirim tidak menolong |
| Salah ketik path, misalnya `/api/v1/message/text` | `403 SCOPE_FORBIDDEN` | Gerbang tidak mengenal path itu; perbaiki ejaan |
| Key dikirim lewat `Authorization: Bearer` | `401` | API key hanya dibaca dari `x-api-key` |
| Script memakai cookie dashboard dari origin lain | `403 CSRF_ORIGIN_REJECTED` | Aturan anti-CSRF; ganti ke API key |
| Key baru dibuat tapi request tetap `401` | `401 INVALID_API_KEY` | Key kedaluwarsa/dicabut, IP tidak di allowlist, atau secret tersalin tidak utuh |
| Request cepat berturut-turut lalu `429` | `429 RATE_LIMITED` | Batas per menit paket tercapai; tunggu `Retry-After` |

## Tanya jawab

**Bolehkah satu API key dipakai semua aplikasi saya?**
Bisa, tetapi jangan. Satu key bocor berarti semua aplikasi harus ganti bersamaan, dan scope-nya jadi seluas gabungan kebutuhan. Buat key per aplikasi.

**Kenapa QR pairing butuh `device:write`, bukan `device:read`?**
QR adalah kredensial untuk menghubungkan perangkat ke nomor WhatsApp. Siapa pun yang memegang QR bisa menautkan perangkat itu. Karena itu QR diperlakukan sebagai aksi tulis, bukan data baca biasa.

**Apakah API key bisa mengakses data tenant lain?**
Tidak. Semua resource dicari dalam lingkup tenant pemilik key; ID milik tenant lain dijawab `404` seolah tidak ada.

**Bagaimana rotasi key tanpa downtime?**
Buat key baru dengan scope sama, deploy konfigurasi baru, verifikasi satu request berhasil, lalu cabut key lama di dashboard. Selama masa peralihan kedua key aktif, dan batas jumlah key paket memberi ruang untuk itu.
