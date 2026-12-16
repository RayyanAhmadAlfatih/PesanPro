import { describe, expect, it } from "vitest";
import { SEO_PAGES, seoMetadata } from "./seo-pages";

describe("halaman SEO/GEO", () => {
  it("slug unik dan metadata lengkap", () => {
    const slugs = SEO_PAGES.map((page) => page.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const page of SEO_PAGES) {
      const metadata = seoMetadata(page.slug);
      expect(metadata.title).toBeTruthy();
      expect(metadata.description).toBeTruthy();
      expect(metadata.alternates?.canonical).toContain(`/${page.slug}`);
      expect(metadata.openGraph).toBeTruthy();
    }
  });

  it("setiap halaman jujur soal unofficial dan retensi, FAQ 4-6", () => {
    for (const page of SEO_PAGES) {
      const text = JSON.stringify(page).toLowerCase();
      expect(text).toContain("unofficial");
      expect(text).toContain("30 hari");
      expect(text).toContain("24 jam");
      expect(page.faqs.length).toBeGreaterThanOrEqual(4);
      expect(page.faqs.length).toBeLessThanOrEqual(6);
    }
  });

  it("tidak mengarang harga pesaing", () => {
    for (const page of SEO_PAGES.filter((item) => item.slug.startsWith("alternatif-"))) {
      for (const row of page.table?.rows ?? []) {
        // Kolom pesaing tidak boleh berisi angka rupiah.
        expect(row[2] ?? "").not.toMatch(/rp\s?\d/i);
      }
    }
  });
});
