# Survei Fitur Wagateway Unofficial & Rekomendasi 1 Fitur Utama PesanPro

**Tanggal:** 13 Desember 2026
**Sumber:** survei situs resmi pesaing dan artikel perbandingan (ditautkan di tiap bagian), plus cek langsung source code PesanPro.

---

## 1. Peserta survei

**Indonesia (unofficial, sejenis PesanPro):** Fonnte, Wablas, Woowa, Zenziva, Wafvel, Universal WhatsApp Gateway (wa.hoose.id), Jalinara, NgirimWA, Pesanku.Net, Ping! ChatBot AI + CRM, AZZAM, Teman Admin, Sahut, Cekat.AI.

**Internasional (unofficial):** Green API, UltraMsg, Whapi.Cloud, WASenderApi, Maytapi, WbizTool, Hypersender, WAHA & Evolution API (self-hosted), open-wa.

**Sumber utama:**
- loginwa.com/blog/fonnte-vs-loginwa-vs-wablas (3 Sep 2026)
- jalinara.id/artikel/fonnte-vs-wablas.html (5 Agu 2026)
- chatmitra.com/blog/best-whatsapp-api-provider-indonesia/ (9 Nov 2026)
- wablas.com, fonnte.com (halaman fitur resmi)
- tekservix.com/blog/top-10-unofficial-whatsapp-apis (16 Nov 2026)
- wbiztool.com/alternatives/whatsapp-api-providers/ (30 Okt 2026)
- whasp.ai/blog/unofficial-whatsapp-api-comparison (20 Okt 2026)

---

## 2. Fitur yang biasa dipakai pesaing (standar pasar)

Fitur ini hampir semua sudah ada di PesanPro:

| Fitur | PesanPro | Pesaing |
|---|---|---|
| Kirim teks/media via API | Ada | Semua |
| Broadcast + CSV + spintax + jeda | Ada | Fonnte, Wablas, WAservix |
| Auto-reply keyword | Ada | Semua |
| Pesan terjadwal | Ada | Semua |
| Webhook bertanda tangan | Ada | Semua |
| Multi-nomor/multi-device | Ada | Semua paket atas |
| REST API + kunci API | Ada | Semua |
| Suppression/opt-out | Ada | WbizTool, hoose |
| Form integrasi (WP, CF7, Elementor, Google Forms) | Ada (0.4.0) | Wablas, Fonnte (plugin) |

## 3. Fitur yang TIDAK ADA di PesanPro tapi dijual pesaing

1. **Balasan AI / AI agent** — dijual hampir semua pemain baru 2025–2026 (lihat daftar di §4).
2. **Inbox bersama / live chat multi-agent** — Wablas (multi agents, live chats, working hours, labels), Ping! (login agen manusia), Sahut (inbox tim), WbizTool (Unibox add-on).
3. **CRM pipeline & follow-up otomatis** — Ping! (pipeline, todo, calendar), AZZAM (calon pembeli tercatat, rekap harian), Jalinara (automasi follow-up H+1/H+3 berhenti saat dibalas).
4. **Katalog produk / knowledge base** — Sahut (katalog + impor Excel), Jalinara (katalog 200 produk + tarif ongkir), Teman Admin (KB CSV), NgirimWA.
5. **Cek nomor terdaftar WhatsApp** — Wablas ("Check Whatsapp Number"), Whapi.Cloud, Green API.
6. **Kirim ke grup, kirim status/story** — Fonnte (group), hoose (grup + update story), open-wa.
7. **OTP API jadi** — LoginWA (endpoint OTP siap pakai), Hypersender.
8. **Integrasi n8n/template siap pakai** — Evolution API, Wassenger, Wablas (Google Forms, WooCommerce, OpenSID, CF7).
9. **Trial/free tier menarik** — Fonnte gratis 1.000 pesan, Wablas trial 15 hari, Jalinara free 100 balasan AI.

## 4. Bukti tren: semua pesaing lokal berlomba ke AI

- **Jalinara** — "Chatbot AI, CRM & API WhatsApp", 100 balasan AI gratis, AI jawab ongkir dari tarif sendiri.
- **Cekat.AI** — "3.000+ bisnis pakai", AI agent humanlike, knowledge base, working hours AI, handover ke agen.
- **NgirimWA** — AI Agent cerdas, balasan AI di grup WA, sambutan anggota grup.
- **Pesanku.Net** — "WhatsApp Gateway + AI Auto Reply", AI baca URL website + FAQ, **BYOK (pakai API AI sendiri)**.
- **Ping!** — AI Chatbot 24 jam, ongkir otomatis, follow-up & upselling otomatis, handover ke CS manusia.
- **AZZAM** — AI jawab harga/stok/ongkir dari data toko, rekap harian ke WA pemilik, Rp99rb/bulan.
- **Teman Admin** — mesin hybrid rule-based dulu, AI sebagai fallback, knowledge base + take over manual.
- **Sahut** — agen AI dengan persona bisnis, katalog produk, mulai Rp35rb/bulan.
- **hoose** — "Auto-Reply & Balasan AI" pada paket Pro.

Sementara pesaing lama (Fonnte, Wablas) masih berhenti di auto-reply keyword biasa — justru di sinilah celahnya.

## 5. Kebutuhan user yang bikin mereka beli gateway unofficial

Dari testimoni Fonnte, halaman Wablas, artikel perbandingan, dan pesan grup Facebook Fonnte:

