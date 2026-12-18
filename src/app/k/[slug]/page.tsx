import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicCatalog } from "@/lib/catalog";
import { CatalogOrderForm } from "./order-form";

type Props = { params: Promise<{ slug: string }> };

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const catalog = await getPublicCatalog((await params).slug);
  if (!catalog) return { title: "Katalog tidak ditemukan" };
  return {
    title: `Katalog ${catalog.shopName}`,
    description: `Lihat produk dan pesan lewat WhatsApp di ${catalog.shopName}.`,
    robots: { index: false, follow: false },
  };
}

export default async function PublicCatalogPage({ params }: Props) {
  const catalog = await getPublicCatalog((await params).slug);
  if (!catalog) notFound();

  return (
    <main className="min-h-screen bg-[var(--pp-paper)] px-4 py-6 text-[var(--pp-ink)]">
      <div className="mx-auto w-full max-w-xl">
        <header className="mb-5">
          <h1 className="font-[family-name:var(--font-display)] text-2xl font-extrabold tracking-tight">
            Katalog {catalog.shopName}
          </h1>
          <p className="mt-1 text-sm text-[var(--pp-muted)]">
            Pilih produk, isi nama dan alamat, lalu pesan lewat WhatsApp. Stok ditahan 3 jam setelah order dibuat.
          </p>
        </header>
        <CatalogOrderForm
          slug={catalog.slug}
          shopName={catalog.shopName}
          flatShippingFee={catalog.flatShippingFee}
          canOrder={catalog.canOrder}
          products={catalog.products}
        />
        <footer className="mt-6 text-center text-xs text-[var(--pp-muted)]">
          Katalog dibuat dengan PesanPro
        </footer>
      </div>
    </main>
  );
}
