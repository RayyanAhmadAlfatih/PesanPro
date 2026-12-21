# 18 — Katalog

Katalog adalah daftar produk dan harga usaha Anda yang bisa dibuka pelanggan lewat satu link. Pelanggan memilih produk di halaman katalog, lalu pesanannya masuk ke WhatsApp Anda dalam format yang sudah rapi. Pelanggan tidak perlu memasang aplikasi dan tidak perlu daftar akun.

Menu ini ada di dashboard pada **Katalog**.

## Cara mengaktifkan katalog

1. Buka menu **Katalog**.
2. Isi **nama usaha** Anda. Nama ini yang dilihat pelanggan di halaman katalog.
3. Periksa **alamat katalog**. Alamat ini menjadi link katalog Anda, contoh `pesanpro.kingofcoding.my.id/k/namausaha`. Alamat bisa diubah, asal belum dipakai usaha lain.
4. Isi **nomor WhatsApp terima order**. Ke nomor inilah pesanan pelanggan masuk. Pakai nomor usaha Anda.
5. Isi **ongkir rata** bila Anda memakai ongkir tetap untuk semua alamat, misalnya Rp10.000. Isi 0 bila ongkir ditanyakan ke admin dulu, nanti Anda yang memberi tahu ongkirnya lewat chat.
6. Nyalakan katalog, lalu simpan.

Katalog hanya jalan selama langganan Anda aktif. Kalau masa coba atau paket Anda habis, halaman katalog berhenti menerima pesanan sampai Anda perpanjang di menu **Tagihan**.

## Cara membuat katalog terasa seperti toko Anda

Di bagian **Tampilan katalog** pada menu **Katalog**, Anda bisa mengatur:

1. **Deskripsi toko**, kalimat singkat di bawah nama usaha, misalnya jenis produk yang Anda jual. Maksimal 280 huruf dan boleh dikosongkan.
2. **Link logo toko** dan **link banner atas**. Keduanya memakai link gambar yang diawali `https://`, sama seperti foto produk. PesanPro tidak menyimpan file gambar, jadi gambarnya harus sudah ada di internet. Boleh dikosongkan, katalog tetap jalan dengan inisial nama usaha. Ukuran yang disarankan: logo **512 x 512 piksel** bentuk persegi, banner **1200 x 400 piksel** bentuk melebar 3 banding 1. Bagian penting banner taruh di tengah, karena sisi gambar bisa terpotong di layar yang berbeda.
3. **Warna aksen** dari pilihan yang tersedia. Warnanya tidak bebas supaya tulisan di katalog tetap terbaca jelas oleh pelanggan.

Di bawahnya ada pratinjau kepala katalog, jadi Anda bisa melihat hasilnya sebelum menyimpan. Klik **Simpan pengaturan** untuk menerapkannya. Kalau link logo atau banner salah, gambarnya tidak tampil dan katalog tetap bisa dibuka pelanggan.

## Cara menambah produk

1. Di menu **Katalog**, klik **Tambah produk**.
2. Isi **nama produk**, misalnya "Parfum laundry 1 liter aroma sakura".
3. Isi **keterangan** singkat bila perlu, misalnya ukuran atau pilihan aroma.
4. Pilih **satuan jual**, misalnya per pcs, per butir, per kg, per 100 gram, atau per lusin. Satuan lain bisa diketik sendiri, misalnya "ikat" atau "250 gram".
5. Isi **harga** per 1 satuan itu. Contoh bawang goreng Rp12.000 per 100 gram: pembeli yang ambil 3 membayar Rp36.000 dan mendapat 300 gram.
6. Isi **stok** yang benar-benar ada, dalam satuan yang sama. Contoh stok 20 berarti 20 kali 100 gram, yaitu 2 kg. Stok ini yang menjaga barang tidak terjual dobel.
7. Isi **beli paling sedikit** dan **naik kelipatan** bila perlu. Contoh telur per butir paling sedikit 10, naik kelipatan 5: pembeli bisa ambil 10, 15, 20, dan seterusnya. Biarkan 1 dan 1 kalau bebas.
8. Isi **link foto** produk bila ada. Foto memakai link gambar yang diawali `https://`, bukan unggah file. Boleh dikosongkan dulu, katalog tetap jalan tanpa foto.
9. Simpan. Produk langsung tampil di halaman katalog Anda.

