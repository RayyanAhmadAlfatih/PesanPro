# Balasan Otomatis

Balasan Otomatis membalas chat WhatsApp masuk tanpa Anda pegang HP. Anda membuat aturan sederhana: **kalau pesan pelanggan seperti ini, balas seperti itu.** Cocok untuk harga, jam buka, alamat, dan pertanyaan yang itu-itu saja.

Satu pesan masuk hanya dibalas **satu aturan**. Balasan otomatis memakai kuota pesan paket Anda, sama seperti kirim manual.

## Langkah membuat aturan pertama

1. Buka menu **Balasan Otomatis** di dashboard.
2. Pilih perangkat WhatsApp yang sudah tersambung.
3. Isi nama aturan, misalnya `Harga`.
4. Pilih cara mencocokkan kata kunci (lihat tabel di bawah). Untuk pemula, pakai **Contains**.
5. Isi kata kunci, misalnya `harga`.
6. Pilih **Audience**. Untuk toko, pilih **Private** supaya aturan hanya membalas chat pribadi, bukan grup.
7. Tulis isi balasan. Boleh juga melampirkan gambar atau dokumen dari tombol media.
8. Biarkan angka lain apa adanya dulu. Angka bawaan sudah aman.
9. Simpan, lalu uji di kartu **Preview tanpa kirim**. Isi contoh pesan pelanggan, misalnya `kak harga berapa?`. Hasilnya menunjukkan aturan mana yang akan membalas, tanpa mengirim apa pun.
10. Terakhir, tes sungguhan dari nomor WhatsApp lain.

## Cara mencocokkan kata kunci

Huruf besar dan kecil tidak dibedakan. `Harga`, `HARGA`, dan `harga` dianggap sama.

| Pilihan | Artinya | Contoh kata kunci `halo` |
| --- | --- | --- |
| **Exact** | Pesan harus sama persis dengan kata kunci | `halo` cocok. `halo kak` tidak cocok |
| **Contains** | Kata kunci ada di dalam pesan, di mana saja | `halo kak`, `kak halo dong` cocok |
| **Starts with** | Pesan diawali kata kunci | `halo kak` cocok. `kak halo` tidak cocok |
| **Safe regex** | Pola khusus untuk format tetap, misalnya nomor invoice `^INV-[0-9]{4}$` | Hanya untuk yang paham pola. Pola berbahaya ditolak otomatis |
| **Fallback** | Balasan cadangan kalau tidak ada aturan lain yang cocok. Tanpa kata kunci | Lihat peringatan grup di bawah |

Untuk kebanyakan toko, **Contains** paling enak. Pelanggan menulis dengan banyak gaya, dan Contains tetap menangkapnya. Hati-hati kata yang terlalu umum: kata kunci `info` akan menangkap hampir semua pesan. Kata kunci `harga` juga menangkap kata `berharga`. Pakai kata yang lebih khas, misalnya `daftar harga` atau `harga paket`.

## Audience: pribadi atau grup

- **Private** — hanya membalas chat pribadi. Ini pilihan aman untuk toko.
- **Group** — hanya membalas di grup.
- **Semua** — membalas chat pribadi dan grup.

> **Peringatan jebakan paling sering kena:** aturan **Fallback** dengan Audience **Semua** akan membalas **semua anggota semua grup** setiap ada pesan yang tidak cocok aturan lain. Grup keluarga, grup RT, semua kena balasan toko Anda. Kalau membuat Fallback, selalu pilih **Private**, kecuali Anda memang sengaja ingin membalas di grup.

## Contoh aturan siap pakai

### Harga

- Match type: **Contains**, kata kunci: `harga`, Audience: **Private**
- Balasan:

```text
Halo Kak, ini daftar harga kami:
- Paket A: Rp50.000
- Paket B: Rp90.000
- Paket C: Rp150.000

Ongkir dihitung saat checkout. Mau pesan yang mana?
```

Pelanggan menulis `berapa harga paket B?` atau `minta harga dong`, dua-duanya dibalas daftar ini.

### Jam buka

- Match type: **Contains**, kata kunci: `jam buka`, Audience: **Private**
- Balasan:

```text
Kami buka Senin-Sabtu jam 09.00-20.00. Minggu tutup.
Di luar jam itu pesan tetap kami terima, dibalas saat toko buka.
```

### Alamat

- Match type: **Contains**, kata kunci: `alamat`, Audience: **Private**
- Balasan:

```text
Toko kami di Jl. Merdeka No. 10, Bandung.
Patokannya sebelah minimarket, parkir di depan toko.
```

### Sapaan

- Match type: **Exact**, kata kunci: `halo`, Audience: **Private**
- Balasan:

```text
Halo Kak, selamat datang. Ketik salah satu:
1. harga
2. jam buka
3. alamat
```

### Fallback, balasan cadangan

- Match type: **Fallback**, tanpa kata kunci, Audience: **Private** (wajib, lihat peringatan di atas)
- Balasan:

```text
Maaf Kak, pesan ini belum bisa dijawab otomatis.
Ketik harga, jam buka, atau alamat. Atau tunggu admin membalas di jam kerja.
```

