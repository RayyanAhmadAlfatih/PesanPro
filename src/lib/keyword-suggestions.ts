/**
 * Saran kata kunci balasan otomatis dari kamus maksud chat.
 *
 * Hanya maksud yang aman dijawab aturan pemilik toko yang disarankan.
 * Maksud yang butuh admin manusia (nego, komplain, garansi, batal, ubah)
 * sengaja tidak ada di sini supaya tidak terpicu balasan otomatis.
 * Frasa pendek dan cocok dipakai sebagai keyword CONTAINS.
 *
 * Kata tunggal yang ambigu sengaja tidak disarankan. Di kamus 29.000 frasa,
 * "berapa" hanya 40% tanya harga (sisanya lama kirim, ongkir, ukuran),
 * "harga" 38% (mayoritas nego), "habis" 12% (mayoritas komplain), dan
 * "transfer" 34% (mayoritas konfirmasi pembayaran). Frasa dua kata di bawah
 * dipilih karena jauh lebih tepat sasaran di kamus yang sama, walau
 * jangkauannya lebih sempit: lebih baik diam daripada nyelonong.
 */
export type KeywordSuggestionGroup = {
  /** Label maksud kamus, untuk ditelusuri. */
  intent: string;
  /** Judul kelompok bahasa polos untuk pemilik toko. */
  label: string;
  /** Kata kunci pendek yang bisa diklik untuk mengisi aturan. */
  keywords: string[];
};

export const KEYWORD_SUGGESTION_GROUPS: KeywordSuggestionGroup[] = [
  {
    intent: "tanya_harga",
    label: "Pelanggan tanya harga",
    keywords: ["harganya berapa", "berapa harganya", "berapa ya kak", "kena berapa", "harganya brp"],
  },
  {
    intent: "tanya_stok",
    label: "Pelanggan tanya stok",
    keywords: ["ada stok", "masih ready", "stoknya ada", "masih tersedia"],
  },
  {
    intent: "cara_order",
    label: "Pelanggan tanya cara pesan",
    keywords: ["cara order", "cara pesan", "mau order", "format order", "order gimana", "cara belinya"],
  },
  {
    intent: "tanya_ongkir",
    label: "Pelanggan tanya ongkir",
    keywords: ["ongkir", "ongkos kirim", "biaya kirim", "ongkirnya berapa", "cek ongkir", "ongkir ke"],
  },
  {
    intent: "tanya_lokasi",
    label: "Pelanggan tanya alamat",
    keywords: ["alamat toko", "lokasi toko", "alamatnya di mana", "lokasinya di mana", "shareloc", "google maps"],
  },
  {
    intent: "tanya_jam_buka",
    label: "Pelanggan tanya jam buka",
    keywords: ["buka jam", "tutup jam", "hari ini buka", "besok buka", "buka sampai jam", "jam buka"],
  },
  {
    intent: "minta_resi",
    label: "Pelanggan minta resi",
    keywords: ["nomor resi", "no resi", "tracking", "minta resi", "resi pengiriman"],
  },
  {
    intent: "tanya_promo",
    label: "Pelanggan tanya promo",
    keywords: ["promo", "ada promo", "promo apa", "promo hari ini", "lagi ada promo"],
  },
  {
    intent: "tanya_pembayaran",
    label: "Pelanggan tanya cara bayar",
    keywords: ["cara bayar", "bayar pakai apa", "metode pembayaran", "bisa transfer", "bisa qris", "qris bisa"],
  },
];
