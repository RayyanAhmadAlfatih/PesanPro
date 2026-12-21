import { Prisma, type CatalogOrder, type CatalogProduct, type CatalogSettings, type Role } from "@prisma/client";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { requireEntitlement, resolveTenantId } from "./billing";
import { CATALOG_ACCENT_VALUES, resolveCatalogAccent } from "./catalog-accent";
import { MessageJobError } from "./message-job-errors";
import { prisma } from "./prisma";

/**
 * Katalog produk tenant versi pertama.
 *
 * Keputusan yang dikunci pemilik:
 * - Foto hanya URL https milik pemilik usaha. Tidak ada unggah/simpan file,
 *   model zero-media PesanPro tetap utuh.
 * - Stok ditahan sejak order dibuat selama 3 jam. Lewat batas, order batal
 *   dan stok kembali. Produk habis tampil "Habis", kecuali disembunyikan manual.
 * - Ongkir tahap 1: ongkir rata dari pengaturan, 0 berarti tanya admin.
 * - Harga order selalu diambil dari database, bukan kiriman pelanggan.
 */

export const CATALOG_HOLD_MS = 3 * 60 * 60 * 1000;

export type CatalogActor = { id: string; role: Role; ownerId?: string | null };

const RESERVED_SLUGS = new Set([
  "admin", "api", "auth", "dashboard", "docs", "login", "register",
  "pesanpro", "support", "bantuan", "billing", "tagihan", "katalog",
]);

export function slugifyShopName(name: string): string {
  const slug = name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/g, "");
  const candidate = slug.length >= 3 ? slug : `usaha-${slug || "baru"}`;
  return RESERVED_SLUGS.has(candidate) ? `${candidate}-usaha` : candidate;
}

export const catalogSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Alamat katalog minimal 3 huruf")
  .max(64, "Alamat katalog maksimal 64 huruf")
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Alamat katalog hanya boleh huruf kecil, angka, dan tanda hubung")
  .refine((slug) => !RESERVED_SLUGS.has(slug), "Alamat katalog itu tidak bisa dipakai, pilih yang lain");

const httpsImageUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .refine((value) => {
    try {
      const url = new URL(value);
      return url.protocol === "https:" && !url.username && !url.password;
    } catch {
      return false;
    }
  }, "Link foto harus diawali https://");

export const catalogProductInputSchema = z.object({
  name: z.string().trim().min(1, "Nama produk wajib diisi").max(160),
  description: z.string().trim().max(500).optional().nullable(),
  price: z.number().int().min(0).max(1_000_000_000),
  stock: z.number().int().min(0).max(1_000_000),
  imageUrl: httpsImageUrlSchema.optional().nullable(),
  isHidden: z.boolean().optional(),
});
export type CatalogProductInput = z.infer<typeof catalogProductInputSchema>;

// Link gambar custom boleh dikosongkan dengan string kosong atau null.
// Tidak dikirim sama sekali berarti pengaturan lama dipertahankan, lihat
// updateCatalogSettings.
const optionalHttpsImageUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .refine((value) => {
    if (value === "") return true;
    try {
      const url = new URL(value);
      return url.protocol === "https:" && !url.username && !url.password;
    } catch {
      return false;
    }
  }, "Link foto harus diawali https://")
  .optional()
  .nullable();

export const catalogSettingsInputSchema = z.object({
  shopName: z.string().trim().min(1, "Nama usaha wajib diisi").max(120),
  slug: catalogSlugSchema,
  whatsappNumber: z
    .string()
    .trim()
    .regex(/^\+?[0-9]{9,15}$/, "Nomor WhatsApp hanya boleh angka, contoh 6281234567890")
    .optional()
    .nullable(),
  description: z.string().trim().max(280, "Deskripsi toko maksimal 280 huruf").optional().nullable(),
  logoUrl: optionalHttpsImageUrlSchema,
  bannerUrl: optionalHttpsImageUrlSchema,
  accentColor: z
    .enum(CATALOG_ACCENT_VALUES as [string, ...string[]], {
      message: "Warna aksen harus dipilih dari pilihan yang tersedia",
    })
    .optional(),
  flatShippingFee: z.number().int().min(0).max(10_000_000),
  isActive: z.boolean(),
});
export type CatalogSettingsInput = z.infer<typeof catalogSettingsInputSchema>;

