// Pilihan cepat satuan jual katalog. Pemilik usaha tetap bisa mengetik
// satuan sendiri, misalnya "ikat" atau "250 gram". Dipisah dari catalog.ts
// supaya bisa dipakai komponen dashboard tanpa menarik kode server.
export const CATALOG_UNIT_PRESETS = [
  "pcs",
  "butir",
  "kg",
  "gram",
  "100 gram",
  "500 gram",
  "liter",
  "500 ml",
  "lusin",
  "pack",
  "box",
  "meter",
] as const;
