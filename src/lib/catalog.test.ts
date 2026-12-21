import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Role } from "@prisma/client";

const mocks = vi.hoisted(() => ({
  resolveTenantId: vi.fn(),
  requireEntitlement: vi.fn(),
  settingsFindUnique: vi.fn(),
  settingsUpdate: vi.fn(),
  settingsCreate: vi.fn(),
  productFindMany: vi.fn(),
  productFindFirst: vi.fn(),
  productCount: vi.fn(),
  productCreate: vi.fn(),
  productUpdateMany: vi.fn(),
  productDeleteMany: vi.fn(),
  orderFindMany: vi.fn(),
  orderFindFirst: vi.fn(),
  orderFindUnique: vi.fn(),
  orderCreate: vi.fn(),
  orderUpdateMany: vi.fn(),
  orderGroupBy: vi.fn(),
  variantFindMany: vi.fn(),
  variantCreate: vi.fn(),
  variantUpdateMany: vi.fn(),
  variantDeleteMany: vi.fn(),
  userFindUnique: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("./billing", () => ({
  resolveTenantId: mocks.resolveTenantId,
  requireEntitlement: mocks.requireEntitlement,
}));
vi.mock("./prisma", () => ({
  prisma: {
    catalogSettings: { findUnique: mocks.settingsFindUnique, update: mocks.settingsUpdate, create: mocks.settingsCreate },
    catalogProduct: {
      findMany: mocks.productFindMany,
      findFirst: mocks.productFindFirst,
      count: mocks.productCount,
      create: mocks.productCreate,
      updateMany: mocks.productUpdateMany,
      deleteMany: mocks.productDeleteMany,
    },
    catalogOrder: {
      findMany: mocks.orderFindMany,
      findFirst: mocks.orderFindFirst,
      findUnique: mocks.orderFindUnique,
      create: mocks.orderCreate,
      updateMany: mocks.orderUpdateMany,
      groupBy: mocks.orderGroupBy,
    },
    catalogProductVariant: {
      findMany: mocks.variantFindMany,
      create: mocks.variantCreate,
      updateMany: mocks.variantUpdateMany,
      deleteMany: mocks.variantDeleteMany,
    },
    user: { findUnique: mocks.userFindUnique },
    $transaction: mocks.transaction,
  },
}));

import {
  buildCatalogOrderWhatsappText,
  cancelCatalogOrder,
  catalogProductInputSchema,
  catalogSettingsInputSchema,
  catalogSlugSchema,
  confirmCatalogOrder,
  createCatalogProduct,
  createPublicCatalogOrder,
  deleteCatalogProduct,
  expireCatalogOrders,
  getPublicCatalog,
  slugifyShopName,
  updateCatalogProduct,
  updateCatalogSettings,
} from "./catalog";
import { resolveCatalogAccent } from "./catalog-accent";

const actor = { id: "user-1", role: "USER" as Role };
const now = new Date("2026-12-18T10:00:00.000Z");

function tx() {
  return {
    catalogProduct: {
      count: mocks.productCount,
      create: mocks.productCreate,
      findFirst: mocks.productFindFirst,
      updateMany: mocks.productUpdateMany,
    },
    catalogOrder: {
      findFirst: mocks.orderFindFirst,
      findUnique: mocks.orderFindUnique,
      create: mocks.orderCreate,
      updateMany: mocks.orderUpdateMany,
    },
    catalogProductVariant: {
      findMany: mocks.variantFindMany,
      create: mocks.variantCreate,
      updateMany: mocks.variantUpdateMany,
      deleteMany: mocks.variantDeleteMany,
    },
  };
}

const settings = {
  id: "settings-1",
  tenantId: "tenant-1",
  slug: "gilbywangi",
  shopName: "Gilbywangi",
  whatsappNumber: "6281234567890",
  description: null,
  logoUrl: null,
  bannerUrl: null,
  accentColor: "hijau",
  flatShippingFee: 10000,
  isActive: true,
  createdAt: now,
  updatedAt: now,
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.resolveTenantId.mockResolvedValue("tenant-1");
  mocks.requireEntitlement.mockResolvedValue({ feature: "CATALOG_PRODUCTS", enabled: true, limit: BigInt(20), source: "PLAN" });
  mocks.transaction.mockImplementation(async (operation: (client: unknown) => unknown) => operation(tx()));
  mocks.orderFindMany.mockResolvedValue([]);
  mocks.variantFindMany.mockResolvedValue([]);
  mocks.variantUpdateMany.mockResolvedValue({ count: 1 });
  mocks.variantDeleteMany.mockResolvedValue({ count: 1 });
  mocks.settingsFindUnique.mockResolvedValue(settings);
  mocks.orderFindUnique.mockResolvedValue(null);
  vi.stubEnv("AUTH_SECRET", "test-catalog-replay-secret");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("slug dan validasi", () => {
  it("membuat slug dari nama usaha", () => {
    expect(slugifyShopName("Gilbywangi Parfum Laundry!")).toBe("gilbywangi-parfum-laundry");
    expect(slugifyShopName("Toko Café Sari")).toBe("toko-cafe-sari");
    expect(slugifyShopName("Dashboard")).toBe("dashboard-usaha");
  });

  it("menolak slug cadangan dan format salah", () => {
    expect(catalogSlugSchema.safeParse("dashboard").success).toBe(false);
    expect(catalogSlugSchema.safeParse("Toko Saya").success).toBe(false);
    expect(catalogSlugSchema.safeParse("toko-saya").success).toBe(true);
  });

  it("foto hanya boleh URL https tanpa kredensial", () => {
    const base = { name: "Parfum", price: 10000, stock: 1 };
    expect(catalogProductInputSchema.safeParse({ ...base, imageUrl: "https://contoh.id/foto.jpg" }).success).toBe(true);
    expect(catalogProductInputSchema.safeParse({ ...base, imageUrl: "http://contoh.id/foto.jpg" }).success).toBe(false);
    expect(catalogProductInputSchema.safeParse({ ...base, imageUrl: "https://user:pass@contoh.id/foto.jpg" }).success).toBe(false);
    expect(catalogProductInputSchema.safeParse({ ...base, stock: -1 }).success).toBe(false);
    expect(catalogProductInputSchema.safeParse({ ...base, price: -5 }).success).toBe(false);
  });
});

describe("produk dashboard", () => {
  it("menolak tambah produk saat batas paket tercapai", async () => {
    mocks.productCount.mockResolvedValue(20);
    await expect(createCatalogProduct(actor, { name: "Parfum", price: 10000, stock: 1 }))
      .rejects.toMatchObject({ code: "CATALOG_PRODUCT_LIMIT_REACHED", status: 409 });
    expect(mocks.productCreate).not.toHaveBeenCalled();
  });

  it("edit dan hapus produk tenant lain tidak ketemu", async () => {
    mocks.productUpdateMany.mockResolvedValue({ count: 0 });
    await expect(updateCatalogProduct(actor, "produk-tenant-lain", { name: "X", price: 1, stock: 1 }))
      .rejects.toMatchObject({ code: "CATALOG_PRODUCT_NOT_FOUND", status: 404 });
    expect(mocks.productUpdateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "produk-tenant-lain", tenantId: "tenant-1" },
    }));

    mocks.productDeleteMany.mockResolvedValue({ count: 0 });
    await expect(deleteCatalogProduct(actor, "produk-tenant-lain"))
      .rejects.toMatchObject({ code: "CATALOG_PRODUCT_NOT_FOUND", status: 404 });
    expect(mocks.productDeleteMany).toHaveBeenCalledWith({ where: { id: "produk-tenant-lain", tenantId: "tenant-1" } });
  });
});

describe("order publik", () => {
  const input = {
    productId: "product-1",
    quantity: 2,
    customerName: "Budi",
    address: "Purworejo",
    idempotencyKey: "order-key-123",
    // Kiriman pelanggan yang mencoba memanipulasi harga harus diabaikan.
    price: 1,
    total: 1,
  };

  it("harga dari database dan stok dikurangkan atomik hanya kalau cukup", async () => {
    mocks.productFindFirst.mockResolvedValue({ id: "product-1", name: "Parfum 1 liter", price: 50000 });
    mocks.productUpdateMany.mockResolvedValue({ count: 1 });
    mocks.orderCreate.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      id: "order-1", ...data, status: "PENDING_PAYMENT", confirmedAt: null, cancelledAt: null,
      createdAt: now, updatedAt: now,
    }));

    const result = await createPublicCatalogOrder("gilbywangi", input);

    expect(mocks.productUpdateMany).toHaveBeenCalledWith({
      where: { id: "product-1", tenantId: "tenant-1", isHidden: false, stock: { gte: 2 } },
      data: { stock: { decrement: 2 } },
    });
    expect(result).toMatchObject({ order: { unitPrice: 50000, total: 110000 } });
    if (!("whatsappUrl" in result)) throw new Error("WhatsApp URL missing");
    expect(result.whatsappUrl).toContain("https://wa.me/6281234567890?text=");
    expect(decodeURIComponent(result.whatsappUrl)).toContain("Kode order: PP-");
  });

  it("stok tidak cukup: order tidak dibuat", async () => {
    mocks.productFindFirst.mockResolvedValue({ id: "product-1", name: "Parfum 1 liter", price: 50000 });
    mocks.productUpdateMany.mockResolvedValue({ count: 0 });

    await expect(createPublicCatalogOrder("gilbywangi", input))
      .rejects.toMatchObject({ code: "CATALOG_STOCK_NOT_ENOUGH", status: 409 });
    expect(mocks.orderCreate).not.toHaveBeenCalled();
  });

  it("klik ganda dengan kunci sama mengembalikan order yang sama tanpa menahan stok lagi", async () => {
    mocks.orderFindUnique.mockResolvedValue({
      id: "order-1", tenantId: "tenant-1", productId: "product-1", code: "PP-ABCD1234",
      productName: "Parfum 1 liter", unitPrice: 50000, quantity: 2, shippingFee: 10000,
      total: 110000, customerName: "Budi", customerPhone: null, address: "Purworejo",
      note: null, status: "PENDING_PAYMENT", idempotencyKey: "order-key-123",
      expiresAt: new Date(now.getTime() + 1000), confirmedAt: null, cancelledAt: null,
      createdAt: now, updatedAt: now,
    });

    const result = await createPublicCatalogOrder("gilbywangi", input);

    expect(result).toMatchObject({ duplicate: true, order: { code: "PP-ABCD1234" } });
    expect(mocks.productUpdateMany).not.toHaveBeenCalled();
    expect(mocks.orderCreate).not.toHaveBeenCalled();
  });

  it("replay dengan key sama tetapi identitas berbeda hanya mengembalikan status", async () => {
    mocks.orderFindUnique.mockResolvedValue({
      id: "order-1", tenantId: "tenant-1", productId: "product-1", code: "PP-ABCD1234",
      productName: "Parfum 1 liter", unitPrice: 50000, quantity: 2, shippingFee: 10000,
      total: 110000, customerName: "Budi", customerPhone: "6281111111111", address: "Purworejo",
      note: "catatan rahasia", status: "PENDING_PAYMENT", idempotencyKey: "order-key-123",
      expiresAt: new Date(now.getTime() + 1000), confirmedAt: null, cancelledAt: null,
      createdAt: now, updatedAt: now,
    });

    const result = await createPublicCatalogOrder("gilbywangi", {
      ...input,
      customerName: "Orang Lain",
      customerPhone: "6282222222222",
      address: "Jakarta",
      note: "identitas berbeda",
    });

    expect(result).toEqual({ duplicate: true, orderStatus: "PENDING_PAYMENT" });
    expect(JSON.stringify(result)).not.toContain("Budi");
    expect(JSON.stringify(result)).not.toContain("Purworejo");
    expect(JSON.stringify(result)).not.toContain("catatan rahasia");
    expect(JSON.stringify(result)).not.toContain("wa.me");
    expect(mocks.orderCreate).not.toHaveBeenCalled();
    expect(mocks.productUpdateMany).not.toHaveBeenCalled();
  });

  it("replay sah dengan token tetap idempoten tanpa order atau stok dobel", async () => {
    const orderRow = {
      id: "order-1", tenantId: "tenant-1", productId: "product-1", code: "PP-ABCD1234",
      productName: "Parfum 1 liter", unitPrice: 50000, quantity: 2, shippingFee: 10000,
      total: 110000, customerName: "Budi", customerPhone: null, address: "Purworejo",
      note: null, status: "PENDING_PAYMENT", idempotencyKey: "order-key-123",
      expiresAt: new Date(now.getTime() + 1000), confirmedAt: null, cancelledAt: null,
      createdAt: now, updatedAt: now,
    };
    mocks.productFindFirst.mockResolvedValue({ id: "product-1", name: "Parfum 1 liter", price: 50000 });
    mocks.productUpdateMany.mockResolvedValue({ count: 1 });
    mocks.orderCreate.mockResolvedValue(orderRow);

    const created = await createPublicCatalogOrder("gilbywangi", input);
    if (!("replayToken" in created)) throw new Error("Replay token missing");
    mocks.orderFindUnique.mockResolvedValue(orderRow);
    const replay = await createPublicCatalogOrder("gilbywangi", {
      ...input,
      customerName: "Nama berubah",
      replayToken: created.replayToken,
    });

    expect(replay).toMatchObject({ duplicate: true, order: { code: "PP-ABCD1234" } });
    expect(mocks.orderCreate).toHaveBeenCalledTimes(1);
    expect(mocks.productUpdateMany).toHaveBeenCalledTimes(1);
  });

  it("katalog publik berhenti saat langganan pemilik mati", async () => {
    mocks.requireEntitlement.mockRejectedValue(new Error("subscription expired"));
    await expect(getPublicCatalog("gilbywangi")).resolves.toBeNull();
    await expect(createPublicCatalogOrder("gilbywangi", input))
      .rejects.toMatchObject({ code: "CATALOG_NOT_FOUND", status: 404 });
    expect(mocks.productUpdateMany).not.toHaveBeenCalled();
  });

  it("produk tenant lain atau tersembunyi tidak bisa dipesan", async () => {
    mocks.productFindFirst.mockResolvedValue(null);
    await expect(createPublicCatalogOrder("gilbywangi", input))
      .rejects.toMatchObject({ code: "CATALOG_PRODUCT_NOT_FOUND", status: 404 });
    expect(mocks.productFindFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "product-1", tenantId: "tenant-1", isHidden: false },
    }));
  });
});