Ulangi untuk produk berikutnya. Sekali isi di awal, sesudah itu Anda tinggal mengubah stok atau harga kalau perlu. Produk yang sedang tidak dijual bisa **disembunyikan** tanpa dihapus, dan produk yang sudah tidak dijual lagi bisa dihapus.

## Contoh satuan untuk berbagai usaha

| Usaha | Satuan jual | Harga diisi | Stok diisi |
| --- | --- | --- | --- |
| Bawang goreng, kopi, bumbu | 100 gram | Harga per 100 gram | Berapa kali 100 gram yang ada |
| Beras, gula, buah | kg | Harga per 1 kg | Berapa kg yang ada |
| Telur | butir atau lusin | Harga per butir atau per lusin | Jumlah butir atau lusin |
| Parfum laundry, minyak | liter atau 500 ml | Harga per liter atau per 500 ml | Jumlah liter atau botol 500 ml |
| Kain, kabel | meter | Harga per 1 meter | Berapa meter yang ada |
| Barang satuan biasa | pcs, pack, box | Harga per pcs, pack, atau box | Jumlah barang |

Jumlah selalu bilangan bulat satuan. Kalau Anda menjual per gram dan pembeli mau 250 gram, pakai satuan "100 gram" atau ketik satuan sendiri "50 gram", lalu pembeli memilih jumlahnya.

## Cara menambah varian

Varian dipakai kalau satu produk punya pilihan, misalnya aroma, rasa, warna, atau ukuran, dan tiap pilihan stoknya sendiri-sendiri.

1. Isi produk seperti biasa, termasuk satuan jualnya.
2. Di bagian **Varian**, klik **Tambah varian**.
3. Isi nama varian, misalnya "Aroma Sakura", lalu harga dan stok varian itu.
4. Tambah baris lagi untuk varian berikutnya, misalnya "Aroma Lavender".
5. Simpan produk.

Pelanggan wajib memilih satu varian sebelum memesan. Harga dan stok yang dipakai adalah harga dan stok varian yang dipilih. Varian yang habis tampil **Habis** dan tidak bisa dipilih. Varian yang sedang tidak dijual bisa disembunyikan tanpa dihapus.

Kalau varian diisi, harga dan stok produk di atas tidak dipakai untuk pesanan. Yang dipakai selalu harga dan stok tiap varian.

Contoh lengkap: bawang goreng satuan 100 gram, varian Original Rp12.000 stok 20 dan Pedas Rp13.000 stok 10. Pelanggan memilih Pedas jumlah 3, artinya 300 gram bawang goreng pedas seharga Rp39.000 sebelum ongkir.

## Batas jumlah produk

| Paket | Produk di katalog |
| --- | --- |
| Masa coba | 20 |
| Starter | 100 |
| Bisnis | 500 |
| Pro | 2.000 |

## Cara pelanggan memesan

1. Anda membagikan link katalog, misalnya lewat Balasan Otomatis kata kunci "katalog", status WhatsApp, atau media sosial.
2. Pelanggan membuka link, melihat daftar produk, harga, dan stok.
3. Pelanggan memilih produk, varian bila ada, dan jumlah dalam satuan jualnya, lalu mengisi nama, nomor WhatsApp, alamat, dan catatan bila ada.
4. Pelanggan klik pesan. WhatsApp pelanggan terbuka dengan format order yang sudah terisi, termasuk kode order. Pelanggan tinggal mengirimnya ke nomor usaha Anda.
5. Anda membalas total belanja dan nomor rekening. Bila ongkir rata Anda isi, totalnya sudah termasuk ongkir itu. Bila ongkir 0, Anda hitung ongkirnya dulu lalu beri tahu pelanggan.

