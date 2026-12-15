# Rancangan Fitur: Balasan AI (BYOK) — PesanPro

**Tanggal:** 13 Desember 2026
**Keputusan bos:** BYOK (pengguna bawa API key AI sendiri) — biaya AI tidak membebani PesanPro.
**Provider:** OpenAI-compatible DAN Anthropic-compatible (dua-duanya wajib ada).
**Status:** rancangan, belum diimplementasi.

**Lingkup tambahan dari bos (13 Des 2026):**
1. Dukung provider OpenAI-compatible + Anthropic-compatible.
2. Tulis dokumentasi panduan (penulis handal — satu baca langsung paham), pasang juga di landing page + halaman utama: "bisa AI".
3. Knowledge base diperbanyak kapasitasnya; system prompt diperkuat supaya jawaban benar-benar berpijak pada knowledge.

---

## 1. Prinsip

1. **Biaya nol untuk PesanPro.** Model dijalankan dengan API key milik tenant. Tanpa key → fitur mati, bukan trial pakai kredit kita.
2. **Rule keyword tetap raja.** AI hanya menjawab kalau tidak ada aturan auto-reply yang cocok (dan bukan sekadar FALLBACK statis).
3. **Privasi tetap.** Isi pesan tidak pernah ditulis ke database baru; hanya diproses untuk sekali panggilan AI, lalu dibuang. Log menyimpan metadata (model, durasi, jumlah token, status), bukan isi prompt/balasan penuh.
4. **Aman dari banned.** Balasan AI lewat jalur antrian yang sudah ada (MessageJob), jadi tetap kena throttle, jeda acak, dan rate limit yang sudah ada.

## 2. Alur kerja

```
Pesan masuk → AutoReplyTrigger (queue sudah ada)
  → processClaimedAutoReply()
    → selectAutoReplyRule() cocokkan semua rule
    → ADA rule cocok        → jalur sekarang, tidak berubah
    → TIDAK ADA + AI aktif  → BARU: panggil AI (BYOK) → enqueue balasan lewat MessageJob
    → TIDAK ADA + AI mati   → finishSkipped NO_RULE_MATCHED (perilaku sekarang)
```

**Titik masuk persis:** `src/lib/autoreply-queue.ts` baris 209 — blok `if (!selected.rule)`. Di situ sekarang langsung `finishSkipped`. Di situlah cabang AI dipasang.

**Fallback FALLBACK-rule tetap ada.** Urutan: rule eksak/contains > FALLBACK statis (kalau ada) > AI. Jadi pengguna lama tidak terdampak.

## 3. Skema database (Prisma)

Model baru:

```prisma
model AiConfig {
  id             String   @id @default(cuid())
  sessionId      String   @unique
  enabled        Boolean  @default(false)
  provider       String   @default("openai")   // openai | anthropic (dua-duanya OpenAI/Anthropic-compatible)
  baseUrl        String?                       // override endpoint, utk gateway compatible sendiri
  model          String   @default("gpt-4o-mini") // anthropic: claude-haiku-4-5 dsb
  apiKeyEnc      String? @db.Text              // AES-256-GCM, pakai encrypt() dari src/lib/crypto.ts
  apiKeyIv       String?
  apiKeyTag      String?
  apiKeyPreview  String?                       // "sk-...abc9" untuk ditampilkan di UI
  systemPrompt   String? @db.Text              // instruksi gaya milik tenant (gaya hanya, aturan knowledge tetap di kode — lihat §6)
  workingHours   Json?                         // jam aktif AI (samakan pola timezone/activeDays rule)
  fallbackText   String? @db.Text              // pesan kalau AI gagal / tidak yakin
  maxTokens      Int      @default(300)
  updatedAt      DateTime @updatedAt
  createdAt      DateTime @default(now())

  session Session @relation(fields: [sessionId], references: [id], onDelete: Cascade)
}
```

Dua jalur provider di `ai-reply.ts`:

| Provider | Endpoint default | Format request | Auth header |
|---|---|---|---|
| `openai` | `https://api.openai.com/v1` | OpenAI chat completions (`messages` + `role`) | `Authorization: Bearer <key>` |
| `anthropic` | `https://api.anthropic.com/v1` | Anthropic messages (`system` terpisah + `messages`) | `x-api-key: <key>` + `anthropic-version: 2023-06-01` |

Keduanya murni `fetch` tanpa SDK. `baseUrl` bisa diubah tenant untuk gateway compatible (OpenRouter, Groq, local, dsb) — untuk provider `openai` selalu pakai format OpenAI; untuk `anthropic` selalu format Anthropic.

Knowledge base (jawaban yang dijamin benar, dicocokkan SEBELUM AI dipanggil):

```prisma
model AiKnowledge {
  id         String   @id @default(cuid())
  sessionId  String
  category   String?  @db.VarChar(80)  // kelompokkan: Produk, Harga, Ongkir, Kebijakan...
  question   String   @db.Text          // pertanyaan contoh / kata kunci
  aliases    Json?                      // daftar variasi pertanyaan lain (array of string)
  answer     String   @db.Text          // jawaban final yang dijamin benar
  sourceUrl  String?                    // opsional: sumber (halaman web tempat jawaban diambil)
  priority   Int      @default(100)
  isEnabled  Boolean  @default(true)
  useCount   Int      @default(0)       // berapa kali jawaban ini terpakai — bahan evaluasi
  createdAt  DateTime @default(now())
  updatedAt  DateTime @updatedAt

  session Session @relation(fields: [sessionId], references: [id], onDelete: Cascade)
  @@index([sessionId, isEnabled, priority])
}
```

**Kapasitas knowledge diperbanyak (permintaan bos):** batas entri per paket — Starter 50, Bisnis 250, Pro 1.000 entri. Dihitung di entitlement (pola `requireEntitlement` yang sudah ada, fitur baru `AI_KNOWLEDGE`). Impor CSV massal (kolom: `category,question,aliases,answer` — maks 2.000 baris per unggah) supaya toko dengan katalog besar tidak mengetik satu per satu. Ekspor CSV juga tersedia.

Migrasi: `npx prisma migrate dev --name ai_byok` + `npx prisma generate`.

## 4. Modul baru

| File | Isi |
|---|---|
| `src/lib/ai-config-service.ts` | CRUD AiConfig + AiKnowledge, simpan key dengan `encrypt()` dari `src/lib/crypto.ts` (sudah ada, teruji — dipakai sesi WhatsApp) |
| `src/lib/ai-reply.ts` | `generateAiReply({ config, text })`: dua jalur — OpenAI-compatible (`POST {baseUrl}/chat/completions`) dan Anthropic-compatible (`POST {baseUrl}/messages`), tanpa SDK — `fetch` bawaan Node, nol dependensi baru. Timeout 20 detik |
| `src/lib/ai-knowledge.ts` | Cek knowledge base dulu (keyword match pakai pola `autoreply-policy` yang ada); cocok → pakai jawaban tetap, tidak panggil AI |
| `src/app/api/...` | Endpoint CRUD config + knowledge (ikuti pola endpoint autoreply yang ada, wajib tenant ownership) |
| `src/app/dashboard/ai/page.tsx` | Form: saklar aktif, provider/model/baseUrl, tempel API key (tampilkan preview saja), system prompt, jam kerja, fallback text, tabel knowledge base + impor CSV |

Panggilan AI dibungkus timeout (mis. 20 detik) dan `try/catch` apa pun → kirim `fallbackText` atau `finishSkipped` (retryable false), supaya worker tidak macet.

## 5. Biaya & batas (kenapa bos tidak boncos)

- **PesanPro tidak membayar token sama sekali** — key tenant yang dipakai.
- Yang perlu kita batasi bukan biaya, tapi **penyalahgunaan rate**: mis. max 60 balasan AI/jam/tenant (counter sederhana di DB), supaya satu tenant tidak memanggil API ratusan kali per menit lewat kita.
- Kuota pesan bulanan paket (3.000/12.000/40.000) tetap berlaku untuk balasan AI — AI bukan lubang kuota gratis.
- Tambahan jualan opsional nanti: "kuota AI tambahan" tidak perlu, karena BYOK.