describe("konfirmasi, batal, kedaluwarsa", () => {
  it("konfirmasi tidak menyentuh stok lagi", async () => {
    mocks.orderUpdateMany.mockResolvedValue({ count: 1 });
    mocks.orderFindFirst.mockResolvedValue({
      id: "order-1", code: "PP-1", productId: "product-1", productName: "Parfum",
      unitPrice: 50000, quantity: 1, shippingFee: 0, total: 50000, customerName: "Budi",
      customerPhone: null, address: null, note: null, status: "CONFIRMED",
      expiresAt: now, confirmedAt: now, cancelledAt: null, createdAt: now, updatedAt: now,
      tenantId: "tenant-1", idempotencyKey: "k",
    });

    const order = await confirmCatalogOrder(actor, "order-1");

    expect(order.status).toBe("CONFIRMED");
    expect(mocks.orderUpdateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: "order-1", tenantId: "tenant-1", status: "PENDING_PAYMENT" }),
    }));
    expect(mocks.productUpdateMany).not.toHaveBeenCalled();
  });

  it("batal manual mengembalikan stok satu kali", async () => {
    mocks.orderFindFirst.mockResolvedValue({ id: "order-1", productId: "product-1", quantity: 3, status: "PENDING_PAYMENT" });
    mocks.orderUpdateMany.mockResolvedValue({ count: 1 });
    mocks.orderFindUnique.mockResolvedValue({
      id: "order-1", code: "PP-1", productId: "product-1", productName: "Parfum",
      unitPrice: 50000, quantity: 3, shippingFee: 0, total: 150000, customerName: "Budi",
      customerPhone: null, address: null, note: null, status: "CANCELLED",
      expiresAt: now, confirmedAt: null, cancelledAt: now, createdAt: now, updatedAt: now,
      tenantId: "tenant-1", idempotencyKey: "k",
    });
    mocks.productUpdateMany.mockResolvedValue({ count: 1 });

    await cancelCatalogOrder(actor, "order-1");

    expect(mocks.productUpdateMany).toHaveBeenCalledWith({
      where: { id: "product-1", tenantId: "tenant-1" },
      data: { stock: { increment: 3 } },
    });
  });

  it("kedaluwarsa mengembalikan stok, dan jalan kedua tidak mengembalikan lagi", async () => {
    mocks.orderFindMany.mockResolvedValue([
      { id: "order-1", tenantId: "tenant-1", productId: "product-1", quantity: 2 },
    ]);
    mocks.orderUpdateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    mocks.productUpdateMany.mockResolvedValue({ count: 1 });

    await expect(expireCatalogOrders(now)).resolves.toBe(1);
    await expect(expireCatalogOrders(now)).resolves.toBe(0);
    expect(mocks.productUpdateMany).toHaveBeenCalledTimes(1);
  });

  it("teks WA memuat kode order dan total", () => {
    const text = buildCatalogOrderWhatsappText({
      shopName: "Gilbywangi", code: "PP-ABCD1234", productName: "Parfum 1 liter",
      quantity: 2, unitPrice: 50000, shippingFee: 0, total: 100000,
      customerName: "Budi", address: "Purworejo",
    });
    expect(text).toContain("Kode order: PP-ABCD1234");
    expect(text).toContain("Total sebelum ongkir: Rp100.000");
    expect(text).toContain("ditahan 3 jam");
  });
});

