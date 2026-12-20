# Integrasi tanpa kode: WordPress dan Google Forms kirim WhatsApp otomatis

## Ringkasan

Panduan ini untuk pemilik toko atau website yang mau kirim WhatsApp otomatis tanpa membangun aplikasi sendiri. Contohnya: ada yang isi form, WhatsApp langsung terkirim. Ada pesanan baru di WooCommerce, pembeli langsung dapat kabar.

Yang didukung:

| Sumber | Plugin/connector | Tipe token yang harus dibuat |
| --- | --- | --- |
| Contact Form 7 | Plugin PesanPro CF7 | `Contact Form 7` |
| WooCommerce | Plugin PesanPro WooCommerce | `WooCommerce` |
| Elementor Form | Plugin PesanPro Elementor | `WordPress (form kustom)` |
| Google Forms | Connector Apps Script | `Google Forms` |
| Form WordPress lain | Kirim sendiri lewat API integrasi | `WordPress (form kustom)` |

Semua integrasi memakai **integration token** yang diawali `ppint_`. Token ini bukan API key. API key diawali `wag_` dan hanya untuk programmer yang memanggil REST API. Keduanya tidak bisa saling menggantikan. Kalau plugin diisi API key, kiriman akan ditolak.

Alamat PesanPro yang dipakai di semua pengaturan plugin:

```text
https://wagateway.kingofcoding.my.id
```

Tulis persis seperti itu, tanpa garis miring di akhir.

## Langkah 1: buat token integrasi

Token dibuat di dashboard PesanPro, bukan di WordPress.

1. Buka menu **Integrasi**, lalu **Token Integrasi**.
2. Di kartu **Buat token integrasi**, isi:
   - **Nama**: penanda untuk Anda, contoh `Notifikasi Contact Form 7`.
   - **Tipe integrasi**: pilih sesuai tabel di atas. Tipe harus benar. Token Contact Form 7 tidak bisa dipakai plugin WooCommerce, dan seterusnya.
   - **Perangkat WhatsApp**: perangkat yang akan mengirim pesan. Kalau daftarnya kosong, tambahkan perangkat dulu di menu **Perangkat & QR**.
   - **Tanggal kedaluwarsa**: boleh dikosongkan. Kalau diisi, token berhenti bekerja sesudah tanggal itu. Mengisi tanggal kedaluwarsa lebih aman.
3. Bagian **Mapping** boleh dikosongkan dulu. Isinya dijelaskan di bawah.
4. Klik **Buat token**.
5. Token `ppint_...` tampil di kartu **Salin secret sekarang**. Salin dan simpan di tempat aman, lalu klik **Sembunyikan**.

Token hanya ditampilkan **sekali**. Sesudah halaman ditutup, yang tampil hanya potongan awalnya. Kalau token hilang, buat token baru lalu cabut token lama di kartu **Daftar token** dengan tombol **Cabut**. Token yang dicabut langsung tidak bisa dipakai.

Satu token terikat ke satu perangkat WhatsApp dan satu tipe integrasi. Satu token bisa melayani banyak form dengan isi pesan berbeda, karena isi pesan diatur di sisi WordPress.

## Langkah 2: tentukan nomor tujuan

Ini keputusan terpenting sebelum pasang plugin. Ada dua cara:

**Nomor tetap (static recipient).** Semua pesan masuk ke satu nomor, biasanya nomor admin. Cara ini paling aman untuk mulai. Pengisi form tidak bisa menentukan pesan dikirim ke siapa.

**Nomor dari field form (recipient field).** Pesan dikirim ke nomor yang diisi pengunjung form, contohnya ucapan terima kasih ke pelanggan. Cara ini berguna, tapi form publik bisa disalahgunakan bot: kuota pesan Anda terbakar dan WhatsApp terkirim ke nomor orang lain memakai perangkat Anda. Kalau memakai cara ini, **wajib pasang captcha** atau anti-spam bawaan form Anda, dan pantau kuota paket Anda.

Aturannya sederhana: kalau nomor tetap terisi, nomor dari field form diabaikan.

Mapping di token juga punya tiga isian:

| Isian | Artinya |
| --- | --- |
| `staticRecipient` | Nomor tetap. Menang atas field penerima. |
| `recipientField` | Nama field form yang berisi nomor WhatsApp pengisi form. |
| `messageTemplate` | Template pesan yang membungkus pesan dari plugin, contoh `Pesan baru: {{message}}`. |

## Contact Form 7

Yang dibutuhkan: WordPress 6.7+, PHP 7.4+, Contact Form 7 aktif, dan WP-Cron berjalan.

