# 17 — Keamanan akun

Panduan ini menjelaskan cara menjaga akun PesanPro Anda tetap aman: kata sandi yang kuat, cara mengganti dan memulihkan kata sandi, serta kunci-kunci rahasia yang tidak boleh dibagikan ke siapa pun. Aturan paling penting cuma satu: kata sandi, QR, kode pairing, API key, dan token integrasi adalah kunci rumah Anda. Admin PesanPro tidak pernah memintanya, jadi siapa pun yang memintanya lewat chat atau telepon adalah penipu, walau mengaku petugas.

## Kata sandi yang aman

Saat mendaftar dan saat mengatur ulang kata sandi, PesanPro mewajibkan:

- Minimal 10 karakter.
- Ada huruf besar, huruf kecil, dan angka.

Contoh pola yang kuat dan mudah diingat: gabungkan dua kata yang hanya Anda tahu plus angka, misalnya `KopiPahit88Toko`. Jangan memakai tanggal lahir, nomor HP, nama toko, atau kata sandi yang sama dengan email dan media sosial Anda. Kalau satu layanan bocor, kata sandi yang sama membuka semuanya.

Simpan kata sandi di pengelola kata sandi di ponsel atau browser Anda. Jangan menulisnya di catatan yang ditempel di meja kasir, dan jangan mengirimnya lewat WhatsApp ke karyawan. Kalau karyawan perlu akses, buat akun terpisah bila paket Anda mendukung, jangan berbagi satu akun.

## Mengganti kata sandi

Ganti kata sandi secara berkala, dan segera ganti kalau Anda curiga ada orang lain yang tahu.

1. Masuk dashboard, lalu buka menu **Pengaturan**.
2. Di kartu **Keamanan akun**, isi **Password saat ini**.
3. Isi **Password baru** dan **Konfirmasi password baru** dengan kata sandi baru yang sama persis. Pakai minimal 10 karakter dengan huruf besar, huruf kecil, dan angka, sama seperti syarat pendaftaran.
4. Klik **Simpan password baru**.
5. Sesudah berhasil, gunakan kata sandi baru pada login berikutnya.

Kalau muncul pesan konfirmasi tidak sama, periksa lagi kedua kolom kata sandi baru, biasanya ada salah ketik atau spasi ikut tersalin. Kalau kata sandi saat ini ditolak, jangan menebak berkali-kali; pakai cara lupa kata sandi di bawah.

## Lupa kata sandi

1. Buka halaman login, lalu klik tautan lupa kata sandi, atau langsung buka `https://wagateway.kingofcoding.my.id/auth/forgot-password`.
2. Masukkan email akun Anda, lalu kirim.
3. Buka email Anda dan klik tautan reset di dalamnya. Periksa folder spam kalau belum datang.
4. Buat kata sandi baru minimal 10 karakter dengan huruf besar, huruf kecil, dan angka. Kata sandi baru harus berbeda dari kata sandi lama.
5. Masuk kembali dengan kata sandi baru.

Hal penting soal tautan reset:

- Tautan hanya berlaku **30 menit**. Lewat dari itu, minta tautan baru.
- Tautan hanya bisa dipakai **satu kali**. Sesudah dipakai, tautan yang sama tidak berlaku lagi.
- Kalau halaman membuka pesan tautan tidak berlaku, artinya tautan sudah dipakai atau kedaluwarsa. Minta tautan baru dari halaman lupa kata sandi.
- Kalau Anda menerima email reset padahal tidak memintanya, abaikan saja. Kata sandi Anda tidak berubah selama tautan itu tidak dibuka dan dipakai. Jangan meneruskan email itu ke siapa pun.

Karena tautan reset dikirim ke email, keamanan email Anda sama pentingnya dengan keamanan PesanPro. Aktifkan verifikasi dua langkah di email Anda.

## Kunci rahasia yang tidak boleh dibagikan

Selain kata sandi, akun Anda punya beberapa kunci lain. Semuanya hanya ditampilkan **satu kali** saat dibuat. Sesudah halaman ditutup, PesanPro hanya menampilkan potongan awalnya dan tidak bisa menampilkannya lagi.

| Kunci | Bentuknya | Dipakai untuk |
| --- | --- | --- |
| API key | diawali `wag_` | Programmer memanggil API PesanPro |
| Token integrasi | diawali `ppint_` | Plugin form WordPress dan integrasi tanpa kode |
| Secret webhook | ditampilkan saat webhook dibuat | Memeriksa kiriman webhook benar dari PesanPro |
| QR dan kode pairing | gambar QR / kode 8 karakter | Menautkan nomor WhatsApp Anda |

Aturannya sama untuk semuanya:

1. Jangan kirim lewat chat, email, atau tangkapan layar.
2. Jangan tempel di kode yang diunggah ke tempat publik, misalnya repositori GitHub terbuka atau halaman website.
3. API key dan secret webhook disimpan di environment variable server, bukan di dalam kode. Rinciannya ada di [05 — API untuk developer](05-api-developer.md) dan [06 — Webhook](06-webhook.md).
4. Buat kunci dengan izin sekecil kebutuhan. Kunci untuk mengirim pesan tidak perlu izin menghapus apa pun.
5. Beri tanggal kedaluwarsa pada API key dan token integrasi bila tersedia, supaya kunci lama mati sendiri.

## Kalau kunci terlanjur bocor

Jangan menunggu. Kunci yang bocor harus dicabut, karena mengganti kata sandi saja tidak mematikan API key atau token.

1. **API key bocor:** buka menu **Kunci API**, cabut kunci itu, lalu buat kunci baru dan perbarui di server Anda.
2. **Token integrasi bocor:** buka menu **Integrasi**, cabut token itu di daftar token, buat token baru, lalu pasang token baru di plugin Anda. Token yang dicabut langsung tidak bisa dipakai.
3. **Secret webhook bocor:** lakukan rotasi secret di dashboard, lalu perbarui environment variable server Anda. Secret lama masih berlaku 24 jam untuk masa peralihan.
4. **QR atau kode pairing bocor:** buka WhatsApp di ponsel, masuk **Pengaturan → Perangkat tertaut**, lalu keluarkan perangkat yang tidak Anda kenali. Sesudah itu sambungkan ulang PesanPro dengan QR baru, lihat [16 — Perangkat dan QR](16-perangkat-dan-qr.md).
5. **Kata sandi bocor:** ganti kata sandi dari menu **Pengaturan**, atau pakai lupa kata sandi kalau Anda sudah tidak bisa masuk.

Sesudah mencabut kunci, periksa menu **Antrian Pesan** untuk melihat apakah ada kiriman yang bukan dari Anda. Kalau ada, segera hubungi admin lewat menu **Bantuan**.

## Sesi login yang aman

- Selalu keluar (logout) sesudah memakai komputer bersama, misalnya komputer kasir atau warnet.
- Jangan centang simpan kata sandi di browser komputer bersama.
- Pastikan alamat di browser benar `pesanpro.kingofcoding.my.id` sebelum memasukkan kata sandi. Halaman tiruan dengan alamat mirip adalah cara penipuan paling umum.
- PesanPro tidak pernah meminta kata sandi, kode OTP, QR, atau kode pairing lewat WhatsApp, telepon, atau email. Kode OTP pendaftaran hanya Anda ketik sendiri di halaman pendaftaran.

## Kesalahan umum

**Kata sandi baru ditolak saat daftar atau reset.** Syaratnya minimal 10 karakter, ada huruf besar, huruf kecil, dan angka. Kata sandi seperti `tokosaya123` ditolak karena tidak ada huruf besar.

**Tautan reset tidak berlaku.** Tautan sudah lewat 30 menit atau sudah pernah dipakai. Minta tautan baru, lalu segera pakai.

**Email reset tidak datang.** Periksa folder spam dan pastikan email yang dimasukkan sama dengan email pendaftaran. Tunggu sebentar sebelum meminta lagi.

**API key hilang.** Secret hanya ditampilkan sekali dan tidak bisa dilihat lagi. Cabut kunci lama, buat kunci baru, lalu perbarui di server Anda.

**Ada perangkat tertaut yang tidak dikenal di WhatsApp.** Keluarkan perangkat itu dari **WhatsApp → Pengaturan → Perangkat tertaut**, lalu ganti kata sandi PesanPro dan sambungkan ulang dengan QR baru.

## Tanya jawab

**Apakah admin bisa melihat kata sandi saya?** Tidak. Kata sandi disimpan dalam bentuk teracak dan tidak bisa dibaca kembali, termasuk oleh admin. Karena itu admin tidak bisa menyebutkan kata sandi Anda; jalan satu-satunya adalah tautan reset ke email Anda.

**Karyawan saya resign, apa yang harus dilakukan?** Ganti kata sandi akun, cabut API key dan token integrasi yang pernah ia pegang, lalu periksa perangkat tertaut di WhatsApp.

**Boleh memakai kata sandi yang sama dengan email?** Tidak boleh. Kalau email bocor, penipu bisa mengambil alih PesanPro lewat tautan reset.

**Saya curiga akun dipakai orang lain, mulai dari mana?** Ganti kata sandi, cabut semua API key dan token integrasi, keluarkan perangkat tertaut yang tidak dikenal di WhatsApp, lalu periksa Antrian Pesan. Kalau masih ada yang aneh, hubungi admin lewat menu **Bantuan**.

Panduan terkait: [16 — Perangkat dan QR](16-perangkat-dan-qr.md), [11 — Model autentikasi API](11-model-autentikasi-api.md), [08 — Troubleshooting dan FAQ](08-troubleshooting-faq.md).
