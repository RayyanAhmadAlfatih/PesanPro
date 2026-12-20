import type { Metadata } from "next";

/**
 * Halaman publik SEO/GEO. Satu halaman per maksud pencarian.
 * Fakta PesanPro di sini harus sama dengan paket yang dijual; harga pesaing
 * sengaja tidak ditulis karena berubah-ubah dan tidak kami verifikasi.
 */
export const SEO_FACTS_CHECKED_AT = "20 Desember 2026";

export const SEO_PLANS = [
  { name: "Starter", price: "Rp20.000/bulan", messages: "3.000 pesan", devices: "1 perangkat" },
  { name: "Bisnis", price: "Rp49.000/bulan", messages: "12.000 pesan", devices: "3 perangkat" },
  { name: "Pro", price: "Rp99.000/bulan", messages: "40.000 pesan", devices: "5 perangkat" },
  { name: "Trial gratis", price: "Rp0 selama 14 hari", messages: "500 pesan", devices: "1 perangkat" },
] as const;

export type SeoSection = { heading: string; paragraphs: string[]; bullets?: string[] };
export type SeoFaq = { question: string; answer: string };
export type SeoPage = {
  slug: string;
  title: string;
  description: string;
  h1: string;
  /** Jawaban tegas paragraf pertama, untuk pembaca dan kutipan AI. */
  answer: string;
  sections: SeoSection[];
  /** Tabel kualitatif opsional (tanpa harga pesaing). */
  table?: { caption: string; head: string[]; rows: string[][] };
  steps?: { heading: string; items: string[] };
  faqs: SeoFaq[];
  related: Array<{ href: string; label: string }>;
};

const HONEST = {
  unofficial:
    "PesanPro adalah WA gateway unofficial, bukan layanan resmi dari Meta atau WhatsApp. Nomor bisa dibatasi atau diblokir WhatsApp, terutama kalau dipakai mengirim spam. Pakai nomor khusus usaha, kirim hanya ke orang yang setuju menerima pesan, dan jangan kirim ke nomor acak.",
  retention:
    "Secara bawaan isi pesan disimpan 30 hari dan media 24 jam. Konfigurasi operator dan referensi workflow aktif dapat memperpanjang retensi sampai data tidak lagi dibutuhkan.",
};

