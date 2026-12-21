"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Minus, Plus, Search } from "lucide-react";
import { resolveCatalogAccent } from "@/lib/catalog-accent";

type Product = {
  id: string;
  name: string;
  description: string | null;
  price: number;
  stock: number;
  imageUrl: string | null;
};

function rupiah(value: number) {
  return `Rp${value.toLocaleString("id-ID")}`;
}

const inputClass =
  "mt-1 min-h-11 w-full rounded-md border border-[var(--pp-line)] bg-[var(--pp-white)] px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--pp-ink)]";

export function CatalogOrderForm({
  slug,
  shopName,
  flatShippingFee,
  canOrder,
  accentColor,
  products,
}: {
  slug: string;
  shopName: string;
  flatShippingFee: number;
  canOrder: boolean;
  accentColor?: string | null;
  products: Product[];
}) {
  const accent = resolveCatalogAccent(accentColor);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [address, setAddress] = useState("");
  const [note, setNote] = useState("");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Satu kunci untuk satu percobaan order: klik ganda tidak menahan stok dua kali.
  const idempotencyKey = useRef<string | null>(null);
  const replayToken = useRef<string | null>(null);
  const formRef = useRef<HTMLDivElement | null>(null);

  const selected = products.find((product) => product.id === selectedId) ?? null;
  const maxQuantity = selected ? Math.min(100, selected.stock) : 1;

  const visibleProducts = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length === 0) return products;
    return products.filter((product) => {
      const haystack = `${product.name} ${product.description ?? ""}`.toLowerCase();
      return words.every((word) => haystack.includes(word));
    });
  }, [products, query]);

  useEffect(() => {
    if (selectedId) {
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [selectedId]);

  function choose(product: Product) {
    setSelectedId(product.id);
    setQuantity(1);
    setError(null);
    idempotencyKey.current = null;
    replayToken.current = null;
  }

  function changeQuantity(next: number) {
    setQuantity(Math.min(maxQuantity, Math.max(1, next)));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!selected || busy) return;
    setBusy(true);
    setError(null);
    idempotencyKey.current ??= crypto.randomUUID();
    try {
      const response = await fetch(`/api/public/catalog/${slug}/orders`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          productId: selected.id,
          quantity,
          customerName,
          customerPhone: customerPhone.trim() || null,
          address: address.trim() || null,
          note: note.trim() || null,
          idempotencyKey: idempotencyKey.current,
          ...(replayToken.current ? { replayToken: replayToken.current } : {}),
        }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(body?.error?.message ?? body?.error ?? "Order gagal, coba lagi");
      }
      if (!body.data.whatsappUrl) {
        throw new Error("Order sudah ada, tetapi bukti replay tidak cocok. Muat ulang halaman dan coba lagi.");
      }
      replayToken.current = body.data.replayToken ?? replayToken.current;
      window.location.href = body.data.whatsappUrl;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Order gagal, coba lagi");
      setBusy(false);
    }
  }

  if (products.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-[var(--pp-line)] bg-[var(--pp-white)] p-6 text-center">
        <p className="font-semibold">Belum ada produk di katalog ini.</p>
        <p className="mt-1 text-sm text-[var(--pp-muted)]">
          Pemilik usaha belum menambahkan produk. Coba buka lagi nanti.
        </p>
      </div>
    );
  }

  const subtotal = selected ? selected.price * quantity : 0;
  const total = subtotal + flatShippingFee;

  return (
    <form onSubmit={submit} className="space-y-5">
      {!canOrder ? (
        <p className="rounded-xl border border-[var(--pp-line)] bg-[var(--pp-teal)] p-4 text-sm font-medium">
          Pemilik usaha belum memasang nomor WhatsApp untuk order. Katalog ini baru bisa dilihat, belum bisa
          dipesan.
        </p>
      ) : null}

      {products.length > 6 ? (
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-[var(--pp-muted)]"
            aria-hidden="true"
          />
          <label htmlFor="catalog-search" className="sr-only">
            Cari produk
          </label>
          <input
            id="catalog-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Cari produk"
            className="min-h-11 w-full rounded-md border border-[var(--pp-line)] bg-[var(--pp-white)] py-2 pl-10 pr-3 text-base placeholder:text-[var(--pp-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--pp-ink)]"
          />
        </div>
      ) : null}

      {visibleProducts.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[var(--pp-line)] bg-[var(--pp-white)] p-6 text-center text-sm text-[var(--pp-muted)]">
          Tidak ada produk yang cocok dengan &quot;{query}&quot;. Coba kata lain.
        </p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {visibleProducts.map((product) => {
            const habis = product.stock === 0;
            const active = selectedId === product.id;
            return (
              <li
                key={product.id}
                className={`flex flex-col overflow-hidden rounded-xl border bg-[var(--pp-white)] ${
                  active ? "border-2 border-[var(--pp-ink)]" : "border-[var(--pp-line)]"
                }`}
              >
                {product.imageUrl ? (
                  // Foto milik pemilik usaha dari URL https; bukan file PesanPro.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={product.imageUrl}
                    alt={product.name}
                    className="aspect-[4/3] w-full border-b border-[var(--pp-line)] object-cover"
                    loading="lazy"
                    onError={(event) => {
                      event.currentTarget.style.display = "none";
                    }}
                  />
                ) : null}
                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold leading-snug">{product.name}</p>
                    {active ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold" style={{ background: accent.labelBackground, color: accent.labelForeground }}>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Dipilih
                      </span>
                    ) : null}
                  </div>
                  {product.description ? (
                    <p className="mt-1 line-clamp-3 text-sm leading-relaxed text-[var(--pp-muted)]">
                      {product.description}
                    </p>
                  ) : null}
                  <p className="mt-3 font-[family-name:var(--font-display)] text-lg font-extrabold">
                    {rupiah(product.price)}
                  </p>
                  <p className="mt-1">
                    {habis ? (
                      <span className="inline-block rounded-full bg-[var(--pp-blush)] px-2 py-0.5 text-xs font-semibold">
                        Habis
                      </span>
                    ) : (
                      <span className="inline-block rounded-full bg-[var(--pp-mint)] px-2 py-0.5 text-xs font-semibold">
                        Stok {product.stock}
                      </span>
                    )}
                  </p>
                  <button
                    type="button"
                    disabled={habis || !canOrder}
                    aria-pressed={active}
                    onClick={() => choose(product)}
                    className="mt-4 min-h-11 w-full rounded-md border border-[var(--pp-ink)] px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--pp-ink)] disabled:cursor-not-allowed disabled:opacity-40"
                    style={active ? { background: accent.labelBackground, color: accent.labelForeground } : undefined}
                  >
                    {habis ? "Stok habis" : active ? "Produk ini dipilih" : "Pilih produk ini"}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {selected ? (
        <div ref={formRef} className="scroll-mt-4 space-y-4 rounded-xl border border-[var(--pp-line)] bg-[var(--pp-white)] p-4 sm:p-5">
          <h2 className="font-[family-name:var(--font-display)] text-lg font-extrabold">
            Pesan {selected.name}
          </h2>

          <div>
            <span id="quantity-label" className="text-sm font-medium">
              Jumlah
            </span>
            <div className="mt-1 flex items-stretch gap-2" role="group" aria-labelledby="quantity-label">
              <button
                type="button"
                onClick={() => changeQuantity(quantity - 1)}
                disabled={quantity <= 1}
                aria-label="Kurangi jumlah"
                className="flex min-h-11 min-w-11 items-center justify-center rounded-md border border-[var(--pp-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--pp-ink)] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Minus className="h-5 w-5" aria-hidden="true" />
              </button>
              <input
                id="quantity"
                type="number"
                min={1}
                max={maxQuantity}
                required
                aria-labelledby="quantity-label"
                value={quantity}
                onChange={(event) => changeQuantity(Number(event.target.value) || 1)}
                className="min-h-11 w-20 rounded-md border border-[var(--pp-line)] px-3 text-center text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--pp-ink)]"
              />
              <button
                type="button"
                onClick={() => changeQuantity(quantity + 1)}
                disabled={quantity >= maxQuantity}
                aria-label="Tambah jumlah"
                className="flex min-h-11 min-w-11 items-center justify-center rounded-md border border-[var(--pp-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--pp-ink)] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Plus className="h-5 w-5" aria-hidden="true" />
              </button>
              <span className="flex items-center text-sm text-[var(--pp-muted)]">dari stok {selected.stock}</span>
            </div>
          </div>

          <div>
            <label htmlFor="customerName" className="text-sm font-medium">
              Nama kamu
            </label>
            <input
              id="customerName"
              required
              maxLength={120}
              autoComplete="name"
              value={customerName}
              onChange={(event) => setCustomerName(event.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="customerPhone" className="text-sm font-medium">
              Nomor WhatsApp kamu (boleh kosong)
            </label>
            <input
              id="customerPhone"
              inputMode="tel"
              autoComplete="tel"
              placeholder="6281234567890"
              value={customerPhone}
              onChange={(event) => setCustomerPhone(event.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="address" className="text-sm font-medium">
              Alamat kirim
            </label>
            <textarea
              id="address"
              maxLength={500}
              autoComplete="street-address"
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              className={`${inputClass} py-2`}
              rows={3}
            />
          </div>
          <div>
            <label htmlFor="note" className="text-sm font-medium">
              Catatan (boleh kosong)
            </label>
            <textarea
              id="note"
              maxLength={500}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              className={`${inputClass} py-2`}
              rows={2}
            />
          </div>

          <dl className="space-y-1 border-t border-[var(--pp-line)] pt-3 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-[var(--pp-muted)]">
                {selected.name} x {quantity}
              </dt>
              <dd className="font-medium">{rupiah(subtotal)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[var(--pp-muted)]">Ongkir</dt>
              <dd className="font-medium">
                {flatShippingFee > 0 ? rupiah(flatShippingFee) : "Dihitung admin di WhatsApp"}
              </dd>
            </div>
            <div className="flex justify-between gap-4 text-base font-bold">
              <dt>Total{flatShippingFee > 0 ? "" : " sebelum ongkir"}</dt>
              <dd>{rupiah(total)}</dd>
            </div>
          </dl>

          <p className="text-sm leading-relaxed text-[var(--pp-muted)]">
            Setelah klik tombol di bawah, stok ditahan 3 jam dan WhatsApp {shopName} terbuka dengan format order.
            Tinggal kirim pesannya.
          </p>
          {error ? (
            <p role="alert" className="rounded-md bg-[var(--pp-blush)] p-3 text-sm font-medium text-[var(--pp-danger)]">
              {error}
            </p>
          ) : null}
        </div>
      ) : canOrder ? (
        <p className="rounded-xl border border-dashed border-[var(--pp-line)] bg-[var(--pp-white)] p-4 text-center text-sm text-[var(--pp-muted)]">
          Pilih satu produk di atas untuk mulai pesan.
        </p>
      ) : null}

      {selected ? (
        <div className="sticky bottom-0 -mx-4 border-t border-[var(--pp-line)] bg-[var(--pp-paper)] px-4 py-3 sm:-mx-0 sm:rounded-xl sm:border sm:bg-[var(--pp-white)]">
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm text-[var(--pp-muted)]">
                {selected.name} x {quantity}
              </p>
              <p className="font-[family-name:var(--font-display)] text-lg font-extrabold leading-tight">
                {rupiah(total)}
                {flatShippingFee > 0 ? "" : " + ongkir"}
              </p>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="min-h-11 shrink-0 rounded-md px-5 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--pp-ink)] disabled:opacity-50"
              style={{ background: accent.buttonBackground, color: accent.buttonForeground }}
            >
              {busy ? "Membuat order..." : "Pesan lewat WhatsApp"}
            </button>
          </div>
        </div>
      ) : null}
    </form>
  );
}