export const catalogOrderInputSchema = z.object({
  productId: z.string().trim().min(1).max(191),
  quantity: z.number().int().min(1).max(100),
  customerName: z.string().trim().min(1, "Nama wajib diisi").max(120),
  customerPhone: z.string().trim().regex(/^\+?[0-9]{9,15}$/).optional().nullable(),
  address: z.string().trim().max(500).optional().nullable(),
  note: z.string().trim().max(500).optional().nullable(),
  idempotencyKey: z.string().trim().min(8).max(80),
  replayToken: z.string().trim().max(256).optional(),
});
export type CatalogOrderInput = z.infer<typeof catalogOrderInputSchema>;

export function normalizeWhatsappNumber(value: string | null | undefined): string | null {
  if (!value) return null;
  const digits = value.replace(/\D/g, "");
  if (digits.length < 9 || digits.length > 15) return null;
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  return digits;
}

export function formatRupiah(value: number): string {
  return `Rp${value.toLocaleString("id-ID")}`;
}

function catalogError(code: string, message: string, status: number) {
  return new MessageJobError(code, message, status, false);
}

async function tenantIdFor(actor: CatalogActor): Promise<string> {
  const tenantId = await resolveTenantId(actor.id);
  if (!tenantId) throw catalogError("CATALOG_TENANT_NOT_FOUND", "Akun tidak ditemukan", 404);
  return tenantId;
}

// Kolom custom katalog. Ditulis sebagai tipe sendiri supaya kode tetap
// lolos typecheck sebelum Prisma client di-generate ulang sesudah migrasi.
type CatalogCustomFields = {
  description?: string | null;
  logoUrl?: string | null;
  bannerUrl?: string | null;
  accentColor?: string | null;
};

function serializeSettings(settings: CatalogSettings & CatalogCustomFields) {
  return {
    slug: settings.slug,
    shopName: settings.shopName,
    whatsappNumber: settings.whatsappNumber,
    description: settings.description ?? null,
    logoUrl: settings.logoUrl ?? null,
    bannerUrl: settings.bannerUrl ?? null,
    accentColor: resolveCatalogAccent(settings.accentColor).value,
    flatShippingFee: settings.flatShippingFee,
    isActive: settings.isActive,
  };
}

function serializeProduct(product: CatalogProduct, heldQuantity = 0) {
  return {
    id: product.id,
    name: product.name,
    description: product.description,
    price: product.price,
    stock: product.stock,
    heldQuantity,
    imageUrl: product.imageUrl,
    isHidden: product.isHidden,
    createdAt: product.createdAt,
    updatedAt: product.updatedAt,
  };
}

function serializeOrder(order: CatalogOrder) {
  return {
    id: order.id,
    code: order.code,
    productId: order.productId,
    productName: order.productName,
    unitPrice: order.unitPrice,
    quantity: order.quantity,
    shippingFee: order.shippingFee,
    total: order.total,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    address: order.address,
    note: order.note,
    status: order.status,
    expiresAt: order.expiresAt,
    confirmedAt: order.confirmedAt,
    cancelledAt: order.cancelledAt,
    createdAt: order.createdAt,
  };
}