describe("custom tampilan katalog", () => {
  const baseSettings = {
    shopName: "Gilbywangi",
    slug: "gilbywangi",
    whatsappNumber: "6281234567890",
    flatShippingFee: 10000,
    isActive: true,
  };

  it("warna aksen hanya dari preset, nilai tidak dikenal jatuh ke bawaan", () => {
    expect(catalogSettingsInputSchema.safeParse({ ...baseSettings, accentColor: "teal" }).success).toBe(true);
    expect(catalogSettingsInputSchema.safeParse({ ...baseSettings, accentColor: "#ff0000" }).success).toBe(false);
    expect(catalogSettingsInputSchema.safeParse({ ...baseSettings, accentColor: "ungu" }).success).toBe(false);
    expect(resolveCatalogAccent("warna-aneh").value).toBe("hijau");
    expect(resolveCatalogAccent(null).value).toBe("hijau");
    expect(resolveCatalogAccent("terracotta").buttonForeground).toBe("#FFFFFF");
  });

  it("logo dan banner hanya URL https, deskripsi maksimal 280 huruf", () => {
    expect(catalogSettingsInputSchema.safeParse({
      ...baseSettings,
      description: "Parfum laundry untuk usaha dan rumahan.",
      logoUrl: "https://contoh.id/logo.png",
      bannerUrl: "https://contoh.id/banner.jpg",
    }).success).toBe(true);
    expect(catalogSettingsInputSchema.safeParse({ ...baseSettings, logoUrl: "http://contoh.id/logo.png" }).success).toBe(false);
    expect(catalogSettingsInputSchema.safeParse({ ...baseSettings, bannerUrl: "https://user:pass@contoh.id/banner.jpg" }).success).toBe(false);
    expect(catalogSettingsInputSchema.safeParse({ ...baseSettings, description: "a".repeat(281) }).success).toBe(false);
    expect(catalogSettingsInputSchema.safeParse({ ...baseSettings, description: "", logoUrl: "", bannerUrl: null }).success).toBe(true);
  });

  it("klien lama tanpa field custom tidak menghapus pengaturan custom", async () => {
    mocks.settingsUpdate.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      ...settings, ...data,
    }));
    await updateCatalogSettings(actor, baseSettings);
    const data = mocks.settingsUpdate.mock.calls[0][0].data;
    expect(data).not.toHaveProperty("description");
    expect(data).not.toHaveProperty("logoUrl");
    expect(data).not.toHaveProperty("bannerUrl");
    expect(data).not.toHaveProperty("accentColor");
  });

  it("field custom yang dikirim kosong dikosongkan, warna preset disimpan", async () => {
    mocks.settingsUpdate.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      ...settings, ...data,
    }));
    const result = await updateCatalogSettings(actor, {
      ...baseSettings,
      description: "  Parfum laundry.  ",
      logoUrl: "",
      bannerUrl: null,
      accentColor: "teal",
    });
    expect(mocks.settingsUpdate).toHaveBeenCalledWith(expect.objectContaining({
      where: { tenantId: "tenant-1" },
      data: expect.objectContaining({
        description: "Parfum laundry.",
        logoUrl: null,
        bannerUrl: null,
        accentColor: "teal",
      }),
    }));
    expect(result).toMatchObject({ description: "Parfum laundry.", logoUrl: null, accentColor: "teal" });
  });

  it("katalog publik membawa custom dan warna tidak dikenal jadi bawaan", async () => {
    mocks.settingsFindUnique.mockResolvedValue({
      ...settings,
      description: "Parfum laundry.",
      logoUrl: "https://contoh.id/logo.png",
      bannerUrl: "https://contoh.id/banner.jpg",
      accentColor: "warna-aneh",
    });
    mocks.productFindMany.mockResolvedValue([]);
    const catalog = await getPublicCatalog("gilbywangi");
    expect(catalog).toMatchObject({
      description: "Parfum laundry.",
      logoUrl: "https://contoh.id/logo.png",
      bannerUrl: "https://contoh.id/banner.jpg",
      accentColor: "hijau",
    });
  });
});


