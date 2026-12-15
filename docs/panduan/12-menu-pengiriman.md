# 12 — Menu Pengiriman: pilih alat yang tepat

Di dashboard PesanPro ada lima menu untuk urusan mengirim dan membalas pesan: Kirim Massal, Balasan Otomatis, Jadwal Kirim, Antrian Pesan, dan Integrasi. Panduan ini membantu Anda memilih menu yang benar untuk kebutuhan Anda, dan membaca status pesan tanpa perlu bertanya ke admin.

## Lima menu dan gunanya

| Menu | Untuk apa | Pakai saat |
| --- | --- | --- |
| **Kirim Massal** | Satu pesan ke banyak nomor dengan jeda | Promo, pengumuman, pengingat ke banyak pelanggan |
| **Balasan Otomatis** | Membalas pesan masuk secara otomatis | Pelanggan bertanya harga, alamat, jam buka di luar jam kerja |
| **Jadwal Kirim** | Pesan dikirim pada waktu tertentu, sekali atau berulang | Pengingat tagihan, ucapan, pengumuman terjadwal |
| **Antrian Pesan** | Melihat status setiap pesan keluar | Memastikan pesan terkirim, mencari yang gagal |
| **Integrasi** | Menghubungkan website atau aplikasi lain ke PesanPro | Form website, toko online, atau sistem Anda sendiri yang mengirim pesan |

Semua menu itu mengirim lewat perangkat WhatsApp yang sama dan antrean yang sama. Menutup browser tidak menghentikan pengiriman; prosesnya berjalan di server PesanPro.

## Cara memilih dalam 10 detik

1. Mau kirim ke banyak pelanggan sekarang juga: **Kirim Massal**.
2. Mau pesan keluar nanti pada jam tertentu: **Jadwal Kirim**.
3. Mau pelanggan dibalas otomatis saat chat masuk: **Balasan Otomatis**.
4. Mau tahu pesan sudah sampai atau belum: **Antrian Pesan**.
5. Mau website Anda yang memicu pesan: **Integrasi**.

Untuk mengirim satu pesan tes ke nomor sendiri, pakai Kirim Massal dengan satu penerima. Itu cara tercepat memastikan perangkat Anda sehat.

## Membaca status di Antrian Pesan

Buka **Antrian Pesan** untuk melihat semua pesan keluar dari broadcast, jadwal, balasan otomatis, dan integrasi.

| Status | Arti | Yang perlu Anda lakukan |
| --- | --- | --- |
| **QUEUED** | Menunggu giliran kirim | Tunggu, apalagi bila jeda broadcast panjang |
| **PROCESSING** | Sedang dikirim | Tunggu sebentar |
| **SENT** | Sudah terkirim ke WhatsApp | Tidak ada |
| **DELIVERED** | Sampai ke ponsel penerima | Tidak ada |
| **READ** | Sudah dibaca penerima | Tidak ada |
| **FAILED** | Gagal terkirim | Baca penyebabnya di bawah |
| **CANCELLED** | Dibatalkan sebelum terkirim | Tidak ada |

Pesan yang gagal bisa dicoba lagi dengan tombol **Retry** sesudah penyebabnya diperbaiki. Pesan yang sudah selesai bisa dihapus dari daftar untuk merapikan riwayat; menghapus riwayat tidak menarik pesan yang sudah terkirim.

## Kalau pesan gagal, periksa empat hal ini

1. **Perangkat masih Connected?** Buka **Perangkat & QR**. Kalau terputus, sambungkan lagi; ponsel harus menyala dan online.
2. **Nomor penerima benar?** Nomor harus aktif di WhatsApp dan formatnya benar, misalnya `628123456789`.
3. **Kuota masih ada?** Lihat indikator persen di atas dashboard atau menu **Tagihan**. Kuning berarti lewat 80 persen, merah di atas 95 persen.
4. **Nomor masuk daftar jangan kirim?** Pelanggan yang pernah membalas STOP otomatis dilewati. Periksa tab **Jangan kirim** di menu Kirim Massal.

## Contoh nyata

Sebuah klinik ingin mengingatkan pasien kontrol besok. Admin klinik memakai **Jadwal Kirim** untuk pengingat jam 08.00 ke pasien yang terdaftar. Pasien yang membalas `jadwal` di luar jam kerja dijawab **Balasan Otomatis** dengan jam praktik. Sekali sebulan klinik mengirim promo pemeriksaan lewat **Kirim Massal** ke pasien yang setuju, jeda 20–30 detik. Setiap pagi admin membuka **Antrian Pesan** untuk memastikan tidak ada pengingat yang FAILED.

## Kesalahan umum dan solusinya

1. **Salah menu: promo dikirim lewat Jadwal Kirim satu per satu.** Untuk banyak penerima sekaligus pakai Kirim Massal; Jadwal Kirim untuk waktu kirimnya, bukan jumlah penerimanya.
2. **Balasan Otomatis membalas semua orang di grup.** Atur aturan hanya untuk chat pribadi, bukan grup, dan uji dulu dengan fitur preview sebelum diaktifkan.
3. **Status lama di QUEUED.** Biasanya jeda broadcast memang panjang, atau perangkat terputus. Periksa status perangkat dulu sebelum membuat broadcast baru.
4. **Mengira COMPLETED berarti semua dibaca.** COMPLETED artinya broadcast selesai diantrekan. Bukti sampai dan dibaca ada di Antrian Pesan per penerima: DELIVERED dan READ.
5. **Mencari pesan masuk di Antrian Pesan.** Menu itu hanya pesan keluar. Pesan masuk dibaca di WhatsApp Anda; Balasan Otomatis yang menanganinya secara otomatis.

## Tanya jawab singkat

**Apakah pengiriman berhenti kalau saya tutup browser?**
Tidak. Antrean berjalan di server. Anda bisa tutup browser dan kembali lagi untuk melihat hasilnya.

**Menu mana untuk pengingat berulang tiap minggu?**
Jadwal Kirim, pilih pengulangan mingguan dan zona waktu Anda, biasanya Asia/Jakarta.

**Di mana melihat sisa kuota?**
Indikator persen di atas dashboard, atau menu **Tagihan** untuk rincian paket.

**Isi pesan saya disimpan berapa lama?**
Maksimal 30 hari untuk antrean dan riwayat, lalu dihapus. File media yang diunggah dihapus maksimal 24 jam.
