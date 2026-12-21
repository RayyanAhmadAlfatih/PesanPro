/**
 * Preset warna aksen katalog publik.
 *
 * Warna custom pemilik toko tidak bebas: hanya pilihan di daftar ini, semua
 * dari palet DESIGN.md, supaya tulisan di atasnya tetap terbaca. File ini
 * sumber kebenaran tunggal untuk validasi server, dashboard, dan katalog
 * publik. Jangan impor Prisma atau modul server lain dari sini, file ini
 * dipakai komponen klien juga.
 */

export type CatalogAccentPreset = {
  value: string;
  label: string;
  /** Contoh warna yang ditampilkan di tombol pilihan dashboard. */
  swatch: string;
  /** Latar dan tulisan kotak inisial atau logo di kepala katalog. */
  initialBackground: string;
  initialForeground: string;
  /** Latar dan tulisan label "Dipilih" pada produk. */
  labelBackground: string;
  labelForeground: string;
  /** Latar dan tulisan tombol utama pesan lewat WhatsApp. */
  buttonBackground: string;
  buttonForeground: string;
};

export const CATALOG_ACCENT_PRESETS: CatalogAccentPreset[] = [
  {
    // Bawaan PesanPro: sama seperti tampilan katalog sebelum ada custom.
    value: "hijau",
    label: "Hijau PesanPro",
    swatch: "#1A3300",
    initialBackground: "#FFE95C",
    initialForeground: "#1A3300",
    labelBackground: "#FFE95C",
    labelForeground: "#1A3300",
    buttonBackground: "#1A3300",
    buttonForeground: "#FFFFFF",
  },
  {
    value: "kuning",
    label: "Kuning",
    swatch: "#FFE95C",
    initialBackground: "#FFE95C",
    initialForeground: "#1A3300",
    labelBackground: "#FFE95C",
    labelForeground: "#1A3300",
    buttonBackground: "#FFE95C",
    buttonForeground: "#1A3300",
  },
  {
    value: "mint",
    label: "Mint",
    swatch: "#D5F5C2",
    initialBackground: "#D5F5C2",
    initialForeground: "#1A3300",
    labelBackground: "#D5F5C2",
    labelForeground: "#1A3300",
    buttonBackground: "#D5F5C2",
    buttonForeground: "#1A3300",
  },
  {
    value: "teal",
    label: "Teal",
    swatch: "#A8E5E5",
    initialBackground: "#A8E5E5",
    initialForeground: "#1A3300",
    labelBackground: "#A8E5E5",
    labelForeground: "#1A3300",
    buttonBackground: "#A8E5E5",
    buttonForeground: "#1A3300",
  },
  {
    value: "blush",
    label: "Merah muda",
    swatch: "#F6D0FF",
    initialBackground: "#F6D0FF",
    initialForeground: "#1A3300",
    labelBackground: "#F6D0FF",
    labelForeground: "#1A3300",
    buttonBackground: "#F6D0FF",
    buttonForeground: "#1A3300",
  },
  {
    value: "terracotta",
    label: "Terracotta",
    swatch: "#CB5521",
    initialBackground: "#CB5521",
    initialForeground: "#FFFFFF",
    labelBackground: "#CB5521",
    labelForeground: "#FFFFFF",
    buttonBackground: "#CB5521",
    buttonForeground: "#FFFFFF",
  },
];

export const DEFAULT_CATALOG_ACCENT = CATALOG_ACCENT_PRESETS[0];

export const CATALOG_ACCENT_VALUES = CATALOG_ACCENT_PRESETS.map((preset) => preset.value);

/** Nilai lama atau tidak dikenal di database jatuh ke bawaan, halaman tidak rusak. */
export function resolveCatalogAccent(value: string | null | undefined): CatalogAccentPreset {
  return CATALOG_ACCENT_PRESETS.find((preset) => preset.value === value) ?? DEFAULT_CATALOG_ACCENT;
}