/** Pengaturan dibuat saat menu Katalog pertama dibuka, slug dari nama usaha. */
export async function getOrCreateCatalogSettings(actor: CatalogActor) {
  const tenantId = await tenantIdFor(actor);
  const existing = await prisma.catalogSettings.findUnique({ where: { tenantId } });
  if (existing) return serializeSettings(existing);

  const user = await prisma.user.findUnique({
    where: { id: tenantId },
    select: { name: true, whatsappNumber: true },
  });
  const shopName = user?.name?.trim() || "Usaha saya";
  const base = slugifyShopName(shopName);

  for (let attempt = 0; attempt < 20; attempt += 1) {
    const slug = attempt === 0 ? base : `${base}-${attempt + 1}`;
    try {
      const created = await prisma.catalogSettings.create({
        data: {
          tenantId,
          slug,
          shopName,
          whatsappNumber: normalizeWhatsappNumber(user?.whatsappNumber),
        },
      });
      return serializeSettings(created);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        // Tabrakan slug dengan tenant lain, atau pengaturan baru saja dibuat
        // permintaan bersamaan. Cek dulu apakah itu milik tenant ini.
        const raced = await prisma.catalogSettings.findUnique({ where: { tenantId } });
        if (raced) return serializeSettings(raced);
        continue;
      }
      throw error;
    }
  }
  throw catalogError("CATALOG_SLUG_UNAVAILABLE", "Alamat katalog belum bisa dibuat, coba lagi", 409);
}

export async function updateCatalogSettings(actor: CatalogActor, rawInput: unknown) {
  const input = catalogSettingsInputSchema.parse(rawInput);
  const tenantId = await tenantIdFor(actor);
  await requireEntitlement(actor.id, "CATALOG_PRODUCTS");
  await getOrCreateCatalogSettings(actor);
  try {
    // Field custom yang tidak dikirim klien lama tidak disentuh. Yang
    // dikirim kosong atau null memang dikosongkan pemilik toko.
    const custom: Record<string, string | null> = {};
    if (input.description !== undefined) custom.description = input.description?.trim() || null;
    if (input.logoUrl !== undefined) custom.logoUrl = input.logoUrl?.trim() || null;
    if (input.bannerUrl !== undefined) custom.bannerUrl = input.bannerUrl?.trim() || null;
    if (input.accentColor !== undefined) custom.accentColor = resolveCatalogAccent(input.accentColor).value;
    const updated = await prisma.catalogSettings.update({
      where: { tenantId },
      data: {
        shopName: input.shopName,
        slug: input.slug,
        whatsappNumber: normalizeWhatsappNumber(input.whatsappNumber),
        flatShippingFee: input.flatShippingFee,
        isActive: input.isActive,
        ...custom,
      } as Prisma.CatalogSettingsUpdateInput,
    });
    return serializeSettings(updated);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw catalogError("CATALOG_SLUG_TAKEN", "Alamat katalog itu sudah dipakai usaha lain, pilih yang lain", 409);
    }
    throw error;
  }
}

export async function listCatalogProducts(actor: CatalogActor) {
  const tenantId = await tenantIdFor(actor);
  const [products, held, entitlement] = await Promise.all([
    prisma.catalogProduct.findMany({ where: { tenantId }, orderBy: { createdAt: "asc" } }),
    prisma.catalogOrder.groupBy({
      by: ["productId"],
      where: { tenantId, status: "PENDING_PAYMENT", productId: { not: null } },
      _sum: { quantity: true },
    }),
    requireEntitlement(actor.id, "CATALOG_PRODUCTS").catch(() => null),
  ]);
  const heldByProduct = new Map(held.map((row) => [row.productId, row._sum.quantity ?? 0]));
  return {
    products: products.map((product) => serializeProduct(product, heldByProduct.get(product.id) ?? 0)),
    limit: entitlement?.limit === null || entitlement === null ? null : Number(entitlement.limit),
  };
}

