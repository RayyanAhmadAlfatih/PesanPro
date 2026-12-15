# 14 — Jadwal Kirim

Jadwal Kirim dipakai untuk menyiapkan pesan sekarang dan membiarkan PesanPro mengirimnya nanti pada tanggal dan jam yang Anda tentukan, misalnya pengingat pembayaran besok pagi atau ucapan promo setiap Senin. Anda tidak perlu membuka dashboard pada jam kirimnya. Yang penting, nomor WhatsApp Anda tetap tersambung saat waktunya tiba.

Menu ini ada di dashboard pada **Jadwal Kirim**. Sebagian label di halaman ini masih berbahasa Inggris; panduan ini menyebut label aslinya supaya mudah dicocokkan.

## Dua jenis jadwal

| Jenis | Label di dashboard | Cocok untuk |
| --- | --- | --- |
| Sekali kirim | One time | Pengingat satu kali, ucapan ulang tahun, info acara |
| Berulang | Recurring cron | Pengingat mingguan, sapaan pagi hari kerja, tagihan bulanan |

Jadwal berulang memakai pola waktu bernama cron. Tenang, Anda cukup menyalin contoh di bawah dan mengganti angkanya.

## Batas jumlah jadwal aktif

| Paket | Jadwal aktif bersamaan |
| --- | --- |
| Masa coba | 20 |
| Starter | 20 |
| Bisnis | 100 |
| Pro | Tanpa batas |

Jadwal yang sudah selesai atau dibatalkan tidak dihitung. Setiap pesan yang benar-benar terkirim memakai 1 kuota pesan paket Anda, dihitung pada saat jadwalnya jalan, bukan saat jadwal dibuat.

## Langkah membuat jadwal sekali kirim

1. Buka menu **Jadwal Kirim**, lalu pastikan perangkat WhatsApp yang benar sedang dipilih.
2. Isi **Recipient** dengan nomor tujuan, contoh `628123456789`. Nomor boleh ditulis mulai `08`, PesanPro mengubahnya menjadi `62`.
3. Isi **First run (local time)** dengan tanggal dan jam kirim. Waktunya tidak boleh sudah lewat.
4. Isi **Message** dengan isi pesan, maksimal 4.096 karakter. Kalau melampirkan media, tulisan ini menjadi keterangan media.
5. Periksa **IANA timezone**. Untuk Indonesia bagian barat pilih `Asia/Jakarta`, bagian tengah `Asia/Makassar`, bagian timur `Asia/Jayapura`. Jam yang Anda isi dibaca menurut zona waktu ini, bukan jam server.
6. Pada **Schedule type** pilih **One time**.
7. Bila perlu, lampirkan file pada **Lampiran media (opsional)**. File kecil saja supaya cepat terkirim.
8. Klik **Schedule message**. Jadwal Anda muncul di tab **Active**.

Contoh nyata: toko Anda mau mengingatkan pelanggan bahwa pesanan siap diambil besok pukul 09.00 WIB. Isi nomor pelanggan, tulis "Halo Kak, pesanan Kakak sudah siap diambil di toko mulai pukul 09.00. Terima kasih.", pilih tanggal besok pukul 09.00, zona waktu `Asia/Jakarta`, lalu simpan. Besok pukul 09.00 pesan terkirim sendiri selama perangkat tersambung.

## Langkah membuat jadwal berulang

1. Ikuti langkah sekali kirim di atas. Tanggal dan jam pertama tetap diisi sebagai awal jadwal.
2. Pada **Schedule type** pilih **Recurring cron**.
3. Isi **Cron expression** dengan salah satu pola contoh berikut, atau ubah angkanya.

Pola cron dibaca dari kiri: menit, jam, tanggal, bulan, hari. Tanda `*` artinya "semua". Hari ditulis 0 untuk Minggu sampai 6 untuk Sabtu.

| Pola | Artinya |
| --- | --- |
| `0 9 * * *` | Setiap hari pukul 09.00 |
| `0 9 * * 1-5` | Senin sampai Jumat pukul 09.00 |
| `30 7 * * 1` | Setiap Senin pukul 07.30 |
| `0 8 1 * *` | Tanggal 1 setiap bulan pukul 08.00 |
| `0 19 * * 5` | Setiap Jumat pukul 19.00 |

Contoh nyata: pengingat tagihan bulanan ke pelanggan tetap. Pakai pola `0 8 1 * *` dan zona waktu `Asia/Jakarta`, pesannya terkirim tanggal 1 setiap bulan pukul 08.00 WIB. Setiap kali terkirim memakai 1 kuota pesan.