export const SEO_PAGES: SeoPage[] = [
  {
    slug: "wa-gateway-murah-umkm",
    title: "WA Gateway untuk UMKM Mulai Rp20 Ribu per Bulan",
    description:
      "PesanPro WA gateway unofficial untuk UMKM mulai Rp20.000/bulan untuk 3.000 pesan: broadcast, balasan otomatis kata kunci, jadwal kirim, API, webhook, plugin WordPress. Trial gratis 14 hari.",
    h1: "WA Gateway untuk UMKM",
    answer:
      "PesanPro adalah WA gateway unofficial untuk UMKM mulai Rp20.000 per bulan untuk 3.000 pesan dan 1 perangkat. Di dalamnya ada broadcast ke pelanggan, balasan otomatis kata kunci, jadwal kirim, API, webhook, dan plugin WordPress. Ada trial gratis 14 hari berisi 500 pesan, tanpa kartu kredit.",
    sections: [
      {
        heading: "Kenapa harganya bisa murah",
        paragraphs: [
          "PesanPro menghubungkan nomor WhatsApp usaha Anda lewat pindaian QR, seperti WhatsApp Web. Karena tidak memakai jalur resmi WhatsApp Business API dari Meta, tidak ada biaya per percakapan dari Meta, jadi harga paketnya bisa tetap rendah untuk usaha kecil.",
          "Konsekuensinya harus jelas dari awal: " + HONEST.unofficial,
        ],
      },
      {
        heading: "Yang didapat pemilik usaha",
        paragraphs: ["Satu dashboard untuk pekerjaan WhatsApp yang berulang setiap hari:"],
        bullets: [
          "Broadcast promo ke pelanggan yang sudah setuju menerima pesan, dengan jeda otomatis antar pesan.",
          "Balasan otomatis berdasarkan kata kunci, misalnya pelanggan mengetik \"harga\" atau \"jam buka\". Ini aturan kata kunci, bukan AI.",
          "Jadwal kirim untuk promo dan pengingat, disiapkan sekali lalu terkirim pada waktunya.",
          "API dan webhook untuk toko online dan aplikasi, plus plugin WordPress dan integrasi Google Forms.",
        ],
      },
      {
        heading: "Privasi, ditulis apa adanya",
        paragraphs: [HONEST.retention + " Password disimpan sebagai acakan (hash), bukan teks yang bisa dibaca."],
      },
    ],
    faqs: [
      { question: "Berapa harga WA gateway PesanPro untuk UMKM?", answer: "Starter Rp20.000/bulan untuk 3.000 pesan dan 1 perangkat. Bisnis Rp49.000/bulan untuk 12.000 pesan dan 3 perangkat. Pro Rp99.000/bulan untuk 40.000 pesan dan 5 perangkat. Harga dicek " + SEO_FACTS_CHECKED_AT + "." },
      { question: "Apakah PesanPro resmi dari WhatsApp atau Meta?", answer: "Tidak. PesanPro adalah WA gateway unofficial dan tidak berafiliasi dengan Meta. Nomor bisa dibatasi atau diblokir, jadi pakai nomor khusus usaha dan jangan spam." },
      { question: "Bisa coba dulu sebelum bayar?", answer: "Bisa. Trial gratis 14 hari berisi 500 pesan dan 1 perangkat, tanpa kartu kredit. Satu nomor WhatsApp hanya bisa memakai trial satu kali." },
      { question: "Apakah balasan otomatisnya memakai AI?", answer: "Tidak. Balasan otomatis PesanPro bekerja dengan aturan kata kunci yang Anda tulis sendiri. Pelanggan mengetik kata yang cocok, jawaban yang Anda siapkan terkirim." },
      { question: "Berapa lama isi pesan disimpan?", answer: HONEST.retention },
    ],
    related: [
      { href: "/harga-wa-gateway", label: "Berapa harga WA gateway per bulan" },
      { href: "/balasan-otomatis-whatsapp-kata-kunci", label: "Balasan otomatis WhatsApp kata kunci" },
      { href: "/wa-gateway-resmi-vs-unofficial", label: "WA gateway resmi vs unofficial" },
      { href: "/docs", label: "Panduan PesanPro" },
    ],
  },
  {
    slug: "alternatif-wablas",
    title: "Alternatif Wablas untuk UMKM: PesanPro Mulai Rp20 Ribu",
    description:
      "Cari alternatif Wablas? PesanPro WA gateway unofficial mulai Rp20.000/bulan untuk 3.000 pesan, ada broadcast, balasan otomatis kata kunci, API, webhook, plugin WordPress, dan trial 14 hari.",
    h1: "Alternatif Wablas untuk UMKM",
    answer:
      "Kalau Anda mencari alternatif Wablas untuk usaha kecil, PesanPro mulai Rp20.000 per bulan untuk 3.000 pesan, dengan broadcast, balasan otomatis kata kunci, jadwal kirim, API, webhook, dan plugin WordPress yang perlu dipasang. Ada trial gratis 14 hari berisi 500 pesan untuk membandingkan sendiri sebelum pindah.",
    sections: [
      {
        heading: "Bandingkan dengan cara yang benar",
        paragraphs: [
          "Kami tidak menulis harga Wablas di halaman ini karena harga penyedia lain berubah-ubah dan kami tidak mau mengarang. Cek harga resmi terbaru di situs Wablas, lalu bandingkan tiga hal: harga per bulan, jumlah pesan yang didapat, dan jumlah perangkat.",
          "Di PesanPro angkanya tetap dan tertulis: Starter Rp20.000 untuk 3.000 pesan, Bisnis Rp49.000 untuk 12.000 pesan, Pro Rp99.000 untuk 40.000 pesan (dicek " + SEO_FACTS_CHECKED_AT + ").",
        ],
      },
      {
        heading: "Status resmi dan risiko perlu dicek",
        paragraphs: [
          "PesanPro adalah WA gateway unofficial. Untuk Wablas, periksa status resmi dan ketentuan penyedia sebelum membandingkan. " + HONEST.unofficial,
        ],
      },
      {
        heading: "Cara pindah tanpa mengganggu pelanggan",
        paragraphs: [
          "Daftar trial dulu, hubungkan nomor khusus usaha lewat QR, lalu uji satu broadcast kecil ke pelanggan yang sudah setuju. Kalau hasilnya cocok, baru pindahkan jadwal promo dan aturan balasan otomatis Anda.",
        ],
      },
    ],
    table: {
      caption: "Perbandingan kualitatif. Harga Wablas cek di situs resminya.",
      head: ["Hal", "PesanPro", "Wablas"],
      rows: [
        ["Jenis layanan", "WA gateway unofficial", "Cek status resmi penyedia"],
        ["Harga mulai", "Rp20.000/bulan, 3.000 pesan", "Cek harga resmi terbaru"],
        ["Trial", "14 hari, 500 pesan", "Cek ketentuan resmi"],
        ["Balasan otomatis", "Kata kunci, bukan AI", "Cek fitur resmi"],
        ["Integrasi", "API, webhook, WordPress, Google Forms", "Cek fitur resmi"],
      ],
    },
    faqs: [
      { question: "Bagaimana membandingkan harga PesanPro dan Wablas?", answer: "PesanPro mulai Rp20.000/bulan untuk 3.000 pesan. Harga Wablas berubah dari waktu ke waktu, jadi bandingkan dengan harga resmi terbaru di situs mereka sebelum memutuskan." },
      { question: "Apakah PesanPro dan Wablas resmi dari Meta?", answer: "PesanPro tidak berafiliasi dengan Meta. Untuk Wablas, periksa status resmi penyedia. Risiko nomor dibatasi atau diblokir tetap perlu dipertimbangkan; pakai nomor khusus usaha dan jangan spam." },
      { question: "Bisa mencoba PesanPro sebelum pindah dari Wablas?", answer: "Bisa, trial gratis 14 hari berisi 500 pesan tanpa kartu kredit." },
      { question: "Fitur apa saja yang ada di PesanPro?", answer: "Broadcast, balasan otomatis kata kunci, jadwal kirim, API, webhook, plugin WordPress, dan integrasi Google Forms." },
      { question: "Berapa lama isi pesan disimpan di PesanPro?", answer: HONEST.retention },
    ],
    related: [
      { href: "/alternatif-fonnte", label: "Alternatif Fonnte dan PesanPro vs Fonnte" },
      { href: "/harga-wa-gateway", label: "Berapa harga WA gateway per bulan" },
      { href: "/wa-gateway-murah-umkm", label: "WA gateway murah untuk UMKM" },
      { href: "/docs", label: "Panduan PesanPro" },
    ],
  },
  {
    slug: "alternatif-fonnte",
    title: "Alternatif Fonnte dan PesanPro vs Fonnte untuk UMKM",
    description:
      "PesanPro vs Fonnte: WA gateway unofficial mulai Rp20.000/bulan untuk 3.000 pesan, broadcast, balasan otomatis kata kunci, API, webhook, WordPress, Google Forms, trial 14 hari.",
    h1: "Alternatif Fonnte: PesanPro vs Fonnte",
    answer:
      "Sebagai alternatif Fonnte, PesanPro adalah WA gateway unofficial mulai Rp20.000 per bulan untuk 3.000 pesan dan 1 perangkat, dengan broadcast, balasan otomatis kata kunci, jadwal kirim, API, webhook, plugin WordPress, dan integrasi Google Forms. Trial gratis 14 hari berisi 500 pesan, jadi Anda bisa membandingkan sendiri sebelum membayar.",
    sections: [
      {
        heading: "Yang dibandingkan, dan yang tidak kami karang",
        paragraphs: [
          "Harga dan batas paket Fonnte berubah dari waktu ke waktu, jadi kami tidak menulisnya di sini. Cek harga resmi terbaru di situs Fonnte, lalu sandingkan dengan angka PesanPro: Starter Rp20.000 untuk 3.000 pesan, Bisnis Rp49.000 untuk 12.000 pesan, Pro Rp99.000 untuk 40.000 pesan (dicek " + SEO_FACTS_CHECKED_AT + ").",
          "Bandingkan juga jumlah perangkat, ada tidaknya trial, dan integrasi yang Anda butuhkan, bukan harga saja.",
        ],
      },
      {
        heading: "Risiko PesanPro dan status penyedia",
        paragraphs: ["PesanPro adalah unofficial. Untuk Fonnte, periksa status resmi dan ketentuan penyedia sebelum membandingkan. " + HONEST.unofficial],
      },
      {
        heading: "Kapan PesanPro masuk akal dipilih",
        paragraphs: [
          "Kalau kebutuhan Anda broadcast ke pelanggan yang setuju, balasan kata kunci untuk pertanyaan berulang, dan notifikasi dari WordPress atau Google Forms, fitur tersebut dapat dipakai di PesanPro sesuai batas paket yang aktif. Plugin dan skrip integrasi perlu dipasang serta diuji.",
        ],
      },
    ],
    table: {
      caption: "Perbandingan kualitatif. Harga Fonnte cek di situs resminya.",
      head: ["Hal", "PesanPro", "Fonnte"],
      rows: [
        ["Jenis layanan", "WA gateway unofficial", "Cek status resmi penyedia"],
        ["Harga mulai", "Rp20.000/bulan, 3.000 pesan", "Cek harga resmi terbaru"],
        ["Trial", "14 hari, 500 pesan", "Cek ketentuan resmi"],
        ["Balasan otomatis", "Kata kunci, bukan AI", "Cek fitur resmi"],
        ["Integrasi", "API, webhook, WordPress, Google Forms", "Cek fitur resmi"],
      ],
    },
    faqs: [
      { question: "Bagaimana membandingkan harga PesanPro dan Fonnte?", answer: "PesanPro mulai Rp20.000/bulan untuk 3.000 pesan. Karena harga Fonnte bisa berubah, cek harga resmi terbaru mereka lalu hitung harga per 1.000 pesan di paket yang Anda bandingkan." },
      { question: "Apakah keduanya resmi dari Meta?", answer: "PesanPro tidak berafiliasi dengan Meta. Untuk Fonnte, periksa status resmi penyedia. Nomor bisa dibatasi atau diblokir; pakai nomor khusus usaha dan kirim hanya ke yang setuju." },
      { question: "Ada trial untuk membandingkan?", answer: "Ada. Trial PesanPro gratis 14 hari berisi 500 pesan, tanpa kartu kredit." },
      { question: "Balasan otomatis PesanPro memakai AI?", answer: "Tidak, memakai aturan kata kunci yang Anda tulis sendiri." },
      { question: "Berapa lama data pesan disimpan?", answer: HONEST.retention },
    ],
    related: [
      { href: "/alternatif-wablas", label: "Alternatif Wablas untuk UMKM" },
      { href: "/harga-wa-gateway", label: "Berapa harga WA gateway per bulan" },
      { href: "/notifikasi-google-forms-ke-whatsapp", label: "Notifikasi Google Forms ke WhatsApp" },
      { href: "/docs", label: "Panduan PesanPro" },
    ],
  },
  {
    slug: "notifikasi-google-forms-ke-whatsapp",
    title: "Notifikasi Google Forms ke WhatsApp Otomatis",
    description:
      "Dengan skrip integrasi, kiriman Google Forms dapat memicu notifikasi WhatsApp ke pengisi atau admin. PesanPro WA gateway unofficial mulai Rp20.000/bulan, trial 14 hari.",
    h1: "Notifikasi Google Forms ke WhatsApp",
    answer:
      "Dengan skrip integrasi Google Forms, kiriman formulir dapat memicu pesan WhatsApp: konfirmasi ke pengisi formulir, pemberitahuan ke admin, atau keduanya. PesanPro adalah WA gateway unofficial mulai Rp20.000 per bulan untuk 3.000 pesan, dengan trial gratis 14 hari berisi 500 pesan. Pasang dan uji skripnya terlebih dahulu.",
    sections: [
      {
        heading: "Untuk apa saja",
        paragraphs: ["Formulir yang biasanya berhenti di spreadsheet jadi langsung bergerak:"],
        bullets: [
          "Pendaftaran acara atau kelas: peserta menerima konfirmasi dan pengingat lewat WhatsApp.",
          "Pesanan dan pre-order: pembeli menerima ringkasan pesanan, admin menerima pemberitahuan pesanan baru.",
          "Survei dan pendataan: pengisi menerima ucapan terima kasih dan langkah berikutnya.",
        ],
      },
      {
        heading: "Syarat yang harus dipenuhi",
        paragraphs: [
          "Nomor WhatsApp pengisi harus ditulis di formulir, dan pengisi harus tahu nomornya akan dihubungi. Jangan mengirim ke nomor yang tidak memberi izin. " + HONEST.unofficial,
        ],
      },
    ],
    steps: {
      heading: "Cara menghubungkannya",
      items: [
        "Daftar PesanPro dan hubungkan nomor khusus usaha lewat pindaian QR.",
        "Buka panduan integrasi Google Forms di halaman Panduan PesanPro, ikuti langkah pemasangan skripnya.",
        "Tentukan kolom nomor WhatsApp dan isi pesan konfirmasinya.",
        "Kirim satu isian uji ke nomor Anda sendiri, pastikan pesannya sampai, baru sebarkan formulirnya.",
      ],
    },
    faqs: [
      { question: "Apakah notifikasi Google Forms ke WhatsApp ini resmi dari Meta?", answer: "Tidak. PesanPro adalah WA gateway unofficial. Nomor bisa dibatasi atau diblokir, jadi kirim hanya ke pengisi yang memberi nomornya dan setuju dihubungi." },
      { question: "Berapa biayanya?", answer: "Mulai Rp20.000/bulan untuk 3.000 pesan. Setiap notifikasi terhitung satu pesan. Trial gratis 14 hari berisi 500 pesan." },
      { question: "Pesan dikirim ke pengisi atau ke admin?", answer: "Bisa diatur: konfirmasi ke pengisi formulir, pemberitahuan ke admin, atau keduanya, selama nomornya tersedia." },
      { question: "Perlu bisa pemrograman?", answer: "Tidak perlu menulis aplikasi. Ikuti panduan integrasi tanpa kode di halaman Panduan PesanPro." },
      { question: "Berapa lama isi pesan disimpan?", answer: HONEST.retention },
    ],
    related: [
      { href: "/cara-pasang-notifikasi-whatsapp-wordpress", label: "Cara pasang notifikasi WhatsApp di WordPress" },
      { href: "/docs/07-integrasi-tanpa-kode", label: "Panduan integrasi tanpa kode" },
      { href: "/wa-gateway-murah-umkm", label: "WA gateway murah untuk UMKM" },
      { href: "/docs", label: "Semua panduan PesanPro" },
    ],
  },
  {
    slug: "balasan-otomatis-whatsapp-kata-kunci",
    title: "Balasan Otomatis WhatsApp Berdasarkan Kata Kunci",
    description:
      "Pelanggan mengetik \"harga\" atau \"jam buka\", PesanPro membalas otomatis dengan jawaban yang Anda tulis. Aturan kata kunci, bukan AI. Mulai Rp20.000/bulan, trial 14 hari.",
    h1: "Balasan Otomatis WhatsApp Kata Kunci",
    answer:
      "Balasan otomatis PesanPro bekerja dengan kata kunci: pelanggan mengetik \"harga\", \"alamat\", atau \"jam buka\", lalu jawaban yang sudah Anda tulis terkirim sendiri, termasuk di luar jam kerja. Ini aturan kata kunci, bukan AI; isi jawaban diambil dari teks yang Anda siapkan, sementara pengiriman tetap bergantung pada perangkat dan WhatsApp. Harganya mulai Rp20.000 per bulan untuk 3.000 pesan.",
    sections: [
      {
        heading: "Kenapa kata kunci, bukan AI",
        paragraphs: [
          "Pertanyaan pelanggan usaha kebanyakan berulang: harga, stok, alamat, jam buka, cara pesan. Untuk pertanyaan seperti itu, jawaban tetap yang Anda tulis sendiri lebih dapat diprediksi daripada jawaban yang dihasilkan AI. Kalau tidak ada aturan yang cocok, tidak ada balasan berbasis kata kunci; aturan FALLBACK dapat diatur terpisah.",
        ],
      },
      {
        heading: "Contoh aturan yang biasa dipakai",
        paragraphs: ["Mulai dari tiga pertanyaan paling sering masuk:"],
        bullets: [
          "\"harga\" atau \"berapa\" dibalas daftar harga dan cara pesan.",
          "\"alamat\" atau \"lokasi\" dibalas alamat toko dan tautan peta.",
          "\"jam buka\" dibalas jam operasional dan hari libur.",
        ],
      },
      {
        heading: "Batas yang perlu diketahui",
        paragraphs: [
          HONEST.unofficial + " Balasan otomatis hanya menjawab orang yang menghubungi Anda lebih dulu, jadi jangan dipakai untuk menyapa nomor acak.",
        ],
      },
    ],
    faqs: [
      { question: "Apakah balasan otomatis ini memakai AI atau chatbot?", answer: "Tidak. Ini aturan kata kunci: kata yang cocok memicu jawaban yang Anda tulis. Tidak ada jawaban karangan." },
      { question: "Apa yang terjadi kalau pelanggan bertanya di luar kata kunci?", answer: "Jika tidak ada aturan yang cocok, tidak ada balasan berbasis kata kunci yang dikirim. Aturan FALLBACK dapat dikonfigurasi terpisah; pengiriman tetap bergantung pada perangkat dan WhatsApp." },
      { question: "Berapa biayanya?", answer: "Mulai Rp20.000/bulan untuk 3.000 pesan, termasuk broadcast dan jadwal kirim. Trial gratis 14 hari berisi 500 pesan." },
      { question: "Apakah layanan ini resmi dari Meta?", answer: "Tidak, PesanPro adalah WA gateway unofficial. Pakai nomor khusus usaha dan jangan spam." },
      { question: "Berapa lama isi pesan disimpan?", answer: HONEST.retention },
    ],
    related: [
      { href: "/docs/03-auto-reply", label: "Panduan balasan otomatis" },
      { href: "/wa-gateway-murah-umkm", label: "WA gateway murah untuk UMKM" },
      { href: "/harga-wa-gateway", label: "Berapa harga WA gateway per bulan" },
      { href: "/docs", label: "Semua panduan PesanPro" },
    ],
  },
  {
    slug: "wa-gateway-resmi-vs-unofficial",
    title: "WA Gateway Resmi vs Unofficial: Mana yang Cocok untuk UMKM?",
    description:
      "Perbedaan WA gateway resmi (WhatsApp Business API) dan unofficial: harga, aturan template, risiko nomor diblokir, dan kapan UMKM sebaiknya memilih yang mana.",
    h1: "WA Gateway Resmi vs Unofficial",
    answer:
      "WA gateway resmi memakai WhatsApp Business API dari Meta: nomor tetap dapat dibatasi atau diblokir meski jalurnya disetujui Meta, tetapi ada biaya per percakapan dan aturan template yang ketat. WA gateway unofficial seperti PesanPro menghubungkan nomor lewat QR seperti WhatsApp Web dengan struktur biaya yang berbeda: mulai Rp20.000 per bulan, tetapi nomor bisa dibatasi atau diblokir. Untuk UMKM yang mengirim ke pelanggan yang sudah setuju, unofficial sering cukup; untuk volume besar dan kebutuhan kepastian, jalur resmi lebih tepat.",
    sections: [
      {
        heading: "Jalur resmi: beraturan, berbayar per percakapan",
        paragraphs: [
          "WhatsApp Business API adalah jalur yang disediakan Meta untuk bisnis. Pesan promosi memakai template yang harus disetujui, dan setiap percakapan dikenai biaya sesuai kategori. Cocok untuk perusahaan dengan volume besar yang tidak boleh mengambil risiko nomor.",
        ],
      },
      {
        heading: "Jalur unofficial: biaya berbeda, fleksibel, ada risiko",
        paragraphs: [
          "PesanPro menghubungkan nomor WhatsApp biasa lewat QR dan tidak memakai WhatsApp Business API berbayar. Paketnya mulai Rp20.000 per bulan untuk 3.000 pesan. " + HONEST.unofficial,
        ],
      },
      {
        heading: "Cara memilih dengan jujur",
        paragraphs: ["Tanya tiga hal ke usaha Anda sendiri:"],
        bullets: [
          "Penerima pesan Anda pelanggan yang sudah setuju, atau orang asing? Untuk orang asing, jangan pakai unofficial, dan sebenarnya jangan kirim sama sekali.",
          "Kalau nomor ini diblokir besok, usaha Anda berhenti atau hanya terganggu? Kalau berhenti, pakai jalur resmi atau pisahkan nomor khusus usaha.",
          "Volume Anda ratusan pesan sebulan atau puluhan ribu? Semakin besar volume dan semakin promosi isinya, semakin kuat alasan pindah ke resmi.",
        ],
      },
    ],
    table: {
      caption: "Perbandingan kualitatif jalur resmi dan unofficial.",
      head: ["Hal", "Resmi (WhatsApp Business API)", "Unofficial (mis. PesanPro)"],
      rows: [
        ["Jalur", "Disetujui Meta", "QR seperti WhatsApp Web"],
        ["Biaya", "Per percakapan, sesuai kategori", "Paket bulanan, mulai Rp20.000"],
        ["Template promosi", "Harus disetujui Meta", "Tidak ada persetujuan template"],
        ["Risiko nomor diblokir", "Tetap ada; ikuti aturan Meta", "Ada, terutama bila spam"],
        ["Cocok untuk", "Volume besar, kebutuhan kepastian", "UMKM, pelanggan yang setuju"],
      ],
    },
    faqs: [
      { question: "Apakah WA gateway unofficial aman?", answer: "Tidak bebas risiko. Nomor bisa dibatasi atau diblokir WhatsApp. Risiko turun kalau memakai nomor khusus usaha, mengirim hanya ke yang setuju, memberi jeda, dan tidak spam, tetapi tidak pernah nol." },
      { question: "Apakah PesanPro resmi dari Meta?", answer: "Tidak. PesanPro adalah WA gateway unofficial dan tidak berafiliasi dengan Meta atau WhatsApp." },
      { question: "Kapan sebaiknya memakai jalur resmi?", answer: "Kalau volume pesan besar, isi pesannya promosi ke banyak orang, atau nomor yang dipakai tidak boleh terganggu sama sekali." },
      { question: "Berapa harga PesanPro?", answer: "Starter Rp20.000/bulan untuk 3.000 pesan, Bisnis Rp49.000 untuk 12.000 pesan, Pro Rp99.000 untuk 40.000 pesan. Trial gratis 14 hari berisi 500 pesan." },
      { question: "Berapa lama isi pesan disimpan di PesanPro?", answer: HONEST.retention },
    ],
    related: [
      { href: "/wa-gateway-murah-umkm", label: "WA gateway murah untuk UMKM" },
      { href: "/harga-wa-gateway", label: "Berapa harga WA gateway per bulan" },
      { href: "/alternatif-wablas", label: "Alternatif Wablas untuk UMKM" },
      { href: "/docs", label: "Panduan PesanPro" },
    ],
  },
  {
    slug: "harga-wa-gateway",
    title: "Berapa Harga WA Gateway per Bulan di Indonesia?",
    description:
      "Harga WA gateway PesanPro: Starter Rp20.000/bulan 3.000 pesan, Bisnis Rp49.000 12.000 pesan, Pro Rp99.000 40.000 pesan, trial gratis 14 hari 500 pesan. Aplikasi broadcast WhatsApp murah untuk UMKM.",
    h1: "Berapa Harga WA Gateway per Bulan?",
    answer:
      "Di PesanPro, harga WA gateway mulai Rp20.000 per bulan untuk 3.000 pesan dan 1 perangkat (Starter). Paket Bisnis Rp49.000 per bulan untuk 12.000 pesan dan 3 perangkat, Pro Rp99.000 per bulan untuk 40.000 pesan dan 5 perangkat. Ada trial gratis 14 hari berisi 500 pesan. Untuk aplikasi broadcast WhatsApp murah bagi UMKM, paket Starter biasanya sudah cukup untuk mulai.",
    sections: [
      {
        heading: "Kenapa harga antar penyedia berbeda jauh",
        paragraphs: [
          "Penyedia jalur resmi WhatsApp Business API membayar biaya per percakapan ke Meta, jadi harganya mengikuti volume dan kategori pesan. Gateway unofficial seperti PesanPro tidak membayar biaya itu, jadi bisa menjual paket bulanan tetap. Selisih harga itu datang bersama selisih risiko: " + HONEST.unofficial,
        ],
      },
      {
        heading: "Cara menghitung kebutuhan Anda",
        paragraphs: [
          "Hitung pesan keluar sebulan: broadcast ke 200 pelanggan empat kali sebulan berarti 800 pesan, ditambah balasan otomatis dan notifikasi. Kalau totalnya di bawah 3.000, Starter cukup. Naik paket kapan saja saat kebutuhan tumbuh; tidak ada kontrak jangka panjang.",
        ],
      },
    ],
    faqs: [
      { question: "Berapa harga WA gateway termurah di PesanPro?", answer: "Starter Rp20.000/bulan untuk 3.000 pesan dan 1 perangkat, termasuk broadcast, balasan otomatis kata kunci, jadwal kirim, API, dan webhook. Plugin WordPress perlu dipasang dan diuji." },
      { question: "Apa paket broadcast WhatsApp termurah di PesanPro?", answer: "Paket Starter PesanPro mulai Rp20.000/bulan untuk 3.000 pesan, dengan trial gratis 14 hari. Bandingkan harga resmi penyedia lain sebelum memutuskan, dan ingat PesanPro adalah jalur unofficial." },
      { question: "Ada biaya tersembunyi per pesan?", answer: "Kuota pesan mengikuti paket yang dipilih. Bandingkan juga ketentuan dan biaya pihak ketiga dari penyedia." },
      { question: "Bisa coba gratis dulu?", answer: "Bisa, trial 14 hari berisi 500 pesan tanpa kartu kredit. Satu nomor WhatsApp hanya bisa memakai trial satu kali." },
      { question: "Apakah harga ini resmi dari Meta?", answer: "Tidak. PesanPro adalah WA gateway unofficial, bukan layanan Meta, dan harganya adalah harga PesanPro sendiri, dicek " + SEO_FACTS_CHECKED_AT + "." },
      { question: "Berapa lama isi pesan disimpan?", answer: HONEST.retention },
    ],
    related: [
      { href: "/wa-gateway-murah-umkm", label: "WA gateway murah untuk UMKM" },
      { href: "/wa-gateway-resmi-vs-unofficial", label: "WA gateway resmi vs unofficial" },
      { href: "/alternatif-fonnte", label: "Alternatif Fonnte dan PesanPro vs Fonnte" },
      { href: "/docs/15-tagihan-dan-pembayaran", label: "Panduan tagihan dan pembayaran" },
    ],
  },
  {
    slug: "cara-pasang-notifikasi-whatsapp-wordpress",
    title: "Cara Pasang Notifikasi WhatsApp di WordPress",
    description:
      "Pasang plugin WordPress PesanPro agar pesanan dan formulir website langsung terkirim ke WhatsApp. WA gateway unofficial mulai Rp20.000/bulan, trial 14 hari.",
    h1: "Cara Pasang Notifikasi WhatsApp di WordPress",
    answer:
      "Notifikasi WhatsApp di WordPress bisa dipasang dengan plugin PesanPro: instal pluginnya, hubungkan dengan kunci API dari dashboard PesanPro, tentukan nomor penerima, lalu uji kirim. Pesanan WooCommerce dan kiriman formulir bisa langsung dikabari ke WhatsApp admin atau pelanggan. PesanPro adalah WA gateway unofficial mulai Rp20.000 per bulan untuk 3.000 pesan, dengan trial gratis 14 hari.",
    sections: [
      {
        heading: "Yang bisa dinotifikasikan",
        paragraphs: ["Satu plugin untuk kejadian penting di website toko Anda:"],
        bullets: [
          "Pesanan baru WooCommerce terkirim ke WhatsApp admin, dan konfirmasi ke pembeli.",
          "Kiriman formulir kontak (misalnya Contact Form 7 atau Elementor) diteruskan ke WhatsApp.",
          "Penerima tetap yang Anda tentukan sendiri, supaya formulir publik tidak bisa dipakai orang asing untuk mengirim spam lewat nomor Anda.",
        ],
      },
      {
        heading: "Keamanan yang jangan dilewatkan",
        paragraphs: [
          "Pasang captcha atau anti-spam pada formulir publik, pakai kunci API dengan izin sesempit yang dibutuhkan, dan cabut kunci itu kalau plugin dilepas. " + HONEST.unofficial,
        ],
      },
    ],
    steps: {
      heading: "Langkah pemasangan",
      items: [
        "Daftar PesanPro, hubungkan nomor khusus usaha lewat QR, lalu buat kunci API di dashboard.",
        "Instal plugin PesanPro di WordPress Anda dan masukkan alamat layanan serta kunci API-nya.",
        "Tentukan nomor penerima notifikasi dan isi pesannya.",
        "Kirim satu pesanan atau formulir uji ke nomor Anda sendiri, pastikan notifikasinya sampai.",
        "Ikuti panduan integrasi lengkap di halaman Panduan PesanPro untuk rincian tiap formulir dan WooCommerce.",
      ],
    },
    faqs: [
      { question: "Apakah plugin ini resmi dari WhatsApp atau Meta?", answer: "Tidak. PesanPro adalah WA gateway unofficial. Nomor bisa dibatasi atau diblokir, jadi pakai nomor khusus usaha dan jangan spam." },
      { question: "Berapa biayanya?", answer: "Mulai Rp20.000/bulan untuk 3.000 pesan, termasuk API, webhook, broadcast, dan balasan otomatis kata kunci. Trial gratis 14 hari berisi 500 pesan." },
      { question: "Apakah bisa untuk WooCommerce?", answer: "Bisa. Pesanan baru dapat dinotifikasikan ke WhatsApp admin dan pembeli, mengikuti panduan integrasi PesanPro." },
      { question: "Bagaimana mencegah formulir disalahgunakan spam?", answer: "Pakai penerima tetap yang Anda tentukan, pasang captcha atau anti-spam, dan gunakan kunci API berizin sempit. Cabut kunci bila plugin dilepas." },
      { question: "Berapa lama isi pesan disimpan?", answer: HONEST.retention },
    ],
    related: [
      { href: "/notifikasi-google-forms-ke-whatsapp", label: "Notifikasi Google Forms ke WhatsApp" },
      { href: "/docs/07-integrasi-tanpa-kode", label: "Panduan integrasi tanpa kode" },
      { href: "/wa-gateway-murah-umkm", label: "WA gateway murah untuk UMKM" },
      { href: "/docs", label: "Semua panduan PesanPro" },
    ],
  },
];

export function getSeoPage(slug: string): SeoPage {
  const page = SEO_PAGES.find((item) => item.slug === slug);
  if (!page) throw new Error(`Halaman SEO tidak dikenal: ${slug}`);
  return page;
}

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || "https://pesanpro.kingofcoding.my.id";

export function seoMetadata(slug: string): Metadata {
  const page = getSeoPage(slug);
  const url = `${BASE_URL}/${page.slug}`;
  return {
    title: page.title,
    description: page.description,
    alternates: { canonical: url },
    openGraph: {
      type: "website",
      locale: "id_ID",
      siteName: "PesanPro",
      title: page.title,
      description: page.description,
      url,
    },
    twitter: { card: "summary_large_image", title: page.title, description: page.description },
  };
}
