"use client";

import { useRef, useState } from "react";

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

export function CatalogOrderForm({
  slug,
  shopName,
  flatShippingFee,
  canOrder,
  products,
}: {
  slug: string;
  shopName: string;
  flatShippingFee: number;
  canOrder: boolean;
  products: Product[];
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [address, setAddress] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Satu kunci untuk satu percobaan order: klik ganda tidak menahan stok dua kali.
  const idempotencyKey = useRef<string | null>(null);
  const replayToken = useRef<string | null>(null);

  const selected = products.find((product) => product.id === selectedId) ?? null;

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
    return <p className="rounded-md border border-[var(--pp-line)] bg-white p-4 text-sm">Belum ada produk di katalog ini.</p>;
  }

  return (
    <div className="space-y-5">
      <ul className="space-y-3">
        {products.map((product) => {
          const habis = product.stock === 0;
          const active = selectedId === product.id;
          return (
            <li key={product.id}
              className={`rounded-lg border bg-white p-3 ${active ? "border-[var(--pp-ink)]" : "border-[var(--pp-line)]"}`}>
              <div className="flex gap-3">
                {product.imageUrl ? (
                  // Foto milik pemilik usaha dari URL https; bukan file PesanPro.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={product.imageUrl} alt="" className="size-20 shrink-0 rounded-md border border-[var(--pp-line)] object-cover" loading="lazy" />
                ) : null}
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{product.name}</p>
                  {product.description ? <p className="mt-0.5 text-sm text-[var(--pp-muted)]">{product.description}</p> : null}
                  <p className="mt-1 font-semibold">{rupiah(product.price)}</p>
                  <p className="text-sm text-[var(--pp-muted)]">{habis ? "Habis" : `Stok ${product.stock}`}</p>
                </div>
              </div>
              <button type="button" disabled={habis || !canOrder}
                onClick={() => { setSelectedId(product.id); setQuantity(1); idempotencyKey.current = null; replayToken.current = null; }}
                className="mt-3 min-h-11 w-full rounded-md border border-[var(--pp-ink)] px-4 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40"
                style={active ? { background: "var(--pp-highlight)" } : undefined}>
                {habis ? "Habis" : active ? "Dipilih" : "Pilih produk ini"}
              </button>
            </li>
          );
        })}
      </ul>

      {!canOrder ? (
        <p className="rounded-md border border-[var(--pp-line)] bg-white p-4 text-sm">
          Pemilik usaha belum memasang nomor WhatsApp untuk order. Katalog ini baru bisa dilihat.
        </p>
      ) : null}

      {selected ? (
        <form onSubmit={submit} className="space-y-4 rounded-lg border border-[var(--pp-line)] bg-white p-4">
          <h2 className="font-semibold">Pesan {selected.name}</h2>
          <div>
            <label htmlFor="quantity" className="text-sm font-medium">Jumlah</label>
            <input id="quantity" type="number" min={1} max={Math.min(100, selected.stock)} required
              value={quantity} onChange={(event) => setQuantity(Math.max(1, Number(event.target.value) || 1))}
              className="mt-1 min-h-11 w-full rounded-md border border-[var(--pp-line)] px-3" />
          </div>
          <div>
            <label htmlFor="customerName" className="text-sm font-medium">Nama kamu</label>
            <input id="customerName" required maxLength={120} value={customerName}
              onChange={(event) => setCustomerName(event.target.value)}
              className="mt-1 min-h-11 w-full rounded-md border border-[var(--pp-line)] px-3" />
          </div>
          <div>
            <label htmlFor="customerPhone" className="text-sm font-medium">Nomor WhatsApp kamu (boleh kosong)</label>
            <input id="customerPhone" inputMode="tel" placeholder="6281234567890" value={customerPhone}
              onChange={(event) => setCustomerPhone(event.target.value)}
              className="mt-1 min-h-11 w-full rounded-md border border-[var(--pp-line)] px-3" />
          </div>
          <div>
            <label htmlFor="address" className="text-sm font-medium">Alamat kirim</label>
            <textarea id="address" maxLength={500} value={address}
              onChange={(event) => setAddress(event.target.value)}
              className="mt-1 w-full rounded-md border border-[var(--pp-line)] px-3 py-2" rows={3} />
          </div>
          <div>
            <label htmlFor="note" className="text-sm font-medium">Catatan (boleh kosong)</label>
            <textarea id="note" maxLength={500} value={note}
              onChange={(event) => setNote(event.target.value)}
              className="mt-1 w-full rounded-md border border-[var(--pp-line)] px-3 py-2" rows={2} />
          </div>
          <p className="text-sm">
            Total {flatShippingFee > 0 ? "" : "sebelum ongkir"}:{" "}
            <strong>{rupiah(selected.price * quantity + flatShippingFee)}</strong>
            {flatShippingFee > 0 ? ` (termasuk ongkir ${rupiah(flatShippingFee)})` : ". Ongkir dihitung admin di WhatsApp."}
          </p>
          <p className="text-sm text-[var(--pp-muted)]">
            Setelah klik tombol di bawah, stok ditahan 3 jam dan WhatsApp {shopName} terbuka dengan format order.
            Tinggal kirim pesannya.
          </p>
          {error ? <p role="alert" className="text-sm font-medium text-[var(--pp-danger)]">{error}</p> : null}
          <button type="submit" disabled={busy}
            className="min-h-11 w-full rounded-md bg-[var(--pp-ink)] px-4 font-semibold text-white disabled:opacity-50">
            {busy ? "Membuat order..." : "Pesan lewat WhatsApp"}
          </button>
        </form>
      ) : null}
    </div>
  );
}