export async function createCatalogProduct(actor: CatalogActor, rawInput: unknown) {
  const input = catalogProductInputSchema.parse(rawInput);
  const tenantId = await tenantIdFor(actor);
  const created = await prisma.$transaction(async (tx) => {
    const entitlement = await requireEntitlement(actor.id, "CATALOG_PRODUCTS", tx);
    const count = await tx.catalogProduct.count({ where: { tenantId } });
    if (entitlement.limit !== null && BigInt(count) >= entitlement.limit) {
      throw catalogError(
        "CATALOG_PRODUCT_LIMIT_REACHED",
        `Batas produk paket ini ${entitlement.limit.toString()} produk. Hapus produk lama atau naik paket untuk menambah.`,
        409,
      );
    }
    return tx.catalogProduct.create({
      data: {
        tenantId,
        name: input.name,
        description: input.description || null,
        price: input.price,
        stock: input.stock,
        imageUrl: input.imageUrl || null,
        isHidden: input.isHidden ?? false,
      },
    });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  return serializeProduct(created);
}

export async function updateCatalogProduct(actor: CatalogActor, productId: string, rawInput: unknown) {
  const input = catalogProductInputSchema.parse(rawInput);
  const tenantId = await tenantIdFor(actor);
  await requireEntitlement(actor.id, "CATALOG_PRODUCTS");
  const changed = await prisma.catalogProduct.updateMany({
    where: { id: productId, tenantId },
    data: {
      name: input.name,
      description: input.description || null,
      price: input.price,
      stock: input.stock,
      imageUrl: input.imageUrl || null,
      isHidden: input.isHidden ?? false,
    },
  });
  if (changed.count !== 1) throw catalogError("CATALOG_PRODUCT_NOT_FOUND", "Produk tidak ditemukan", 404);
  const product = await prisma.catalogProduct.findFirst({ where: { id: productId, tenantId } });
  if (!product) throw catalogError("CATALOG_PRODUCT_NOT_FOUND", "Produk tidak ditemukan", 404);
  return serializeProduct(product);
}

export async function deleteCatalogProduct(actor: CatalogActor, productId: string) {
  const tenantId = await tenantIdFor(actor);
  const deleted = await prisma.catalogProduct.deleteMany({ where: { id: productId, tenantId } });
  if (deleted.count !== 1) throw catalogError("CATALOG_PRODUCT_NOT_FOUND", "Produk tidak ditemukan", 404);
  return { id: productId, deleted: true };
}

export async function listCatalogOrders(actor: CatalogActor, take = 100) {
  const tenantId = await tenantIdFor(actor);
  await expireCatalogOrders();
  const orders = await prisma.catalogOrder.findMany({
    where: { tenantId },
    orderBy: { createdAt: "desc" },
    take: Math.min(200, Math.max(1, take)),
  });
  return orders.map(serializeOrder);
}

/**
 * Konfirmasi pembayaran: stok sudah dikurangkan saat order dibuat, jadi
 * konfirmasi tidak menyentuh stok lagi. Order yang sudah lewat batas waktu
 * tidak bisa dikonfirmasi; stoknya dikembalikan lewat jalur kedaluwarsa.
 */
export async function confirmCatalogOrder(actor: CatalogActor, orderId: string) {
  const tenantId = await tenantIdFor(actor);
  const now = new Date();
  const changed = await prisma.catalogOrder.updateMany({
    where: { id: orderId, tenantId, status: "PENDING_PAYMENT", expiresAt: { gt: now } },
    data: { status: "CONFIRMED", confirmedAt: now },
  });
  if (changed.count !== 1) {
    await expireCatalogOrders(now);
    throw catalogError("CATALOG_ORDER_NOT_PENDING", "Order ini sudah tidak menunggu pembayaran", 409);
  }
  const order = await prisma.catalogOrder.findFirst({ where: { id: orderId, tenantId } });
  if (!order) throw catalogError("CATALOG_ORDER_NOT_FOUND", "Order tidak ditemukan", 404);
  return serializeOrder(order);
}

export async function cancelCatalogOrder(actor: CatalogActor, orderId: string) {
  const tenantId = await tenantIdFor(actor);
  const cancelled = await prisma.$transaction(async (tx) => {
    const order = await tx.catalogOrder.findFirst({
      where: { id: orderId, tenantId },
      select: { id: true, productId: true, quantity: true, status: true },
    });
    if (!order) throw catalogError("CATALOG_ORDER_NOT_FOUND", "Order tidak ditemukan", 404);
    const changed = await tx.catalogOrder.updateMany({
      where: { id: order.id, tenantId, status: "PENDING_PAYMENT" },
      data: { status: "CANCELLED", cancelledAt: new Date() },
    });
    if (changed.count !== 1) {
      throw catalogError("CATALOG_ORDER_NOT_PENDING", "Order ini sudah tidak menunggu pembayaran", 409);
    }
    if (order.productId) {
      await tx.catalogProduct.updateMany({
        where: { id: order.productId, tenantId },
        data: { stock: { increment: order.quantity } },
      });
    }
    return tx.catalogOrder.findUnique({ where: { id: order.id } });
  });
  if (!cancelled) throw catalogError("CATALOG_ORDER_NOT_FOUND", "Order tidak ditemukan", 404);
  return serializeOrder(cancelled);
}

/**
 * Batalkan order yang lewat batas tahan stok dan kembalikan stoknya.
 * Compare-and-set per order membuat jalur ini aman dijalankan berkali-kali
 * dan bersamaan: stok hanya kembali satu kali.
 */
export async function expireCatalogOrders(now = new Date(), batchSize = 100): Promise<number> {
  const expired = await prisma.catalogOrder.findMany({
    where: { status: "PENDING_PAYMENT", expiresAt: { lte: now } },
    select: { id: true, tenantId: true, productId: true, quantity: true },
    orderBy: { expiresAt: "asc" },
    take: batchSize,
  });
  let count = 0;
  for (const order of expired) {
    const done = await prisma.$transaction(async (tx) => {
      const changed = await tx.catalogOrder.updateMany({
        where: { id: order.id, status: "PENDING_PAYMENT", expiresAt: { lte: now } },
        data: { status: "EXPIRED", cancelledAt: now },
      });
      if (changed.count !== 1) return false;
      if (order.productId) {
        await tx.catalogProduct.updateMany({
          where: { id: order.productId, tenantId: order.tenantId },
          data: { stock: { increment: order.quantity } },
        });
      }
      return true;
    });
    if (done) count += 1;
  }
  return count;
}

export async function getPublicCatalog(slug: string) {
  const parsed = catalogSlugSchema.safeParse(slug);
  if (!parsed.success) return null;
  await expireCatalogOrders();
  const settings = await prisma.catalogSettings.findUnique({ where: { slug: parsed.data } });
  if (!settings || !settings.isActive) return null;
  // Langganan mati berarti katalog berhenti jualan, sama seperti fitur lain.
  const entitlement = await requireEntitlement(settings.tenantId, "CATALOG_PRODUCTS").catch(() => null);
  if (!entitlement) return null;
  const products = await prisma.catalogProduct.findMany({
    where: { tenantId: settings.tenantId, isHidden: false },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, description: true, price: true, stock: true, imageUrl: true },
  });
  const custom = settings as CatalogSettings & CatalogCustomFields;
  return {
    slug: settings.slug,
    shopName: settings.shopName,
    description: custom.description ?? null,
    logoUrl: custom.logoUrl ?? null,
    bannerUrl: custom.bannerUrl ?? null,
    accentColor: resolveCatalogAccent(custom.accentColor).value,
    flatShippingFee: settings.flatShippingFee,
    canOrder: Boolean(normalizeWhatsappNumber(settings.whatsappNumber)),
    products,
  };
}

function orderCode(): string {
  return `PP-${randomBytes(4).toString("hex").toUpperCase()}`;
}

export function buildCatalogOrderWhatsappText(input: {
  shopName: string;
  code: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  shippingFee: number;
  total: number;
  customerName: string;
  address?: string | null;
  note?: string | null;
}): string {
  const lines = [
    `Halo ${input.shopName}, saya mau pesan dari katalog.`,
    "",
    `Kode order: ${input.code}`,
    `Produk: ${input.productName}`,
    `Jumlah: ${input.quantity}`,
    `Harga: ${formatRupiah(input.unitPrice)} x ${input.quantity}`,
    input.shippingFee > 0
      ? `Ongkir: ${formatRupiah(input.shippingFee)}`
      : "Ongkir: tolong dihitung admin",
    `Total${input.shippingFee > 0 ? "" : " sebelum ongkir"}: ${formatRupiah(input.total)}`,
    "",
    `Nama: ${input.customerName}`,
  ];
  if (input.address) lines.push(`Alamat: ${input.address}`);
  if (input.note) lines.push(`Catatan: ${input.note}`);
  lines.push("", "Stok saya ditahan 3 jam. Tolong kirim total akhir dan nomor rekeningnya ya.");
  return lines.join("\n");
}

function catalogReplayToken(secret: string, order: CatalogOrder) {
  return createHmac("sha256", secret)
    .update(JSON.stringify({
      context: "catalog-order-replay-v1",
      tenantId: order.tenantId,
      orderId: order.id,
      idempotencyKey: order.idempotencyKey,
    }))
    .digest("hex");
}

function hasValidCatalogReplayToken(secret: string, order: CatalogOrder, token: string | undefined) {
  if (!token) return false;
  const expected = Buffer.from(catalogReplayToken(secret, order), "utf8");
  const actual = Buffer.from(token, "utf8");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function isSameCatalogOrderRequest(order: CatalogOrder, input: CatalogOrderInput) {
  return order.productId === input.productId &&
    order.quantity === input.quantity &&
    order.customerName === input.customerName &&
    order.customerPhone === normalizeWhatsappNumber(input.customerPhone) &&
    (order.address || null) === (input.address || null) &&
    (order.note || null) === (input.note || null);
}

function publicCatalogOrderResponse(
  order: CatalogOrder,
  settings: CatalogSettings,
  whatsappNumber: string,
  secret: string,
  duplicate: boolean,
) {
  return {
    order: serializeOrder(order),
    whatsappUrl: `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(buildCatalogOrderWhatsappText({
      shopName: settings.shopName,
      code: order.code,
      productName: order.productName,
      quantity: order.quantity,
      unitPrice: order.unitPrice,
      shippingFee: order.shippingFee,
      total: order.total,
      customerName: order.customerName,
      address: order.address,
      note: order.note,
    }))}`,
    replayToken: catalogReplayToken(secret, order),
    duplicate,
  };
}

function replayCatalogOrder(
  order: CatalogOrder,
  input: CatalogOrderInput,
  settings: CatalogSettings,
  whatsappNumber: string,
  secret: string,
) {
  // A concurrent double click has no token yet, but exactly the same request
  // is safe to replay. A different requester gets status only, never PII/URL.
  if (!hasValidCatalogReplayToken(secret, order, input.replayToken) && !isSameCatalogOrderRequest(order, input)) {
    return { duplicate: true as const, orderStatus: order.status };
  }
  return publicCatalogOrderResponse(order, settings, whatsappNumber, secret, true);
}

/**
 * Order publik: stok dikurangkan atomik hanya kalau masih cukup, jadi dua
 * pelanggan yang berebut barang terakhir tidak bisa dua-duanya berhasil.
 * Klik ganda dengan idempotencyKey yang sama mengembalikan order yang sama.
 */
export async function createPublicCatalogOrder(slug: string, rawInput: unknown) {
  const parsedSlug = catalogSlugSchema.safeParse(slug);
  if (!parsedSlug.success) throw catalogError("CATALOG_NOT_FOUND", "Katalog tidak ditemukan", 404);
  const input = catalogOrderInputSchema.parse(rawInput);
  const replaySecret = process.env.AUTH_SECRET;
  if (!replaySecret) throw new Error("AUTH_SECRET is required for catalog order replay protection");
  await expireCatalogOrders();

  const settings = await prisma.catalogSettings.findUnique({ where: { slug: parsedSlug.data } });
  if (!settings || !settings.isActive) throw catalogError("CATALOG_NOT_FOUND", "Katalog tidak ditemukan", 404);
  const entitlement = await requireEntitlement(settings.tenantId, "CATALOG_PRODUCTS").catch(() => null);
  if (!entitlement) throw catalogError("CATALOG_NOT_FOUND", "Katalog tidak ditemukan", 404);
  const whatsappNumber = normalizeWhatsappNumber(settings.whatsappNumber);
  if (!whatsappNumber) {
    throw catalogError("CATALOG_WHATSAPP_NOT_SET", "Pemilik usaha belum memasang nomor WhatsApp untuk order", 409);
  }

  const existing = await prisma.catalogOrder.findUnique({
    where: { tenantId_idempotencyKey: { tenantId: settings.tenantId, idempotencyKey: input.idempotencyKey } },
  });
  if (existing) {
    return replayCatalogOrder(existing, input, settings, whatsappNumber, replaySecret);
  }

  // Kode order acak bisa saja tabrakan. Transaksi yang gagal rollback penuh
  // (stok kembali), jadi aman dicoba lagi dengan kode baru.
  let order: CatalogOrder | null = null;
  for (let attempt = 0; attempt < 3 && !order; attempt += 1) {
    try {
      order = await prisma.$transaction(async (tx) => {
      const product = await tx.catalogProduct.findFirst({
        where: { id: input.productId, tenantId: settings.tenantId, isHidden: false },
        select: { id: true, name: true, price: true },
      });
      if (!product) throw catalogError("CATALOG_PRODUCT_NOT_FOUND", "Produk tidak ditemukan", 404);

      const reserved = await tx.catalogProduct.updateMany({
        where: { id: product.id, tenantId: settings.tenantId, isHidden: false, stock: { gte: input.quantity } },
        data: { stock: { decrement: input.quantity } },
      });
      if (reserved.count !== 1) {
        throw catalogError("CATALOG_STOCK_NOT_ENOUGH", "Stok produk ini tidak cukup untuk jumlah itu", 409);
      }

      const shippingFee = settings.flatShippingFee;
      return tx.catalogOrder.create({
        data: {
          tenantId: settings.tenantId,
          productId: product.id,
          code: orderCode(),
          productName: product.name,
          unitPrice: product.price,
          quantity: input.quantity,
          shippingFee,
          total: product.price * input.quantity + shippingFee,
          customerName: input.customerName,
          customerPhone: normalizeWhatsappNumber(input.customerPhone),
          address: input.address || null,
          note: input.note || null,
          idempotencyKey: input.idempotencyKey,
            expiresAt: new Date(Date.now() + CATALOG_HOLD_MS),
          },
        });
        });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        const target = String((error.meta as { target?: unknown } | undefined)?.target ?? "");
        if (target.includes("idempotencyKey")) {
          const raced = await prisma.catalogOrder.findUnique({
            where: { tenantId_idempotencyKey: { tenantId: settings.tenantId, idempotencyKey: input.idempotencyKey } },
          });
          if (raced) return replayCatalogOrder(raced, input, settings, whatsappNumber, replaySecret);
        }
        if (target.includes("code") && attempt < 2) continue;
      }
      throw error;
    }
  }
  if (!order) throw catalogError("CATALOG_ORDER_FAILED", "Order gagal dibuat, coba lagi", 500);

  return publicCatalogOrderResponse(order, settings, whatsappNumber, replaySecret, false);
}