1. Buat token tipe **Contact Form 7** seperti langkah di atas.
2. Di dashboard PesanPro, buka **Integrasi → Kunci API**, cari kartu **Plugin WordPress**, unduh ZIP Contact Form 7. Alamat langsungnya: `https://wagateway.kingofcoding.my.id/api/public/plugin/wordpress`
3. Di WordPress, buka **Plugins → Add New → Upload Plugin**, pilih ZIP-nya, klik **Install Now**, lalu aktifkan.
4. Buka **Settings → PesanPro CF7**.
5. Isi **PesanPro base URL** dengan `https://wagateway.kingofcoding.my.id`.
6. Simpan token. Cara paling aman, tambahkan di `wp-config.php`:

   ```php
   define( 'PESANPRO_CF7_TOKEN', 'ppint_xxxxxxxxxxxxxxxx' );
   ```

   Atau isi sekali di kolom token pada halaman pengaturan. Token tidak akan ditampilkan lagi sesudah disimpan.
7. Tentukan nomor tujuan:
   - Untuk notifikasi ke admin, isi **Static recipient** dengan nomor admin.
   - Untuk kirim ke pengisi form, isi **Recipient field** dengan nama field nomor WhatsApp di form Anda, contoh `whatsapp`. Nama field yang ada di form ditampilkan di bawah kolom ini. Salin dari situ, jangan dikira-kira. Pasang captcha di form.
8. **Form ID** boleh dikosongkan supaya semua form diproses. Isi hanya kalau satu form saja yang boleh mengirim WhatsApp.
9. Simpan, kirim form uji, lalu buka **Antrian Pesan** di PesanPro untuk memastikan pesannya masuk.

Isi pesan per form diatur di tab **PesanPro** pada editor Contact Form 7. Contoh:

```text
Halo {{field:nama}}, terima kasih sudah menghubungi {{formTitle}}.
Pesan: {{field:pesan}}
```

Placeholder yang bisa dipakai: `{{field:nama}}` untuk isi field, `{{all_fields}}` untuk semua field, `{{formTitle}}`, `{{formId}}`, `{{submissionId}}`, `{{submittedAt}}`, dan `{{site}}`. Tulis `{{field:nama}}`, bukan `[nama]` seperti mail-tag. Kalau kolom pesan dikosongkan, plugin memakai pesan bawaan berisi judul form dan daftar field. Pesan dibatasi 4.096 karakter.

## WooCommerce

Yang dibutuhkan: WordPress 6.7+, PHP 7.4+, WooCommerce aktif, WP-Cron berjalan.

1. Buat token tipe **WooCommerce**.
2. Unduh ZIP WooCommerce dari kartu **Plugin WordPress**, atau langsung dari `https://wagateway.kingofcoding.my.id/api/public/plugin/woocommerce`. Unggah dan aktifkan seperti plugin biasa.
3. Buka **Settings → PesanPro WooCommerce**.
4. Isi **PesanPro base URL** dengan `https://wagateway.kingofcoding.my.id`.
5. Simpan token, disarankan di `wp-config.php`:

   ```php
   define( 'PESANPRO_WOO_TOKEN', 'ppint_xxxxxxxxxxxxxxxx' );
   ```

6. Tentukan nomor tujuan. Isi **Static recipient** kalau semua kabar pesanan masuk ke admin. Kosongkan kalau kabar dikirim ke nomor billing pembeli.
7. Tulis isi pesan untuk tiap status pesanan, lalu simpan.
8. Buat pesanan uji, ubah statusnya dari `pending` ke `processing`, lalu cek **Antrian Pesan** di PesanPro.

Status yang bisa dikirimi pesan: pesanan baru dibuat, dibayar (`processing`), selesai (`completed`), dibatalkan (`cancelled`), dan refund (`refunded`). Status lain di luar daftar tidak aktif secara bawaan supaya pembeli tidak menerima kabar dobel. Centang atau hapus centang di halaman pengaturan untuk mengubahnya. Kolom pesan yang dikosongkan memakai teks bawaan plugin.

Contoh isi pesan pesanan dibayar:

```text
Halo {{customerName}}, pembayaran pesanan #{{orderNumber}} sebesar {{orderTotal}} {{currency}} sudah kami terima.
Item: {{items}}
```

Placeholder lain: `{{orderId}}`, `{{customerPhone}}`, `{{customerEmail}}`, `{{paymentMethod}}`, `{{shippingMethod}}`, `{{status}}`, `{{event}}`, `{{billingCity}}`, `{{shippingCity}}`, `{{site}}`, `{{submittedAt}}`, dan `{{all_fields}}`.