## 6. System prompt bawaan — kuat pada knowledge (permintaan bos)

System prompt disusun berlapis. Tenant hanya menambah gaya bahaya/tambahan lewat kolom `systemPrompt`; inti di bawah tidak bisa ditimpa jadi lemah.

**Lapis 1 — Peran (selalu ada, di kode):**
> Anda adalah customer service WhatsApp untuk "{nama_usaha}". Balas dalam Bahasa Indonesia, singkat, ramah, maksimal 3 kalimat, tanpa emoji berlebihan, tanpa format markdown (WhatsApp tidak menampilkan format).

**Lapis 2 — Aturan knowledge (selalu ada, di kode — ini yang bikin kuat):**
> Gunakan HANYA fakta dari "DAFTAR PENGETAHUAN" di bawah. Jika pertanyaan pelanggan tidak tercantum di sana, JANGAN mengarang. Balas tepat: "Maaf, saya tidak punya informasi itu. Nanti admin yang akan membalas." Jangan menebak harga, ongkir, stok, atau kebijakan. Jika ada jawaban cocok, ulangi isinya apa adanya — jangan ditambah atau dikurangi.

**Lapis 3 — Konteks knowledge (dinamis per pesan, diisi sistem):**
- Seluruh entri knowledge yang enabled dimasukkan sebagai blok `### [kategori] pertanyaan\njawaban`. Kalau entri banyak (Bisnis/Pro), yang dikirim hanya top-20 relevan — dipilih dulu dengan pencocokan kata kunci lokal (`ai-knowledge.ts`), bukan kirim 1.000 entri ke API (boros token tenant).
- Sisipkan juga: nama usaha, jam buka, catatan "jangan tawarkan promo yang tidak ada di daftar".

**Lapis 4 — Gaya tenant (opsional, dari `AiConfig.systemPrompt`):**
- Contoh: "Gaya santai kayak anak muda", "Sapa dengan 'Kak'", "Tulis tanpa tanda baca berlebih".
- Ditempatkan SETELAH aturan knowledge, dan diberi instruksi: gaya tidak boleh melanggar aturan di atas.

**Kalau AI tidak yakin / output kosong / error:** kirim `fallbackText` (default: "Maaf, ada kendala. Admin akan segera membalas.") — bukan mengarang.

**Anti-halusinasi jadi test:** test unit memakai mock yang mengembalikan jawaban mengarang di luar knowledge → assert alur memilih fallback, bukan mengirim karangan. (Diuji pada level pipeline, bukan pada model asli.)

## 7. Keamanan

- API key dienkripsi AES-256-GCM (pola `AuthState` yang sudah ada), tidak pernah muncul lagi setelah disimpan — UI hanya menampilkan preview.
- Key tidak masuk log, tidak masuk webhook, tidak masuk audit payload.
- Prompt/balasan tidak ditulis ke `AutoReplyTriggerLog` sebagai isi penuh; cukup `reasonCode: "AI_REPLIED"` + metadata (model, latency, token).
- Jangan kirim riwayat chat panjang — cukup pesan masuk terakhir + knowledge base, memperkecil kebocoran data dan biaya token tenant.

## 8. Dokumentasi & halaman promosi (permintaan bos: penulis handal, sekali baca langsung paham)

**Panduan baru:** `docs/panduan/14-balasan-ai.md` (slug otomatis kebaca `readGuide`, format `NN-judul`). Struktur yang bikin sekali baca paham:

1. **Judul + satu kalimat hasil:** "Balas pertanyaan pelanggan 24 jam dengan AI — biaya AI di tangan Anda, bukan di kami."
3. **Bekerja dalam 5 menit:** langkah bernomor, tiap langkah satu kalimat + tombol/menu yang harus diklik, tanpa istilah teknis (tidak ada "endpoint", "payload", "token" tanpa penjelasan).
4. **Contoh nyata:** kutipan chat asli — pertanyaan pelanggan → jawaban AI (pakai knowledge) → pertanyaan di luar knowledge → jawaban fallback. Satu skenario penuh, bukan potongan.
5. **Tabel provider:** kolom "Punya API key dari" → pilih provider/model apa (OpenAI-compatible / Anthropic-compatible), termasuk gateway populer (OpenRouter, Groq, dsb).
6. **Cara menambah knowledge:** termasuk contoh CSV 3 baris yang benar siap copy-paste.
7. **Yang tidak boleh dilakukan (keselamatan nomor):** jangan pasang di nomor utama, jangan pakai AI menjawab hal yang belum diverifikasi.
8. **Pertanyaan umum:** "Berapa biayanya?" (dijawab: terserah API key Anda, PesanPro tidak menagih), "Apakah isi chat disimpan?", "Kenapa jawabannya tidak cocok?" (knowledge belum lengkap → tambah).

Gaya tulisan: kalimat pendek, satu ide satu paragraf, kata sehari-hari, contoh sebelum penjelasan. Baca keras-keras — kalau ada kalimat yang bikin nafas habis, pecah.

**Perubahan yang mengiringi:**
- `docs/panduan/03-auto-reply.md` — tambahkan satu bagian pendek "AI sebagai jawaban terakhir" + tautan ke panduan 14.
- `docs/panduan/08-troubleshooting-faq.md` — tambah 3–4 FAQ AI (key salah, AI tidak menjawab, biaya, privasi).
- **Landing page** (`src/app/page.tsx`): tambah item fitur "Balasan AI 24 jam dengan API key Anda sendiri" di daftar fitur + satu blok naratif singkat. Jangan ubah struktur lain.
- **Halaman utama dashboard** (`src/app/dashboard/page.tsx`): kartu/status jika AI aktif — "Balasan AI: aktif (OpenAI-compatible · gpt-4o-mini)" dengan tautan ke pengaturan.
- **README.md** — baris fitur baru di daftar "Fitur".
- `CHANGELOG.md` — entri versi saat fitur rilis.

**Aturan klaim (dari AGENTS.md — jangan overclaim):** semua kalimat di docs/landing harus bisa dibuktikan dari kode. Tanpa bukti uji live → jangan tulis "cepat", "akurat", "meningkatkan penjualan".

## 9. Urutan pengerjaan

1. Skema + migrasi + generate (AiConfig, AiKnowledge) + entitlement `AI_KNOWLEDGE`.
2. `ai-config-service` + endpoint CRUD + test tenant isolation.
3. `ai-reply` (dua jalur provider) + `ai-knowledge` + test (mock fetch; tidak pernah panggil API asli di test).
4. System prompt berlapis (§6) + test anti-halusinasi dengan mock.
5. Cabang AI di `processClaimedAutoReply` + test: rule cocok → AI tidak dipanggil; tidak cocok + AI aktif → dipanggil; AI gagal → fallback; AI mati → perilaku lama.
6. Dashboard `/dashboard/ai` (config + knowledge + impor/ekspor CSV).
7. Dokumentasi: panduan 14 (tulis sesuai §8), sunting 03 & 08, README, CHANGELOG.
8. Landing page + halaman utama dashboard: sebut bisa AI.
9. Gates: `typecheck`, `lint`, `test`, `build`, `npm audit`, `git diff --check`.
10. Marketing lanjutan: halaman bandingkan PesanPro vs Fonnte vs Wablas — "Fonnte/Wablas masih keyword, PesanPro bisa AI dengan API key Anda sendiri".

## 10. Klaim promosi yang aman

- ✅ "Balas pertanyaan umum 24 jam dengan AI, pakai API key Anda sendiri — biaya AI 100% di pihak Anda."
- ✅ "Jawaban tetap dari aturan keyword dulu; AI hanya untuk yang tidak cocok."
- ❌ "AI selalu benar" / "meningkatkan closing X%" — tidak ada bukti.
