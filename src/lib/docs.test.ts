import { describe, expect, it } from "vitest";
import { isInternalGuideSlug, listGuides, readGuide } from "./docs";
import { groupGuides, guideDisplayTitle, searchGuides } from "./docs-groups";

describe("in-app documentation", () => {
  it("lists every public guide in order", async () => {
    const guides = await listGuides();
    // 01-08 are public; 09 (margin) and 10 (admin) are internal and hidden.
    expect(guides.length).toBeGreaterThanOrEqual(8);
    expect(guides[0].slug).toBe("01-memulai-umkm");
    expect(guides[0].title).toContain("Memulai");
  });

  it("hides internal operator guides from the public list", async () => {
    const publicGuides = await listGuides();
    expect(publicGuides.some((guide) => isInternalGuideSlug(guide.slug))).toBe(false);

    const allGuides = await listGuides({ includeInternal: true });
    expect(allGuides.some((guide) => isInternalGuideSlug(guide.slug))).toBe(true);
    expect(allGuides.length).toBeGreaterThan(publicGuides.length);
  });

  it("keeps the margin guide (09) unreadable without the superadmin flag", async () => {
    expect(isInternalGuideSlug("09-paket-dan-margin")).toBe(true);
    expect(await readGuide("09-paket-dan-margin")).toBeNull();
    expect(await readGuide("09-paket-dan-margin", { includeInternal: true })).not.toBeNull();
    expect((await listGuides()).some((guide) => guide.slug.startsWith("09-"))).toBe(false);
  });

  it("renders markdown and rewrites relative .md links to /docs", async () => {
    const guide = await readGuide("01-memulai-umkm");
    expect(guide).not.toBeNull();
    expect(guide?.html).toContain("<h1");
    // 01 still cross-links other public guides; the internal margin guide link
    // was removed when 09 became superadmin-only.
    expect(guide?.html).toContain('href="/docs/12-menu-pengiriman"');
    expect(guide?.html).not.toContain('href="/docs/09-paket-dan-margin"');
  });

  it("hides the file-order number from the article title and heading", async () => {
    const guide = await readGuide("18-katalog");
    expect(guide?.title).toBe("Katalog");
    expect(guide?.html).toContain("<h1>Katalog</h1>");
  });

  it("keeps internal guides unreadable without the superadmin flag", async () => {
    const internalSlug = (await listGuides({ includeInternal: true })).find((guide) => isInternalGuideSlug(guide.slug))?.slug;
    expect(internalSlug).toBeDefined();
    expect(await readGuide(internalSlug!)).toBeNull();
    expect(await readGuide(internalSlug!, { includeInternal: true })).not.toBeNull();
  });

  it("groups every public guide exactly once, in learning order", async () => {
    const guides = await listGuides();
    const groups = groupGuides(guides);
    const grouped = groups.flatMap((group) => group.guides.map((guide) => guide.slug));
    expect([...grouped].sort()).toEqual(guides.map((guide) => guide.slug).sort());
    expect(new Set(grouped).size).toBe(grouped.length);
    expect(groups[0].label).toBe("Baru mulai");
    expect(groups[0].guides.map((guide) => guide.slug)).toEqual([
      "01-memulai-umkm",
      "16-perangkat-dan-qr",
      "17-keamanan-akun",
    ]);
    const jualan = groups.find((group) => group.label === "Jualan lewat WhatsApp");
    expect(jualan?.guides.map((guide) => guide.slug)).toContain("18-katalog");
    expect(jualan?.guides.map((guide) => guide.slug)).toContain("03-auto-reply");
    const developer = groups.find((group) => group.label === "Untuk developer");
    expect(developer?.guides.map((guide) => guide.slug)).toContain("05-api-developer");
    // Internal guides never leak into a public group.
    expect(grouped.some((slug) => isInternalGuideSlug(slug))).toBe(false);
  });

  it("puts internal guides in their own group for superadmins", async () => {
    const groups = groupGuides(await listGuides({ includeInternal: true }));
    const internal = groups.find((group) => group.label === "Internal operator");
    expect(internal?.guides.map((guide) => guide.slug)).toEqual([
      "09-paket-dan-margin",
      "10-panduan-admin",
    ]);
  });

  it("strips the file number from card titles but keeps plain titles", () => {
    expect(guideDisplayTitle("01 — Memulai untuk UMKM")).toBe("Memulai untuk UMKM");
    expect(guideDisplayTitle("Balasan Otomatis")).toBe("Balasan Otomatis");
  });

  it("searches guides by title and summary words", async () => {
    const guides = await listGuides();
    expect(searchGuides(guides, "katalog").map((guide) => guide.slug)).toContain("18-katalog");
    expect(searchGuides(guides, "  ")).toEqual(guides);
    expect(searchGuides(guides, "kata-yang-tidak-ada-xyz")).toEqual([]);
  });

  it("rejects a slug that could escape the guides directory", async () => {
    expect(await readGuide("../package")).toBeNull();
    expect(await readGuide("01-memulai-umkm/../../package")).toBeNull();
  });
});
