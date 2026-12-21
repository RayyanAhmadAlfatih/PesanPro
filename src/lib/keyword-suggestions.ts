/**
 * Saran kata kunci balasan otomatis dari kamus maksud chat.
 *
 * Hanya maksud yang aman dijawab aturan pemilik toko yang disarankan.
 * Maksud yang butuh admin manusia (nego, komplain, garansi, batal, ubah)
 * sengaja tidak ada di sini supaya tidak terpicu balasan otomatis.
 * Frasa pendek dan cocok dipakai sebagai keyword CONTAINS.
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
    keywords: ["berapa", "harga", "brp", "harganya", "biaya", "tarif", "kena berapa", "price list"],
  },
  {
    intent: "tanya_stok",
    label: "Pelanggan tanya stok",
    keywords: ["ready", "stok", "ada stok", "masih ada", "tersedia", "restock", "kosong", "habis"],
  },
  {
    intent: "cara_order",
    label: "Pelanggan tanya cara pesan",
    keywords: ["cara order", "cara pesan", "gimana order", "mau order", "mau pesan", "checkout", "format order"],
  },
  {
    intent: "tanya_ongkir",
    label: "Pelanggan tanya ongkir",
    keywords: ["ongkir", "ongkos kirim", "biaya kirim", "kirim ke", "gratis ongkir", "free ongkir"],
  },
  {
    intent: "tanya_lokasi",
    label: "Pelanggan tanya alamat",
    keywords: ["alamat", "lokasi", "di mana", "dimana", "maps", "share loc", "toko di"],
  },
  {
    intent: "tanya_jam_buka",
    label: "Pelanggan tanya jam buka",
    keywords: ["jam buka", "buka jam", "tutup jam", "jam operasional", "hari ini buka", "besok buka"],
  },
  {
    intent: "minta_resi",
    label: "Pelanggan minta resi",
    keywords: ["resi", "nomor resi", "no resi", "lacak paket", "tracking", "cek paket"],
  },
  {
    intent: "tanya_promo",
    label: "Pelanggan tanya promo",
    keywords: ["promo", "diskon", "ada promo", "potongan harga", "sale", "voucher"],
  },
  {
    intent: "tanya_pembayaran",
    label: "Pelanggan tanya cara bayar",
    keywords: ["cara bayar", "pembayaran", "transfer", "qris", "cod", "bayar pakai", "rekening"],
  },
];
