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

export { CATALOG_UNIT_PRESETS } from "./catalog-units";

export const CATALOG_MAX_VARIANTS_PER_PRODUCT = 50;
export const CATALOG_MAX_ORDER_QUANTITY = 100_000;
// Total order disimpan kolom Int. Batas ini menjaga total tidak overflow
// saat harga satuan besar dikali jumlah besar.
const CATALOG_MAX_ORDER_TOTAL = 2_000_000_000;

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

export const catalogVariantInputSchema = z.object({
  id: z.string().trim().min(1).max(191).optional(),
  name: z.string().trim().min(1, "Nama varian wajib diisi").max(80, "Nama varian maksimal 80 huruf"),
  price: z.number().int().min(0).max(1_000_000_000),
  stock: z.number().int().min(0).max(1_000_000),
  isHidden: z.boolean().optional(),
});
export type CatalogVariantInput = z.infer<typeof catalogVariantInputSchema>;

export const catalogProductInputSchema = z.object({
  name: z.string().trim().min(1, "Nama produk wajib diisi").max(160),
  description: z.string().trim().max(500).optional().nullable(),
  price: z.number().int().min(0).max(1_000_000_000),
  stock: z.number().int().min(0).max(1_000_000),
  unitLabel: z.string().trim().min(1, "Satuan jual wajib diisi").max(24, "Satuan jual maksimal 24 huruf").optional(),
  minQuantity: z.number().int().min(1).max(1000).optional(),
  quantityStep: z.number().int().min(1).max(1000).optional(),
  // Tidak dikirim berarti varian lama dipertahankan. Array kosong berarti
  // pemilik toko memang menghapus semua varian.
  variants: z.array(catalogVariantInputSchema)
    .max(CATALOG_MAX_VARIANTS_PER_PRODUCT, `Varian maksimal ${CATALOG_MAX_VARIANTS_PER_PRODUCT} per produk`)
    .refine(
      (variants) => new Set(variants.map((v) => v.name.toLowerCase())).size === variants.length,
      "Nama varian tidak boleh sama",
    )
    .optional(),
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
  variantId: z.string().trim().min(1).max(191).optional().nullable(),
  quantity: z.number().int().min(1).max(CATALOG_MAX_ORDER_QUANTITY),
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

// Kolom varian/satuan. Ditulis sebagai tipe sendiri supaya kode tetap
// lolos typecheck sebelum Prisma client di-generate ulang sesudah migrasi.
type CatalogProductUnitFields = {
  unitLabel?: string | null;
  minQuantity?: number | null;
  quantityStep?: number | null;
};
type CatalogOrderVariantFields = {
  variantId?: string | null;
  variantName?: string | null;
  unitLabel?: string | null;
};
export type CatalogVariantRow = {
  id: string;
  productId: string;
  tenantId: string;
  name: string;
  price: number;
  stock: number;
  isHidden: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
};
type CatalogVariantDelegate = {
  findMany: (args: unknown) => Promise<CatalogVariantRow[]>;
  create: (args: unknown) => Promise<CatalogVariantRow>;
  updateMany: (args: unknown) => Promise<{ count: number }>;
  deleteMany: (args: unknown) => Promise<{ count: number }>;
};
function variantDelegate(client: unknown): CatalogVariantDelegate {
  return (client as { catalogProductVariant: CatalogVariantDelegate }).catalogProductVariant;
}

function serializeVariant(variant: CatalogVariantRow) {
  return {
    id: variant.id,
    name: variant.name,
    price: variant.price,
    stock: variant.stock,
    isHidden: variant.isHidden,
    sortOrder: variant.sortOrder,
  };
}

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

function serializeProduct(
  product: CatalogProduct & CatalogProductUnitFields,
  heldQuantity = 0,
  variants: CatalogVariantRow[] = [],
) {
  return {
    id: product.id,
    name: product.name,
    description: product.description,
    price: product.price,
    stock: product.stock,
    unitLabel: product.unitLabel?.trim() || "pcs",
    minQuantity: product.minQuantity ?? 1,
    quantityStep: product.quantityStep ?? 1,
    variants: variants.map(serializeVariant),
    heldQuantity,
    imageUrl: product.imageUrl,
    isHidden: product.isHidden,
    createdAt: product.createdAt,
    updatedAt: product.updatedAt,
  };
}

function serializeOrder(order: CatalogOrder & CatalogOrderVariantFields) {
  return {
    id: order.id,
    code: order.code,
    productId: order.productId,
    productName: order.productName,
    variantId: order.variantId ?? null,
    variantName: order.variantName ?? null,
    unitLabel: order.unitLabel?.trim() || "pcs",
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
  const [products, variants, held, entitlement] = await Promise.all([
    prisma.catalogProduct.findMany({ where: { tenantId }, orderBy: { createdAt: "asc" } }),
    variantDelegate(prisma).findMany({ where: { tenantId }, orderBy: [{ productId: "asc" }, { sortOrder: "asc" }] }),
    prisma.catalogOrder.groupBy({
      by: ["productId"],
      where: { tenantId, status: "PENDING_PAYMENT", productId: { not: null } },
      _sum: { quantity: true },
    }),
    requireEntitlement(actor.id, "CATALOG_PRODUCTS").catch(() => null),
  ]);
  const heldByProduct = new Map(held.map((row) => [row.productId, row._sum.quantity ?? 0]));
  const variantsByProduct = new Map<string, CatalogVariantRow[]>();
  for (const variant of variants) {
    const rows = variantsByProduct.get(variant.productId) ?? [];
    rows.push(variant);
    variantsByProduct.set(variant.productId, rows);
  }
  return {
    products: products.map((product) =>
      serializeProduct(product, heldByProduct.get(product.id) ?? 0, variantsByProduct.get(product.id) ?? [])),
    limit: entitlement?.limit === null || entitlement === null ? null : Number(entitlement.limit),
  };
}

function productUnitData(input: CatalogProductInput) {
  return {
    unitLabel: input.unitLabel?.trim() || "pcs",
    minQuantity: input.minQuantity ?? 1,
    quantityStep: input.quantityStep ?? 1,
  };
}

async function createVariants(
  tx: unknown,
  tenantId: string,
  productId: string,
  variants: CatalogVariantInput[],
): Promise<CatalogVariantRow[]> {
  const created: CatalogVariantRow[] = [];
  for (const [index, variant] of variants.entries()) {
    created.push(await variantDelegate(tx).create({
      data: {
        productId,
        tenantId,
        name: variant.name,
        price: variant.price,
        stock: variant.stock,
        isHidden: variant.isHidden ?? false,
        sortOrder: index,
      },
    }));
  }
  return created;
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
    const product = await tx.catalogProduct.create({
      data: {
        tenantId,
        name: input.name,
        description: input.description || null,
        price: input.price,
        stock: input.stock,
        ...productUnitData(input),
        imageUrl: input.imageUrl || null,
        isHidden: input.isHidden ?? false,
      } as unknown as Prisma.CatalogProductUncheckedCreateInput,
    });
    const variants = await createVariants(tx, tenantId, product.id, input.variants ?? []);
    return { product, variants };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  return serializeProduct(created.product, 0, created.variants);
}

export async function updateCatalogProduct(actor: CatalogActor, productId: string, rawInput: unknown) {
  const input = catalogProductInputSchema.parse(rawInput);
  const tenantId = await tenantIdFor(actor);
  await requireEntitlement(actor.id, "CATALOG_PRODUCTS");
  // Produk dan variannya disimpan dalam satu transaksi: tidak ada keadaan
  // setengah tersimpan bila salah satu gagal.
  const result = await prisma.$transaction(async (tx) => {
    const changed = await tx.catalogProduct.updateMany({
      where: { id: productId, tenantId },
      data: {
        name: input.name,
        description: input.description || null,
        price: input.price,
        stock: input.stock,
        ...productUnitData(input),
        imageUrl: input.imageUrl || null,
        isHidden: input.isHidden ?? false,
      } as Prisma.CatalogProductUpdateManyMutationInput,
    });
    if (changed.count !== 1) throw catalogError("CATALOG_PRODUCT_NOT_FOUND", "Produk tidak ditemukan", 404);
    const product = await tx.catalogProduct.findFirst({ where: { id: productId, tenantId } });
    if (!product) throw catalogError("CATALOG_PRODUCT_NOT_FOUND", "Produk tidak ditemukan", 404);

    const delegate = variantDelegate(tx);
    if (input.variants === undefined) {
      const variants = await delegate.findMany({
        where: { productId, tenantId },
        orderBy: { sortOrder: "asc" },
      });
      return { product, variants };
    }

    const existing = await delegate.findMany({ where: { productId, tenantId } });
    const existingIds = new Set(existing.map((variant) => variant.id));
    for (const variant of input.variants) {
      if (variant.id && !existingIds.has(variant.id)) {
        throw catalogError("CATALOG_VARIANT_NOT_FOUND", "Varian tidak ditemukan", 404);
      }
    }
    const keptIds = new Set(input.variants.map((variant) => variant.id).filter(Boolean));
    const removedIds = existing.filter((variant) => !keptIds.has(variant.id)).map((variant) => variant.id);
    if (removedIds.length > 0) {
      // Order lama yang memakai varian ini tetap utuh: nama varian tersimpan
      // sebagai snapshot dan variantId di order menjadi null oleh database.
      await delegate.deleteMany({ where: { id: { in: removedIds }, productId, tenantId } });
    }
    const variants: CatalogVariantRow[] = [];
    for (const [index, variant] of input.variants.entries()) {
      if (variant.id) {
        await delegate.updateMany({
          where: { id: variant.id, productId, tenantId },
          data: {
            name: variant.name,
            price: variant.price,
            stock: variant.stock,
            isHidden: variant.isHidden ?? false,
            sortOrder: index,
          },
        });
        const before = existing.find((row) => row.id === variant.id);
        variants.push({
          ...(before as CatalogVariantRow),
          name: variant.name,
          price: variant.price,
          stock: variant.stock,
          isHidden: variant.isHidden ?? false,
          sortOrder: index,
        });
      } else {
        variants.push(await delegate.create({
          data: {
            productId,
            tenantId,
            name: variant.name,
            price: variant.price,
            stock: variant.stock,
            isHidden: variant.isHidden ?? false,
            sortOrder: index,
          },
        }));
      }
    }
    return { product, variants };
  });
  return serializeProduct(result.product, 0, result.variants);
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

// Stok kembali ke tempat asalnya: varian bila order bervarian, produk bila
// tidak. Varian yang sudah dihapus (variantId null tetapi nama snapshot ada)
// tidak mengembalikan stok ke produk induk, karena stok itu bukan miliknya.
async function returnOrderStock(
  tx: unknown,
  order: { tenantId: string; productId: string | null; quantity: number } & CatalogOrderVariantFields,
) {
  if (order.variantId) {
    await variantDelegate(tx).updateMany({
      where: { id: order.variantId, tenantId: order.tenantId },
      data: { stock: { increment: order.quantity } },
    });
    return;
  }
  if (order.variantName) return;
  if (order.productId) {
    await (tx as typeof prisma).catalogProduct.updateMany({
      where: { id: order.productId, tenantId: order.tenantId },
      data: { stock: { increment: order.quantity } },
    });
  }
}

export async function cancelCatalogOrder(actor: CatalogActor, orderId: string) {
  const tenantId = await tenantIdFor(actor);
  const cancelled = await prisma.$transaction(async (tx) => {
    const order = await tx.catalogOrder.findFirst({
      where: { id: orderId, tenantId },
      select: { id: true, productId: true, variantId: true, variantName: true, quantity: true, status: true },
    } as Prisma.CatalogOrderFindFirstArgs) as
      ({ id: string; productId: string | null; quantity: number; status: string } & CatalogOrderVariantFields) | null;
    if (!order) throw catalogError("CATALOG_ORDER_NOT_FOUND", "Order tidak ditemukan", 404);
    const changed = await tx.catalogOrder.updateMany({
      where: { id: order.id, tenantId, status: "PENDING_PAYMENT" },
      data: { status: "CANCELLED", cancelledAt: new Date() },
    });
    if (changed.count !== 1) {
      throw catalogError("CATALOG_ORDER_NOT_PENDING", "Order ini sudah tidak menunggu pembayaran", 409);
    }
    await returnOrderStock(tx, { ...order, tenantId });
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
    select: { id: true, tenantId: true, productId: true, variantId: true, variantName: true, quantity: true },
    orderBy: { expiresAt: "asc" },
    take: batchSize,
  } as Prisma.CatalogOrderFindManyArgs) as Array<
    { id: string; tenantId: string; productId: string | null; quantity: number } & CatalogOrderVariantFields
  >;
  let count = 0;
  for (const order of expired) {
    const done = await prisma.$transaction(async (tx) => {
      const changed = await tx.catalogOrder.updateMany({
        where: { id: order.id, status: "PENDING_PAYMENT", expiresAt: { lte: now } },
        data: { status: "EXPIRED", cancelledAt: now },
      });
      if (changed.count !== 1) return false;
      await returnOrderStock(tx, order);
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
  const [products, variants] = await Promise.all([
    prisma.catalogProduct.findMany({
      where: { tenantId: settings.tenantId, isHidden: false },
      orderBy: { createdAt: "asc" },
    }) as Promise<Array<CatalogProduct & CatalogProductUnitFields>>,
    variantDelegate(prisma).findMany({
      where: { tenantId: settings.tenantId, isHidden: false },
      orderBy: [{ productId: "asc" }, { sortOrder: "asc" }],
    }),
  ]);
  const variantsByProduct = new Map<string, CatalogVariantRow[]>();
  for (const variant of variants) {
    const rows = variantsByProduct.get(variant.productId) ?? [];
    rows.push(variant);
    variantsByProduct.set(variant.productId, rows);
  }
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
    products: products.map((product) => {
      const productVariants = variantsByProduct.get(product.id) ?? [];
      return {
        id: product.id,
        name: product.name,
        description: product.description,
        price: product.price,
        stock: product.stock,
        unitLabel: product.unitLabel?.trim() || "pcs",
        minQuantity: product.minQuantity ?? 1,
        quantityStep: product.quantityStep ?? 1,
        imageUrl: product.imageUrl,
        variants: productVariants.map(serializeVariant),
      };
    }),
  };
}

function orderCode(): string {
  return `PP-${randomBytes(4).toString("hex").toUpperCase()}`;
}

export function buildCatalogOrderWhatsappText(input: {
  shopName: string;
  code: string;
  productName: string;
  variantName?: string | null;
  unitLabel?: string | null;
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
    ...(input.variantName ? [`Varian: ${input.variantName}`] : []),
    `Jumlah: ${input.quantity} x ${input.unitLabel?.trim() || "pcs"}`,
    `Harga: ${formatRupiah(input.unitPrice)} / ${input.unitLabel?.trim() || "pcs"} x ${input.quantity}`,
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

function isSameCatalogOrderRequest(order: CatalogOrder & CatalogOrderVariantFields, input: CatalogOrderInput) {
  return order.productId === input.productId &&
    (order.variantId ?? null) === (input.variantId ?? null) &&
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
      variantName: (order as CatalogOrder & CatalogOrderVariantFields).variantName ?? null,
      unitLabel: (order as CatalogOrder & CatalogOrderVariantFields).unitLabel ?? null,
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
        }) as (CatalogProduct & CatalogProductUnitFields) | null;
        if (!product) throw catalogError("CATALOG_PRODUCT_NOT_FOUND", "Produk tidak ditemukan", 404);

        const unitLabel = product.unitLabel?.trim() || "pcs";
        const minQuantity = product.minQuantity ?? 1;
        const quantityStep = product.quantityStep ?? 1;
        if (input.quantity < minQuantity || (input.quantity - minQuantity) % quantityStep !== 0) {
          throw catalogError(
            "CATALOG_QUANTITY_INVALID",
            quantityStep > 1
              ? `Jumlah ${product.name} mulai dari ${minQuantity} ${unitLabel}, lalu naik kelipatan ${quantityStep}`
              : `Jumlah ${product.name} paling sedikit ${minQuantity} ${unitLabel}`,
            400,
          );
        }

        const activeVariants = await variantDelegate(tx).findMany({
          where: { productId: product.id, tenantId: settings.tenantId, isHidden: false },
          orderBy: { sortOrder: "asc" },
        });
        let variant: CatalogVariantRow | null = null;
        if (activeVariants.length > 0) {
          if (!input.variantId) {
            throw catalogError("CATALOG_VARIANT_REQUIRED", "Pilih variannya dulu ya", 400);
          }
          variant = activeVariants.find((row) => row.id === input.variantId) ?? null;
          if (!variant) throw catalogError("CATALOG_VARIANT_NOT_FOUND", "Varian tidak ditemukan", 404);
        } else if (input.variantId) {
          throw catalogError("CATALOG_VARIANT_NOT_FOUND", "Varian tidak ditemukan", 404);
        }

        const unitPrice = variant ? variant.price : product.price;
        const shippingFee = settings.flatShippingFee;
        const total = unitPrice * input.quantity + shippingFee;
        if (!Number.isSafeInteger(total) || total > CATALOG_MAX_ORDER_TOTAL) {
          throw catalogError("CATALOG_TOTAL_TOO_LARGE", "Total order terlalu besar, kurangi jumlahnya atau hubungi admin", 400);
        }

        // Stok dikurangkan atomik dari tempat yang benar: varian bila
        // bervarian, produk induk bila tidak.
        const reserved = variant
          ? await variantDelegate(tx).updateMany({
              where: {
                id: variant.id,
                productId: product.id,
                tenantId: settings.tenantId,
                isHidden: false,
                stock: { gte: input.quantity },
              },
              data: { stock: { decrement: input.quantity } },
            })
          : await tx.catalogProduct.updateMany({
              where: { id: product.id, tenantId: settings.tenantId, isHidden: false, stock: { gte: input.quantity } },
              data: { stock: { decrement: input.quantity } },
            });
        if (reserved.count !== 1) {
          throw catalogError("CATALOG_STOCK_NOT_ENOUGH", "Stok produk ini tidak cukup untuk jumlah itu", 409);
        }

        return tx.catalogOrder.create({
          data: {
            tenantId: settings.tenantId,
            productId: product.id,
            variantId: variant?.id ?? null,
            variantName: variant?.name ?? null,
            unitLabel,
            code: orderCode(),
            productName: product.name,
            unitPrice,
            quantity: input.quantity,
            shippingFee,
            total,
            customerName: input.customerName,
            customerPhone: normalizeWhatsappNumber(input.customerPhone),
            address: input.address || null,
            note: input.note || null,
            idempotencyKey: input.idempotencyKey,
            expiresAt: new Date(Date.now() + CATALOG_HOLD_MS),
          } as unknown as Prisma.CatalogOrderUncheckedCreateInput,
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