Satu pesanan dan satu status hanya mengirim satu pesan. Status yang berubah bolak-balik tidak mengirim pesan yang sama dua kali.

## Elementor Form

Yang dibutuhkan: WordPress 6.7+, PHP 7.4+, Elementor Pro dengan widget Form aktif, WP-Cron berjalan.

Penting: Elementor memakai token tipe **WordPress (form kustom)**. Tidak ada tipe token khusus Elementor.

1. Buat token tipe **WordPress (form kustom)**.
2. Unduh ZIP Elementor Form dari kartu **Plugin WordPress**, atau langsung dari `https://wagateway.kingofcoding.my.id/api/public/plugin/elementor`. Unggah dan aktifkan.
3. Buka **Settings → PesanPro Elementor**.
4. Isi **PesanPro base URL** dengan `https://wagateway.kingofcoding.my.id` dan simpan token, disarankan di `wp-config.php`:

   ```php
   define( 'PESANPRO_ELEMENTOR_TOKEN', 'ppint_xxxxxxxxxxxxxxxx' );
   ```

5. Isi **Default recipient field ID** dengan ID field nomor WhatsApp di form Elementor, contoh `whatsapp`. Ini ID field, bukan label yang dilihat pengunjung. Atau pakai nomor tetap untuk notifikasi admin, dan pasang captcha kalau nomor tujuan dari field form.
6. Di tabel **Daftar form**, tambahkan satu baris per form: nama form harus sama persis dengan **Form Name** di widget Elementor, field penerima bila berbeda, dan isi pesan khusus form itu.
7. Kirim form uji, lalu cek **Antrian Pesan** di PesanPro.

Secara bawaan hanya form yang ada di daftar yang diproses. Ubah ke **Semua form Elementor** hanya kalau semua form memang boleh mengirim WhatsApp.

Contoh isi pesan:

```text
Halo {{field:nama}}, permintaan dari {{formTitle}} sudah kami terima.
Pesan: {{field:pesan}}
```

Placeholder: `{{field:nama}}` memakai ID field, `{{all_fields}}`, `{{formTitle}}`, `{{formId}}`, `{{submissionId}}`, `{{submittedAt}}`, dan `{{site}}`.

## Google Forms

Google Forms memakai connector Apps Script, bukan plugin WordPress.

1. Buat token tipe **Google Forms**.
2. Unduh connector dari `https://wagateway.kingofcoding.my.id/api/public/integration/google-forms`. ZIP-nya berisi `Code.gs`, `appsscript.json`, dan README ringkas.
3. Buka form Anda, masuk **Extensions → Apps Script**.
4. Ganti isi `Code.gs` dan `appsscript.json` dengan isi file dari ZIP.
5. Buka **Project Settings → Script Properties**, isi:
   - `PESANPRO_BASE_URL` = `https://wagateway.kingofcoding.my.id`
   - `PESANPRO_TOKEN` = token `ppint_...` Anda
   - `PESANPRO_STATIC_RECIPIENT` = nomor tetap tujuan, atau `PESANPRO_RECIPIENT_FIELD` = judul pertanyaan nomor WhatsApp
   - `PESANPRO_MESSAGE_TEMPLATE` = isi pesan, boleh dikosongkan
6. Jalankan fungsi `pesanProInstallTrigger()` satu kali dan setujui izin Google.
7. Jalankan `pesanProCheckConfiguration()` untuk memeriksa pengaturan.
8. Kirim satu response uji dari form, lalu cek **Antrian Pesan** di PesanPro.

Contoh isi `PESANPRO_MESSAGE_TEMPLATE`:

```text
Halo {{field:Nama Lengkap}}, pendaftaran {{formTitle}} sudah kami terima.
Layanan: {{field:Layanan}}
```

`{{field:...}}` memakai judul pertanyaan persis seperti tertulis di form. Placeholder lain: `{{all_fields}}`, `{{formTitle}}`, `{{formId}}`, `{{responseId}}`, `{{submittedAt}}`, dan `{{respondentEmail}}`.

Jangan menaruh token di dalam kode Apps Script dan jangan membagikan project-nya. Token cukup di Script Properties.

## Form WordPress lain (kirim sendiri)

Kalau form plugin Anda tidak ada di daftar, developer bisa mengirim sendiri ke alamat ini dengan token tipe **WordPress (form kustom)**:

```text
POST https://wagateway.kingofcoding.my.id/api/v1/integrations/wordpress
```

Header wajib:

```http
x-integration-token: ppint_xxxxxxxxxxxxxxxx
Content-Type: application/json
Idempotency-Key: form-12345
```

Isi request:

```json
{
  "submissionId": "form-12345",
  "recipient": "628123456789",
  "message": "Pesan baru dari Ayu: minta penawaran.",
  "site": "https://toko-anda.com"
}
```

`Idempotency-Key` harus tetap sama untuk kejadian yang sama. Kalau request diulang karena jaringan putus, PesanPro mengenali kunci yang sama dan tidak mengirim pesan dua kali. Kejadian baru harus memakai kunci baru.

## Antrean dan kegagalan di WordPress

Plugin WordPress menyimpan kiriman di antrean lokal, lalu WP-Cron yang mengirimnya ke PesanPro. Kalau PesanPro atau jaringan sedang bermasalah, plugin mencoba ulang sampai delapan kali.

Halaman pengaturan plugin menampilkan hitungan antrean: pending, retrying, failed, dan sent, beserta alasan gagalnya. Sesudah penyebabnya diperbaiki, klik **Coba kirim ulang yang gagal**. Kiriman yang sudah failed tidak dicoba ulang sendiri.

Kalau WP-Cron di hosting Anda mati, antrean tidak akan bergerak. Tambahkan cron server:

```bash
*/5 * * * * curl -s https://toko-anda.com/wp-cron.php?doing_wp_cron > /dev/null 2>&1
```

lalu tambahkan di `wp-config.php`:

```php
define( 'DISABLE_WP_CRON', true );
```

## Kesalahan umum

**401, token ditolak.** Token salah tipe, sudah dicabut, kedaluwarsa, atau tersalin tidak lengkap. Buat token baru dengan tipe yang benar, lalu perbarui token di WordPress. Ingat, Elementor memakai tipe WordPress (form kustom).

**403, paket tidak mencakup integrasi.** Periksa paket Anda di menu **Tagihan**.

**404, alamat salah.** Base URL harus persis `https://wagateway.kingofcoding.my.id`, tanpa garis miring di akhir dan tanpa tambahan path.

**422 atau recipient_missing, nomor tujuan kosong atau tidak valid.** Nama field penerima tidak cocok dengan nama field di form, atau nomor billing pembeli kosong. Samakan nama field-nya, atau isi nomor tetap.

**network_error, server tidak bisa dihubungi.** Biasanya firewall hosting memblokir koneksi keluar dari WordPress. Minta hosting membuka akses HTTPS keluar ke `pesanpro.kingofcoding.my.id`.

**Pesan terkirim dua kali.** Periksa apakah form yang sama diproses dua plugin, atau status pesanan WooCommerce berubah bolak-balik. Untuk kirim sendiri, pastikan `Idempotency-Key` tetap sama untuk kejadian yang sama.

**Kuota cepat habis.** Form publik tanpa captcha bisa disalahgunakan bot, apalagi kalau nomor tujuan diambil dari field form. Pasang captcha, pertimbangkan nomor tetap, dan pantau pemakaian di dashboard.

## Menghentikan integrasi

Cara tercepat: cabut token di menu **Integrasi → Token Integrasi**, tombol **Cabut** pada token itu. Token langsung tidak bisa dipakai, walau plugin masih terpasang.

Menonaktifkan plugin juga menghentikan kiriman dari WordPress. Data plugin tidak dihapus otomatis saat uninstall. Kalau ingin menghapus data plugin sekalian, tambahkan konstanta penghapus data sebelum uninstall, contoh untuk Contact Form 7:

```php
define( 'PESANPRO_CF7_REMOVE_DATA', true );
```

Nama konstantanya mengikuti plugin: `PESANPRO_WOO_REMOVE_DATA` untuk WooCommerce dan `PESANPRO_ELEMENTOR_REMOVE_DATA` untuk Elementor.

## Tanya jawab

**Token integrasi sama dengan API key?** Tidak. Token integrasi diawali `ppint_`, hanya untuk plugin dan connector, terikat satu perangkat. API key diawali `wag_`, untuk programmer yang memanggil REST API.

**Satu token bisa untuk banyak form?** Bisa, selama tipe integrasinya sama dan perangkat pengirimnya sama. Isi pesan berbeda diatur di tiap form.

**Nomor tujuan formatnya bagaimana?** Tulis nomor WhatsApp lengkap, contoh `628123456789`. Nomor yang diawali `08` juga dikenali dan diubah ke format `62`.

**Token bocor, harus bagaimana?** Cabut token itu di dashboard sekarang juga, buat token baru, lalu perbarui token di WordPress atau Apps Script.

**Perlu memberi tahu pelanggan soal data mereka?** Ya. Isi form pelanggan diteruskan ke PesanPro untuk dikirim sebagai WhatsApp. Sebutkan itu di kebijakan privasi situs Anda.