Fallback hanya jalan kalau tidak ada aturan lain yang cocok. Jadi pelanggan yang bertanya harga tetap dapat daftar harga, bukan pesan cadangan ini.

## Jam aktif aturan

Aturan bisa dibatasi hari dan jam, misalnya hanya jam kerja, atau justru hanya di luar jam kerja untuk memberi tahu toko tutup.

- Hari ditulis angka: 1 Senin, 2 Selasa, 3 Rabu, 4 Kamis, 5 Jumat, 6 Sabtu, 7 Minggu. Contoh Senin sampai Jumat: `1,2,3,4,5`.
- Jam mulai dan jam selesai harus diisi berdua. Kosongkan keduanya kalau aturan boleh jalan kapan saja.
- Lewat tengah malam boleh. Contoh `18:00` sampai `07:00` artinya aktif dari jam 6 sore sampai jam 7 pagi.
- Zona waktu bawaan `Asia/Jakarta`. Ganti kalau toko Anda di zona lain.

Contoh aturan di luar jam kerja: kata kunci `halo`, Contains, aktif setiap hari jam `20:00`–`09:00`, balasan memberi tahu toko tutup dan dibuka lagi jam 9 pagi.

## Pengaman supaya tidak membalas beruntun

Tiga angka ini menjaga pelanggan tidak dibanjiri balasan. Bawaan sudah aman, tidak perlu diubah untuk mulai.

- **Cooldown**, bawaan 30 detik. Aturan yang sama tidak membalas orang yang sama lagi sebelum jeda ini habis. Kalau pelanggan mengirim lima pesan sekaligus, ia tidak menerima lima balasan sama.
- **Rate / window**, bawaan 5 balasan per 60 detik per orang.
- **Max chain depth**, bawaan 3. Batas balasan beruntun ke orang yang sama.

Kalau pelanggan mengeluh dibalas terus, naikkan Cooldown ke 300 detik.

## Prioritas: aturan mana yang menang

Kalau dua aturan sama-sama cocok, yang **prioritasnya lebih besar** menang. Bawaan semua aturan 100. Contoh: pesan `harga promo berapa?` cocok dengan aturan `harga` dan aturan `promo`. Beri aturan promo prioritas 200 supaya ia yang membalas.

## Balasan pakai gambar atau dokumen

Aturan boleh melampirkan satu file, misalnya foto katalog, dengan atau tanpa teks. File yang dipakai aturan **disimpan selama aturannya ada**, termasuk saat aturan dimatikan sementara. Kalau aturan dihapus, filenya ikut dibersihkan. Batas ukuran file ada di panduan media.

## Batas jumlah aturan

| Paket | Maksimal aturan |
| --- | --- |
| Trial | 10 |
| Starter | 10 |
| Bisnis | 50 |
| Pro | Tanpa batas |

## Kesalahan umum

- **Aturan membalas di grup.** Audience masih **Semua**. Ganti ke **Private**.
- **Pelanggan tidak dibalas.** Cek berurutan: perangkat tersambung, aturan aktif, kata kunci cocok, jam aktif tidak menghalangi, Audience sesuai. Lalu lihat **Trigger log** di bawah halaman, alasannya tertulis di sana, misalnya `COOLDOWN_ACTIVE` artinya masih masa jeda, `OUTSIDE_SCHEDULE` artinya di luar jam aktif, `NO_RULE_MATCHED` artinya tidak ada aturan yang cocok.
- **Exact tidak menangkap.** Pelanggan menulis `halo kak`, aturan Exact `halo` memang tidak cocok. Ganti ke Contains kalau ingin longgar.
- **Dua aturan berebut.** Naikkan prioritas aturan yang harus menang.
- **Balasan terasa robot.** Tulis seperti admin sungguhan: pendek, pakai sapaan toko Anda, akhiri dengan pertanyaan atau pilihan. Balasan otomatis memang aturan tetap, bukan AI yang mengarang jawaban, jadi isinya selalu persis yang Anda tulis.

## Tanya jawab

**Apakah balasan otomatis memakai kuota pesan?**
Ya. Setiap balasan terhitung satu pesan dari kuota paket, sama seperti kirim manual dan broadcast.

**Apakah aturan membalas pesan yang saya kirim sendiri?**
Tidak. Hanya pesan masuk dari orang lain.

**Bisa mematikan aturan sementara?**
Bisa, pakai sakelar aktif di kartu aturan. Aturan dan medianya tetap tersimpan.

**Pelanggan bertanya di luar kata kunci, bagaimana?**
Ia tidak dibalas otomatis, kecuali Anda membuat aturan Fallback. Pesannya tetap masuk dan bisa Anda balas manual.

**Sudah diuji di Preview tapi di WhatsApp tidak membalas?**
Preview hanya mengecek kata kunci. Di WhatsApp sungguhan ada tambahan syarat: perangkat tersambung, jam aktif, cooldown, dan kuota pesan masih ada. Cek Trigger log untuk alasannya.