Produk yang stoknya habis tampil dengan tulisan **Habis** dan tidak bisa dipesan. Pelanggan tetap tahu produk itu ada, jadi mereka bisa bertanya kapan stoknya kembali.

## Stok ditahan 3 jam

Begitu pelanggan membuat pesanan, stok produk itu langsung **ditahan** untuk dia selama 3 jam. Selama ditahan, stok yang tampil ke pelanggan lain berkurang, jadi barang terakhir tidak dipesan dua orang sekaligus.

Ada tiga keadaan pesanan di daftar order menu Katalog:

| Keadaan | Artinya |
| --- | --- |
| Ditahan | Pesanan masuk, menunggu transfer. Stok ditahan paling lama 3 jam. |
| Terjual | Transfer sudah Anda konfirmasi. Stok resmi berkurang. |
| Batal | Pesanan dibatalkan. Stok kembali tampil di katalog. |

Yang perlu Anda lakukan:

- Pelanggan sudah transfer dan mengirim bukti: klik **Transfer sudah masuk**. Pesanan menjadi Terjual.
- Pelanggan membatalkan atau tidak jadi: klik **Batalkan order**. Stok langsung kembali.
- Pelanggan tidak transfer dalam 3 jam: pesanan batal sendiri dan stok kembali tampil. Anda tidak perlu melakukan apa pun.

Biasakan mengubah stok di katalog kalau ada penjualan di luar katalog, misalnya pembeli datang langsung ke toko. Stok di katalog harus sama dengan stok nyata, supaya tidak ada pesanan yang tidak bisa Anda penuhi.

## Kesalahan umum

- **Stok di katalog tidak sama dengan stok nyata.** Penyebab pesanan tidak bisa dipenuhi. Perbarui stok setiap ada penjualan di luar katalog.
- **Nomor WhatsApp terima order salah.** Pesanan pelanggan masuk ke nomor yang salah. Periksa nomornya sesudah mengaktifkan katalog, lalu coba pesan sendiri satu kali.
- **Link foto tidak tampil.** Link foto harus diawali `https://` dan mengarah langsung ke gambar. Kalau ragu, kosongkan dulu, katalog tetap jalan.
- **Mengira ongkir dihitung otomatis.** Saat ini ongkir memakai ongkir rata yang Anda isi, atau ditanyakan ke admin. Periksa alamat pelanggan sebelum memberi total.
- **Pelanggan membuat pesanan tapi tidak mengirim pesan WhatsApp.** Stoknya tetap ditahan sampai 3 jam, lalu batal sendiri. Ini memang cara tahan stok bekerja, supaya barang tidak terjual dobel.

## Tanya jawab

**Apakah pelanggan harus daftar akun untuk memesan?**
Tidak. Pelanggan membuka link katalog, memilih produk, lalu pesan lewat WhatsApp seperti biasa.

**Apakah katalog memakai kuota pesan?**
Membuka halaman katalog dan membuat pesanan tidak memakai kuota pesan. Kuota terpakai seperti biasa saat PesanPro mengirim pesan, misalnya Balasan Otomatis yang mengirim link katalog.

**Bisakah katalog dipakai tanpa broadcast?**
Bisa. Katalog berdiri sendiri. Broadcast tidak wajib dipakai, fokus saja ke balasan otomatis dan katalog dulu.

**Produk saya banyak pilihan aroma dan ukuran, bagaimana?**
Pakai varian. Buat satu produk "Parfum laundry", satuan liter, lalu tambah varian "Aroma Sakura" dan "Aroma Lavender" dengan harga dan stok masing-masing. Pelanggan memilih variannya di halaman katalog.

**Pesanan sudah masuk tapi pelanggan belum transfer, stok saya berkurang?**
Stoknya ditahan, bukan hilang. Kalau transfer masuk, klik **Transfer sudah masuk**. Kalau lewat 3 jam tidak ada transfer, pesanan batal sendiri dan stok kembali.

Panduan terkait: [01 — Memulai untuk UMKM](01-memulai-umkm.md), [03 — Auto-reply](03-auto-reply.md), [15 — Tagihan dan pembayaran](15-tagihan-dan-pembayaran.md).
