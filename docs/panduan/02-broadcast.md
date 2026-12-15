# 02 — Broadcast: kirim satu pesan ke banyak pelanggan

Broadcast adalah mengirim satu pesan yang sama ke banyak nomor WhatsApp sekaligus, dengan jeda antar pesan supaya nomor Anda aman. Cocok untuk promo, pengumuman, dan pengingat. Panduan ini untuk dashboard; developer yang ingin mengirim lewat API bisa membaca [05 — API untuk developer](05-api-developer.md).

## Sebelum mulai

Pastikan tiga hal ini:

1. Perangkat WhatsApp Anda berstatus **Connected** di menu **Perangkat & QR**.
2. Kuota pesan masih cukup. Satu penerima memakai satu kuota pesan. Broadcast ke 50 orang memakai 50 kuota.
3. Penerima sudah setuju menerima pesan dari Anda. Mengirim ke orang yang tidak kenal adalah penyebab utama nomor diblokir WhatsApp.

Batas broadcast tiap paket:

| Paket | Broadcast per bulan | Penerima per broadcast | Pesan per bulan | Jeda minimum antar pesan |
| --- | --- | --- | --- | --- |
| Masa coba | 4 | 50 | 500 | 5 detik |
| Starter | 50 | 500 | 3.000 | 5 detik |
| Bisnis | 200 | 1.500 | 12.000 | 3 detik |
| Pro | 500 | 3.000 | 40.000 | 2 detik |

Dua batas berlaku bersamaan: jumlah broadcast dan kuota pesan. Contohnya masa coba hanya 4 kali broadcast dan 500 pesan; mana yang habis duluan, itu yang menghentikan Anda.

## Langkah membuat broadcast

1. Buka menu **Kirim Massal**, tab **Buat**.
2. Pilih perangkat pengirim yang statusnya Connected.
3. Beri nama broadcast yang mudah dicari lagi, misalnya `Promo Jumat 20 Des`.
4. Masukkan nomor penerima, satu nomor per baris. Format yang diterima: `628123456789`, `+62 812-3456-789`, atau `0812-3456-789`. Nomor yang sama ditulis dua kali otomatis dihitung satu kali, dan nomor grup dilewati.
5. Atau impor dari file CSV: klik **Import CSV**, atau unduh dulu contohnya lewat **Unduh contoh CSV**. File maksimal 2 MB, baris pertama adalah judul kolom, dan harus ada kolom nomor seperti `phone` atau `nomor_wa`.
6. Tulis isi pesan. Maksimal 4.096 karakter.
7. Atur **Delay minimum** dan **Delay maksimum** dalam detik. Ini jeda acak antar pesan. Untuk keamanan nomor, pakai 20 sampai 30 detik, terutama untuk nomor baru. Jeda tidak boleh lebih kecil dari batas minimum paket Anda.
8. Klik **Preview** untuk melihat contoh pesan yang akan diterima pelanggan pertama. Periksa sapaan, isi, dan tautan.
9. Kalau sudah benar, klik **Simpan & antrekan**. Broadcast masuk antrean dan dikirim bertahap sesuai jeda.
10. Pantau hasilnya di tab **Riwayat** dan rincian per penerima di menu **Antrian Pesan**.

Status broadcast yang akan Anda lihat: **QUEUED** menunggu, **RUNNING** sedang mengirim, **COMPLETED** selesai diantrekan, **FAILED** gagal, **CANCELLED** dibatalkan. Status per penerima ada di Antrian Pesan: **SENT** terkirim, **DELIVERED** sampai, **READ** dibaca, **FAILED** gagal.

Penting soal kuota: kuota pesan dipotong saat broadcast dibuat, sejumlah penerima yang valid. Periksa daftar penerima dan isi pesan sebelum klik Simpan & antrekan, karena broadcast yang sudah berjalan tidak bisa ditarik kembali dan kuotanya tidak kembali otomatis bila pengiriman gagal di tengah jalan. Kalau perangkat terputus saat broadcast berjalan, sambungkan lagi secepatnya supaya sisa antrean lanjut terkirim.

## Personalisasi pesan

Dari file CSV, kolom selain nomor bisa dipakai di isi pesan dengan tanda kurung ganda. Contoh file CSV:

```csv
phone,name,invoice_no
628123456789,Ayu,INV-001
628987654321,Budi,INV-002
```

Isi pesan:

```text
Halo {{name}}, pesanan {{invoice_no}} sudah kami kirim hari ini. Terima kasih sudah berbelanja.
```

Ayu menerima pesan dengan namanya dan nomor invoice-nya sendiri. Kalau pesan memakai `{{name}}` tetapi file CSV tidak punya kolom `name`, broadcast ditolak; perbaiki file-nya dulu.

Anda juga bisa membuat variasi sapaan dengan spintax, ditulis `{Halo|Hai|Selamat pagi}`. Setiap penerima mendapat salah satu variasi, jadi pesan tidak identik semua.

## Daftar jangan kirim

Nomor yang tidak boleh dikirimi broadcast masuk daftar jangan kirim, dan otomatis dilewati di broadcast berikutnya.

1. Pelanggan yang membalas **STOP**, **UNSUBSCRIBE**, **BERHENTI**, atau **BATAL LANGGANAN** otomatis masuk daftar ini.
2. Anda juga bisa menambah atau menghapus nomor manual di tab **Jangan kirim** pada menu Kirim Massal.
3. Selalu sediakan cara berhenti di pesan promo, misalnya: `Balas STOP untuk berhenti menerima promo.`

## Mengirim gambar atau file

Broadcast bisa menyertakan satu gambar, video, audio, atau dokumen kecil. Pakai file yang ringan supaya cepat terkirim dan tidak membebani penerima. File yang Anda unggah dihapus maksimal 24 jam sesudah diunggah, jadi unggah dekat dengan waktu kirim, bukan jauh hari sebelumnya. Untuk pengumuman rutin, teks saja biasanya paling aman dan paling cepat dibaca.

## Contoh nyata

Warung kopi Pak Dedi punya 120 pelanggan tetap yang setuju menerima promo. Ia memakai paket Starter. Hari Jumat ia membuat broadcast `Promo Jumat`, mengimpor CSV berisi nomor dan nama, menulis pesan `{Halo|Hai} {{name}}, hari ini beli 2 gratis 1 sampai jam 21.00. Balas STOP untuk berhenti.` Ia mengatur jeda 20–30 detik, memeriksa preview, lalu klik Simpan & antrekan. Kuota terpotong 120 pesan. Sekitar satu jam kemudian tab Riwayat menunjukkan COMPLETED dan Antrian Pesan menunjukkan sebagian besar DELIVERED.

## Kesalahan umum dan solusinya

1. **Broadcast ditolak karena penerima terlalu banyak.** Jumlah penerima melewati batas paket Anda, misalnya lebih dari 50 saat masa coba. Bagi menjadi beberapa broadcast, atau naik paket.
2. **Kuota tidak cukup.** Jumlah penerima lebih besar dari sisa kuota pesan. Kurangi penerima atau naik paket di menu **Tagihan**.
3. **Banyak penerima FAILED.** Periksa perangkat masih Connected, ponsel menyala dan online, dan nomor penerima aktif di WhatsApp. Nomor yang tidak terdaftar di WhatsApp akan gagal.
4. **Pesan berisi `{{name}}` mentah.** Kolom di CSV tidak cocok dengan variabel di pesan. Samakan nama kolomnya, lalu preview lagi sebelum kirim.
5. **Nomor diblokir atau dibatasi WhatsApp.** Biasanya karena mengirim ke orang yang tidak setuju, jeda terlalu cepat, atau nomor baru langsung kirim banyak. Berhenti dulu, lalu mulai lagi perlahan ke pelanggan yang benar-benar setuju.
6. **Ingin membatalkan broadcast yang sedang jalan.** Pesan yang sudah terkirim tidak bisa ditarik. Periksa baik-baik sebelum klik Simpan & antrekan.

## Tanya jawab singkat

**Apakah nomor duplikat kena kuota dua kali?**
Tidak. Nomor yang sama dalam satu broadcast dihitung satu kali.

**Apakah broadcast ke grup bisa?**
Tidak lewat Kirim Massal. Broadcast hanya ke nomor pribadi; nomor grup dilewati.

**Berapa jeda yang aman?**
Mulai dari 20–30 detik, terutama nomor baru. Jeda lebih cepat memang selesai lebih dulu, tetapi risiko nomor dibatasi WhatsApp naik.

**Kapan kuota terpotong?**
Saat broadcast dibuat, sejumlah penerima valid. Karena itu periksa daftar dan preview dulu sebelum mengirim.