1. **Balas chat 24 jam tanpa pegang HP** — alasan utama UMKM beli ("customer service otomatis 24 jam", testimoni Fonnte dari marketer 4 bisnis).
2. **Jawaban konsisten untuk pertanyaan berulang** — harga, stok, ongkir, jam buka, cara order.
3. **Tidak ketinggalan calon pembeli** — chat malam hari tidak dibalas = pindah ke toko lain (klaim AZZAM: pindah setelah ~5 menit tanpa balasan).
4. **Murah & tanpa biaya per pesan** — model langganan flat, bukan bayar per pesan seperti API resmi Meta.
5. **Gampang, tanpa coding** — dashboard klik; API hanya untuk yang punya sistem sendiri.
6. **Aman dari banned** — jeda acak, random delay, rate limit, suppression (Fonnte: random device, random delay; Wablas: delay setting).
7. **Integrasi ke toko online/sistem yang sudah jalan** — WooCommerce, CF7, Google Forms, n8n.
8. **Bukti pesan sampai** — status delivery/read + webhook status.
9. **Trial dulu sebelum bayar.**

## 6. Rekomendasi: 1 fitur utama = "Balasan AI" (AI Auto-Reply)

### Kenapa ini yang paling tepat

1. **Semua pesaing lokal sedang menjual ini.** Dari 14 pesaing lokal yang disurvei, 8 sudah punya fitur AI. Ini sudah jadi ekspektasi pasar, bukan lagi keunggulan langka.
2. **Pesaing lama (Fonnte, Wablas) belum punya.** Kalau PesanPro menyusul mereka berdua di fitur yang paling dicari, ini jadi alasan pindah dari Fonnte/Wablas ke PesanPro — bukan mengejar ketertinggalan, tapi melompati mereka.
3. **Akar masalah user nomor 1–3 di §5 cuma bisa dijawab AI.** Auto-reply keyword hanya bisa membalas kalau kata kuncinya cocok; pertanyaan "kak bisa kirim ke Makassar nggak?" gagal kalau tidak ada keyword persis. AI menjawab maksud, bukan kata.
4. **Cocok dengan DNA PesanPro.** AI hanya membaca pesan masuk yang memang sedang diproses — PesanPro sudah tidak menyimpan isi pesan, jadi janji privasi tetap terpenuhi (pesan dibalas lalu dibuang).
5. **Cocok dengan harga PesanPro.** Paket Rp20rb–Rp99rb sudah menaruh AI di kelas itu; pesaing AI (AZZAM Rp99rb, Jalinara Rp32,5rb, Sahut Rp35rb) menjual AI di harga lebih tinggi atau dengan kuota kecil.

### Bentuk fitur yang disarankan (gabungan praktik terbaik dari pesaing)

- **Hybrid rule dulu, AI fallback** (pola Teman Admin): aturan keyword yang sudah ada tetap jawab dulu; kalau tidak cocok, AI yang menjawab. Hemat kuota AI dan jawaban tetap terkontrol.
- **Knowledge base milik tenant:** FAQ, daftar produk/harga, jam buka, kebijakan — diisi via dashboard atau diimpor CSV; opsional tarik isi dari URL website (pola Pesanku.Net).
- **BYOK — pakai API key AI milik user sendiri** (pola Pesanku.Net): user pilih model sendiri, biaya AI di luar langganan PesanPro. Alternatifnya, PesanPro sediakan kuota AI per paket dengan harga pakai sendiri.
- **Handover ke manusia:** kalau AI tidak yakin atau user minta "admin", pesan diteruskan ke webhook/owner dan AI berhenti untuk kontak itu (pola Ping!/Sahut).
- **Kontrol tenant:** saklar aktif/nonaktif per sesi, jam kerja aktif, batas jumlah balasan AI per bulan per paket, dan log ringkas (intent + apakah AI atau rule yang menjawab) tanpa menyimpan isi pesan penuh.
- **Status sebagai bahan jual:** tampilkan di dashboard berapa pertanyaan berhasil dijawab AI, berapa yang handover, berapa balasan yang menghasilkan balasan lanjutan.

### Kenapa bukan fitur lain (urutan kedua)

- **Inbox bersama multi-agent** — penting, tapi lebih ke fitur tim; pasar UMKM PesanPro (single owner) lebih butuh AI.
- **CRM pipeline/follow-up otomatis** — nilai jual tinggi tapi proyek besar; bisa jadi tahap 2 setelah AI.
- **Cek nomor WhatsApp** — murah dibangun, tapi pembeda lecil.
- **Trial 14 hari** — sudah ada di kode landing (meski status README menyebut tanpa trial; perlu dipastikan dulu apakah trial benar-benar aktif).

### Risiko yang harus dikelola

- **Biaya AI.** Tanpa BYOK, AI bisa membakar margin paket Rp20rb. Wajib ada batas kuota per paket.
- **Jawaban salah dari AI.** Karena itu hybrid rule-dulu-AI-fallback + knowledge base wajib + tombol handover wajib.
- **Klaim promosi.** Jangan janjikan "AI selalu benar" atau "meningkatkan closing" tanpa bukti; klaim cukup "menjawab pertanyaan umum 24 jam dari data yang Anda isi".
- **Privasi.** Isi pesan tidak boleh ikut tersimpan ke log AI; hanya pesan masuk aktif yang diproses, sejalan dengan janji "isi pesan tidak disimpan".

## 7. Langkah berikutnya (butuh keputusan bos)

1. Pilih model bisnis AI: BYOK saja / kuota AI bawaan paket / keduanya.
2. Tentukan batas kuota AI per paket (Starter/Bisnis/Pro).
3. Susun urutan bangun: knowledge base → hybrid fallback → handover → integrasi ke aturan auto-reply yang ada.
4. Setelah AI jadi, jadikan halaman perbandingan "PesanPro vs Fonnte vs Wablas" di marketing site sebagai bahan jual.