describe("varian dan satuan jual", () => {
  const variantRow = {
    id: "variant-1", productId: "product-1", tenantId: "tenant-1",
    name: "Aroma Sakura", price: 12000, stock: 10, isHidden: false,
    sortOrder: 0, createdAt: now, updatedAt: now,
  };
  const kgProduct = {
    id: "product-1", name: "Bawang goreng", description: null, price: 80000,
    stock: 5, unitLabel: "kg", minQuantity: 1, quantityStep: 1,
    imageUrl: null, isHidden: false, tenantId: "tenant-1",
    createdAt: now, updatedAt: now,
  };

  it("validasi satuan, minimum, kelipatan, dan varian", () => {
    const base = { name: "Telur", price: 2000, stock: 100 };
    expect(catalogProductInputSchema.safeParse({ ...base, unitLabel: "butir", minQuantity: 10, quantityStep: 5 }).success).toBe(true);
    expect(catalogProductInputSchema.safeParse({ ...base, unitLabel: "100 gram" }).success).toBe(true);
    expect(catalogProductInputSchema.safeParse({ ...base, unitLabel: "x".repeat(25) }).success).toBe(false);
    expect(catalogProductInputSchema.safeParse({ ...base, unitLabel: "  " }).success).toBe(false);
    expect(catalogProductInputSchema.safeParse({ ...base, minQuantity: 0 }).success).toBe(false);
    expect(catalogProductInputSchema.safeParse({ ...base, quantityStep: 1001 }).success).toBe(false);
    expect(catalogProductInputSchema.safeParse({
      ...base,
      variants: [{ name: "Sakura", price: 1, stock: 1 }, { name: "sakura", price: 2, stock: 2 }],
    }).success).toBe(false);
    expect(catalogProductInputSchema.safeParse({
      ...base,
      variants: Array.from({ length: 51 }, (_, i) => ({ name: `V${i}`, price: 1, stock: 1 })),
    }).success).toBe(false);
  });

  it("order per kg memakai harga dan satuan produk, teks WA jelas", async () => {
    mocks.productFindFirst.mockResolvedValue(kgProduct);
    mocks.productUpdateMany.mockResolvedValue({ count: 1 });
    mocks.orderCreate.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      id: "order-1", ...data, status: "PENDING_PAYMENT", confirmedAt: null,
      cancelledAt: null, createdAt: now, updatedAt: now,
    }));

    const result = await createPublicCatalogOrder("gilbywangi", {
      productId: "product-1", quantity: 2, customerName: "Budi",
      idempotencyKey: "order-kg-123",
    });

    expect(result).toMatchObject({ order: { unitPrice: 80000, unitLabel: "kg", total: 170000 } });
    if (!("whatsappUrl" in result)) throw new Error("WhatsApp URL missing");
    const text = decodeURIComponent(result.whatsappUrl);
    expect(text).toContain("Jumlah: 2 x kg");
    expect(text).toContain("Harga: Rp80.000 / kg x 2");
  });

  it("jumlah tidak sesuai minimum dan kelipatan ditolak", async () => {
    mocks.productFindFirst.mockResolvedValue({
      ...kgProduct, name: "Telur ayam", unitLabel: "butir", minQuantity: 10, quantityStep: 5, stock: 100,
    });
    await expect(createPublicCatalogOrder("gilbywangi", {
      productId: "product-1", quantity: 12, customerName: "Budi",
      idempotencyKey: "order-telur-1",
    })).rejects.toMatchObject({ code: "CATALOG_QUANTITY_INVALID", status: 400 });
    await expect(createPublicCatalogOrder("gilbywangi", {
      productId: "product-1", quantity: 5, customerName: "Budi",
      idempotencyKey: "order-telur-2",
    })).rejects.toMatchObject({ code: "CATALOG_QUANTITY_INVALID" });
    expect(mocks.orderCreate).not.toHaveBeenCalled();
    expect(mocks.productUpdateMany).not.toHaveBeenCalled();
  });

  it("order bervarian memakai harga dan stok varian, bukan produk induk", async () => {
    mocks.productFindFirst.mockResolvedValue({ ...kgProduct, name: "Parfum laundry", unitLabel: "100 gram", price: 99999, stock: 0 });
    mocks.variantFindMany.mockResolvedValue([variantRow]);
    mocks.orderCreate.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      id: "order-1", ...data, status: "PENDING_PAYMENT", confirmedAt: null,
      cancelledAt: null, createdAt: now, updatedAt: now,
    }));

    const result = await createPublicCatalogOrder("gilbywangi", {
      productId: "product-1", variantId: "variant-1", quantity: 3,
      customerName: "Budi", idempotencyKey: "order-varian-1",
    });

    expect(mocks.variantUpdateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: "variant-1", tenantId: "tenant-1", stock: { gte: 3 } }),
      data: { stock: { decrement: 3 } },
    }));
    expect(mocks.productUpdateMany).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      order: { unitPrice: 12000, variantName: "Aroma Sakura", unitLabel: "100 gram", total: 46000 },
    });
    if (!("whatsappUrl" in result)) throw new Error("WhatsApp URL missing");
    const text = decodeURIComponent(result.whatsappUrl);
    expect(text).toContain("Varian: Aroma Sakura");
    expect(text).toContain("Jumlah: 3 x 100 gram");
  });

  it("produk bervarian tanpa pilihan varian ditolak, varian habis ditolak", async () => {
    mocks.productFindFirst.mockResolvedValue(kgProduct);
    mocks.variantFindMany.mockResolvedValue([variantRow]);
    await expect(createPublicCatalogOrder("gilbywangi", {
      productId: "product-1", quantity: 1, customerName: "Budi",
      idempotencyKey: "order-varian-2",
    })).rejects.toMatchObject({ code: "CATALOG_VARIANT_REQUIRED" });

    mocks.variantUpdateMany.mockResolvedValue({ count: 0 });
    await expect(createPublicCatalogOrder("gilbywangi", {
      productId: "product-1", variantId: "variant-1", quantity: 99,
      customerName: "Budi", idempotencyKey: "order-varian-3",
    })).rejects.toMatchObject({ code: "CATALOG_STOCK_NOT_ENOUGH" });
    expect(mocks.orderCreate).not.toHaveBeenCalled();
  });

  it("batal order bervarian mengembalikan stok ke varian", async () => {
    mocks.orderFindFirst.mockResolvedValue({
      id: "order-1", productId: "product-1", variantId: "variant-1",
      variantName: "Aroma Sakura", quantity: 3, status: "PENDING_PAYMENT",
    });
    mocks.orderUpdateMany.mockResolvedValue({ count: 1 });
    mocks.orderFindUnique.mockResolvedValue({
      id: "order-1", code: "PP-1", productId: "product-1", productName: "Parfum",
      variantId: "variant-1", variantName: "Aroma Sakura", unitLabel: "100 gram",
      unitPrice: 12000, quantity: 3, shippingFee: 0, total: 36000, customerName: "Budi",
      customerPhone: null, address: null, note: null, status: "CANCELLED",
      expiresAt: now, confirmedAt: null, cancelledAt: now, createdAt: now, updatedAt: now,
      tenantId: "tenant-1", idempotencyKey: "k",
    });

    await cancelCatalogOrder(actor, "order-1");

    expect(mocks.variantUpdateMany).toHaveBeenCalledWith({
      where: { id: "variant-1", tenantId: "tenant-1" },
      data: { stock: { increment: 3 } },
    });
    expect(mocks.productUpdateMany).not.toHaveBeenCalled();
  });

  it("simpan produk beserta varian dalam satu transaksi", async () => {
    mocks.productCount.mockResolvedValue(0);
    mocks.productCreate.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      ...kgProduct, ...data, id: "product-9",
    }));
    mocks.variantCreate.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      id: `variant-${String(data.sortOrder)}`, ...data, createdAt: now, updatedAt: now,
    }));

    const created = await createCatalogProduct(actor, {
      name: "Bawang goreng", price: 12000, stock: 20, unitLabel: "100 gram",
      variants: [
        { name: "Original", price: 12000, stock: 10 },
        { name: "Pedas", price: 13000, stock: 10 },
      ],
    });

    expect(mocks.variantCreate).toHaveBeenCalledTimes(2);
    expect(created).toMatchObject({
      unitLabel: "100 gram",
      variants: [{ name: "Original" }, { name: "Pedas" }],
    });
  });

  it("total order raksasa ditolak sebelum stok ditahan", async () => {
    mocks.productFindFirst.mockResolvedValue({ ...kgProduct, price: 1_000_000_000, stock: 100000 });
    await expect(createPublicCatalogOrder("gilbywangi", {
      productId: "product-1", quantity: 100000, customerName: "Budi",
      idempotencyKey: "order-raksasa-1",
    })).rejects.toMatchObject({ code: "CATALOG_TOTAL_TOO_LARGE" });
    expect(mocks.productUpdateMany).not.toHaveBeenCalled();
    expect(mocks.orderCreate).not.toHaveBeenCalled();
  });
});