## Kalau jam kirim terlewat

Kadang jadwal tidak bisa jalan tepat waktu, misalnya perangkat sedang putus. Pilihan **Missed-run policy** menentukan kelanjutannya:

- **Send late** (pilihan awal): pesan tetap dikirim begitu bisa, walaupun terlambat.
- **Skip occurrence**: kiriman yang terlewat dilewati. Jadwal berulang lanjut ke waktu berikutnya.
- **Cancel schedule**: jadwal dibatalkan seluruhnya.

**Grace period (seconds)** adalah batas keterlambatan yang masih dianggap tepat waktu, awalnya 300 detik atau 5 menit. Untuk kebanyakan usaha, biarkan dua pilihan ini apa adanya.

## Mengubah dan membatalkan jadwal

1. Buka tab **Active** di halaman Jadwal Kirim.
2. Klik **Edit** untuk mengubah nomor, isi pesan, atau waktunya, lalu simpan.
3. Klik **Cancel** untuk membatalkan. Jadwal berhenti dan tidak akan terkirim lagi. Riwayatnya tetap bisa dilihat di tab **History**.

Jadwal yang sudah selesai terkirim atau sudah dibatalkan tidak bisa diubah. Buat jadwal baru bila masih perlu. Membatalkan hanya menghentikan kiriman berikutnya; pesan yang sudah masuk antrean kirim tidak bisa ditarik kembali.

## Media pada pesan terjadwal

File yang dilampirkan disimpan PesanPro sampai jadwalnya terkirim, lalu dihapus paling lambat 24 jam sesudahnya. Jadi Anda boleh menjadwalkan kiriman berisi foto katalog untuk minggu depan; filenya tidak hilang sebelum waktunya. Di luar jadwal, file unggahan biasa dihapus maksimal 24 jam sejak diunggah, karena PesanPro bukan tempat menyimpan file.

## Kesalahan umum

- **Zona waktu salah.** Jam 09.00 dengan zona `Asia/Makassar` terkirim pukul 08.00 WIB. Periksa zona waktu sebelum menyimpan, terutama bila Anda atau pelanggan berada di wilayah waktu berbeda.
- **Waktu sudah lewat.** Jadwal dengan waktu lampau ditolak. Periksa tanggalnya, kesalahan paling sering adalah salah bulan.
- **Perangkat putus saat jam kirim.** Pesan tidak bisa terkirim. Jaga ponsel tetap menyala, ada internet, dan WhatsApp tersambung. Periksa status di menu **Perangkat & QR**.
- **Pola cron salah ketik.** Pola harus tepat lima bagian dipisah spasi. Salin contoh di panduan ini lalu ubah angkanya saja.
- **Kuota pesan habis.** Jadwal tetap tersimpan, tetapi kirimannya gagal saat kuota paket habis. Periksa sisa kuota di menu **Tagihan**.
- **Mengira satu jadwal bisa ke banyak nomor.** Satu jadwal hanya untuk satu nomor tujuan. Untuk banyak penerima sekaligus, pakai menu **Kirim Massal**.

## Tanya jawab

**Apakah saya harus membuka dashboard pada jam kirim?**
Tidak. Jadwal berjalan sendiri di server PesanPro. Syaratnya perangkat WhatsApp Anda tersambung dan kuota pesan masih ada.

**Kapan kuota pesan berkurang?**
Saat jadwalnya jalan dan pesan masuk antrean kirim, bukan saat jadwal dibuat. Jadwal yang dibatalkan sebelum waktunya tidak memakai kuota.

**Bisakah jadwal dikirim ke grup WhatsApp?**
Bisa, isi Recipient dengan alamat grup. Untuk kebanyakan usaha, kirim ke nomor pribadi pelanggan lebih aman dan tidak mengganggu anggota grup lain.

**Jadwal berulang berhenti sendiri?**
Tidak. Jadwal berulang jalan terus sampai Anda membatalkannya. Biasakan memeriksa tab Active sebulan sekali supaya tidak ada pengingat lama yang masih jalan.

**Pesan terjadwal gagal, di mana melihat sebabnya?**
Di kartu jadwal pada tab History ada status dan kode kesalahannya, dan di menu **Antrian Pesan** ada riwayat kirimannya. Penyebab tersering: perangkat putus, nomor tujuan tidak terdaftar di WhatsApp, atau kuota habis.
