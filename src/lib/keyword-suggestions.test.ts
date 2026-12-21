import { describe, expect, it } from "vitest";
import { KEYWORD_SUGGESTION_GROUPS } from "./keyword-suggestions";

const DANGEROUS_INTENTS = [
  "nego",
  "komplain_barang",
  "komplain_pengiriman",
  "tanya_garansi",
  "batalkan_pesanan",
  "ubah_pesanan",
  "tidak_jelas",
  "minta_admin_manusia",
];

describe("saran kata kunci balasan otomatis", () => {
  it("memuat kelompok maksud yang aman disarankan", () => {
    expect(KEYWORD_SUGGESTION_GROUPS.map((group) => group.intent)).toEqual([
      "tanya_harga",
      "tanya_stok",
      "cara_order",
      "tanya_ongkir",
      "tanya_lokasi",
      "tanya_jam_buka",
      "minta_resi",
      "tanya_promo",
      "tanya_pembayaran",
    ]);
  });

  it("tidak menyarankan maksud yang butuh admin manusia", () => {
    for (const group of KEYWORD_SUGGESTION_GROUPS) {
      expect(DANGEROUS_INTENTS).not.toContain(group.intent);
    }
  });

  it("tiap kelompok punya 6 sampai 10 frasa pendek yang tidak kosong dan tidak duplikat", () => {
    for (const group of KEYWORD_SUGGESTION_GROUPS) {
      expect(group.label.trim()).not.toBe("");
      expect(group.keywords.length).toBeGreaterThanOrEqual(6);
      expect(group.keywords.length).toBeLessThanOrEqual(10);
      const seen = new Set<string>();
      for (const keyword of group.keywords) {
        expect(keyword.trim()).toBe(keyword);
        expect(keyword).not.toBe("");
        expect(keyword.length).toBeLessThanOrEqual(24);
        expect(seen.has(keyword.toLowerCase())).toBe(false);
        seen.add(keyword.toLowerCase());
      }
    }
  });
});
