import type { Metadata } from "next";
import Image from "next/image";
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

  const initial = catalog.shopName.trim().charAt(0).toUpperCase() || "P";

  return (
    <main className="min-h-screen bg-[var(--pp-paper)] px-4 py-6 text-[var(--pp-ink)] sm:py-10">
      <div className="mx-auto w-full max-w-2xl">
        <header className="rounded-xl border border-[var(--pp-line)] bg-[var(--pp-white)] p-5">
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[var(--pp-highlight)] font-[family-name:var(--font-display)] text-xl font-extrabold"
            >
              {initial}
            </span>
            <div className="min-w-0">
              <h1 className="font-[family-name:var(--font-display)] text-2xl font-extrabold leading-tight tracking-tight">
                {catalog.shopName}
              </h1>
              <p className="text-sm text-[var(--pp-muted)]">Katalog produk</p>
            </div>
          </div>
          <ol className="mt-4 grid gap-2 text-sm sm:grid-cols-3">
            <li className="rounded-md bg-[var(--pp-paper)] px-3 py-2">
              <strong>1.</strong> Pilih produk
            </li>
            <li className="rounded-md bg-[var(--pp-paper)] px-3 py-2">
              <strong>2.</strong> Isi nama dan alamat
            </li>
            <li className="rounded-md bg-[var(--pp-paper)] px-3 py-2">
              <strong>3.</strong> Kirim lewat WhatsApp
            </li>
          </ol>
          <p className="mt-3 text-sm text-[var(--pp-muted)]">
            Stok ditahan 3 jam setelah order dibuat, jadi selesaikan pembayaran sebelum waktunya habis.
          </p>
        </header>

        <div className="mt-5">
          <CatalogOrderForm
            slug={catalog.slug}
            shopName={catalog.shopName}
            flatShippingFee={catalog.flatShippingFee}
            canOrder={catalog.canOrder}
            products={catalog.products}
          />
        </div>

        <footer className="mt-8 flex items-center justify-center gap-2 text-center text-xs text-[var(--pp-muted)]">
          <Image src="/brand/logo-icon.png" alt="" width={18} height={18} className="h-[18px] w-[18px]" />
          Katalog dibuat dengan PesanPro
        </footer>
      </div>
    </main>
  );
}
