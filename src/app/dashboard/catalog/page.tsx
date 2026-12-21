"use client";

import { useCallback, useEffect, useState } from "react";
import { Copy, ExternalLink, LoaderCircle, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { CATALOG_ACCENT_PRESETS, resolveCatalogAccent } from "@/lib/catalog-accent";

type Settings = {
  slug: string;
  shopName: string;
  whatsappNumber: string | null;
  description: string | null;
  logoUrl: string | null;
  bannerUrl: string | null;
  accentColor: string;
  flatShippingFee: number;
  isActive: boolean;
};
type Product = {
  id: string;
  name: string;
  description: string | null;
  price: number;
  stock: number;
  heldQuantity: number;
  imageUrl: string | null;
  isHidden: boolean;
};
type Order = {
  id: string;
  code: string;
  productName: string;
  unitPrice: number;
  quantity: number;
  shippingFee: number;
  total: number;
  customerName: string;
  customerPhone: string | null;
  address: string | null;
  note: string | null;
  status: "PENDING_PAYMENT" | "CONFIRMED" | "CANCELLED" | "EXPIRED";
  expiresAt: string;
  createdAt: string;
};

const ORDER_LABEL: Record<Order["status"], string> = {
  PENDING_PAYMENT: "Ditahan, menunggu transfer",
  CONFIRMED: "Terjual",
  CANCELLED: "Batal",
  EXPIRED: "Batal, lewat 3 jam",
};

function rupiah(value: number) {
  return `Rp${value.toLocaleString("id-ID")}`;
}

async function api(path: string, init?: RequestInit) {
  const response = await fetch(path, {
    ...init,
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(body?.error?.message ?? body?.error ?? body?.message ?? "Permintaan gagal");
  }
  return body.data;
}

const emptyProduct = { name: "", description: "", price: "", stock: "", imageUrl: "", isHidden: false };

export default function CatalogPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [limit, setLimit] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyProduct);

  const load = useCallback(async () => {
    const data = await api("/api/catalog");
    setSettings({
      description: null,
      logoUrl: null,
      bannerUrl: null,
      accentColor: "hijau",
      ...data.settings,
    });
    setProducts(data.products);
    setOrders(data.orders);
    setLimit(data.limit);
  }, []);

  useEffect(() => {
    load()
      .catch((error) => toast.error(error instanceof Error ? error.message : "Katalog gagal dimuat"))
      .finally(() => setLoading(false));
  }, [load]);

  async function run(action: () => Promise<unknown>, success: string) {
    setSaving(true);
    try {
      await action();
      await load();
      toast.success(success);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Permintaan gagal");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center gap-2 text-sm text-muted-foreground">
        <LoaderCircle className="animate-spin" size={18} aria-hidden="true" /> Memuat katalog...
      </div>
    );
  }
  if (!settings) return <p className="text-sm text-muted-foreground">Katalog belum bisa dimuat. Muat ulang halaman ini.</p>;

  const accent = resolveCatalogAccent(settings.accentColor);
  const catalogUrl = typeof window === "undefined" ? `/k/${settings.slug}` : `${window.location.origin}/k/${settings.slug}`;

  return (
    <div className="mx-auto w-full min-w-0 max-w-5xl space-y-5 overflow-x-clip">
      <header>
        <h1 className="font-[family-name:var(--font-display)] text-2xl font-extrabold tracking-tight">Katalog</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Daftar produk yang bisa dibuka pelanggan dari satu link. Pelanggan pilih produk, order masuk ke
          WhatsApp kamu, stok ditahan 3 jam sampai transfer masuk.
        </p>
      </header>

      <Card className="min-w-0 overflow-hidden">
        <CardHeader><CardTitle className="text-base">Pengaturan katalog</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 rounded-md border border-[var(--pp-line)] bg-[var(--pp-paper)] p-3">
            <span className="min-w-0 flex-1 truncate font-mono text-sm">{catalogUrl}</span>
            <Button type="button" variant="outline" className="min-h-11" onClick={() => {
              void navigator.clipboard.writeText(catalogUrl).then(() => toast.success("Link katalog disalin"));
            }}>
              <Copy size={16} aria-hidden="true" /> Salin link
            </Button>
            <Button asChild variant="outline" className="min-h-11">
              <a href={`/k/${settings.slug}`} target="_blank" rel="noreferrer">
                <ExternalLink size={16} aria-hidden="true" /> Buka
              </a>
            </Button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="shopName">Nama usaha</Label>
              <Input id="shopName" className="min-h-11" value={settings.shopName}
                onChange={(event) => setSettings({ ...settings, shopName: event.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="slug">Alamat katalog</Label>
              <Input id="slug" className="min-h-11" value={settings.slug}
                onChange={(event) => setSettings({ ...settings, slug: event.target.value.toLowerCase() })} />
              <p className="text-xs text-muted-foreground">Huruf kecil, angka, dan tanda hubung. Contoh: gilbywangi</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="whatsappNumber">Nomor WhatsApp terima order</Label>
              <Input id="whatsappNumber" className="min-h-11" inputMode="tel" placeholder="6281234567890"
                value={settings.whatsappNumber ?? ""}
                onChange={(event) => setSettings({ ...settings, whatsappNumber: event.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="flatShippingFee">Ongkir rata (Rp)</Label>
              <Input id="flatShippingFee" className="min-h-11" inputMode="numeric" value={settings.flatShippingFee}
                onChange={(event) => setSettings({ ...settings, flatShippingFee: Number(event.target.value.replace(/\D/g, "")) || 0 })} />
              <p className="text-xs text-muted-foreground">Isi 0 kalau ongkir mau ditanyakan ke admin lewat WhatsApp.</p>
            </div>
          </div>
          <div className="space-y-4 rounded-md border border-[var(--pp-line)] p-4">
            <div>
              <p className="text-sm font-semibold">Tampilan katalog</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Logo dan banner memakai link gambar yang diawali https://, sama seperti foto produk. PesanPro
                tidak menyimpan file gambar. Kosongkan kalau belum ada.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="shopDescription">Deskripsi toko (boleh kosong)</Label>
              <Textarea id="shopDescription" maxLength={280} rows={2}
                placeholder="Contoh: Parfum laundry untuk usaha laundry dan rumahan."
                value={settings.description ?? ""}
                onChange={(event) => setSettings({ ...settings, description: event.target.value })} />
              <p className="text-xs text-muted-foreground">Maksimal 280 huruf, tampil di bawah nama usaha.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="logoUrl">Link logo toko (boleh kosong)</Label>
                <Input id="logoUrl" className="min-h-11" placeholder="https://..."
                  value={settings.logoUrl ?? ""}
                  onChange={(event) => setSettings({ ...settings, logoUrl: event.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bannerUrl">Link banner atas (boleh kosong)</Label>
                <Input id="bannerUrl" className="min-h-11" placeholder="https://..."
                  value={settings.bannerUrl ?? ""}
                  onChange={(event) => setSettings({ ...settings, bannerUrl: event.target.value })} />
              </div>
            </div>
            <div className="space-y-1.5">
              <span id="accent-label" className="text-sm font-medium">Warna aksen</span>
              <div className="flex flex-wrap gap-2" role="group" aria-labelledby="accent-label">
                {CATALOG_ACCENT_PRESETS.map((preset) => {
                  const active = accent.value === preset.value;
                  return (
                    <button key={preset.value} type="button" aria-pressed={active}
                      onClick={() => setSettings({ ...settings, accentColor: preset.value })}
                      className={`flex min-h-11 items-center gap-2 rounded-md border px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--pp-ink)] ${active ? "border-2 border-[var(--pp-ink)]" : "border-[var(--pp-line)]"}`}>
                      <span aria-hidden="true" className="h-5 w-5 shrink-0 rounded-full border border-[var(--pp-line)]"
                        style={{ background: preset.swatch }} />
                      {preset.label}
                      {active ? <span className="text-xs font-bold">Dipilih</span> : null}
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-muted-foreground">
                Pilihan warna disiapkan supaya tulisan tetap terbaca. Warna bebas tidak dipakai.
              </p>
            </div>
            <div className="overflow-hidden rounded-md border border-[var(--pp-line)] bg-[var(--pp-white)]">
              {settings.bannerUrl?.trim() ? (
                // Pratinjau gambar milik pemilik usaha dari URL https.
                // eslint-disable-next-line @next/next/no-img-element
                <img src={settings.bannerUrl.trim()} alt="" className="aspect-[3/1] w-full object-cover"
                  onError={(event) => { event.currentTarget.style.display = "none"; }} />
              ) : null}
              <div className="flex items-center gap-3 p-4">
                {settings.logoUrl?.trim() ? (
                  // Pratinjau gambar milik pemilik usaha dari URL https.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={settings.logoUrl.trim()} alt="" className="h-12 w-12 shrink-0 rounded-xl border border-[var(--pp-line)] object-cover"
                    onError={(event) => { event.currentTarget.style.display = "none"; }} />
                ) : (
                  <span aria-hidden="true"
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl font-[family-name:var(--font-display)] text-xl font-extrabold"
                    style={{ background: accent.initialBackground, color: accent.initialForeground }}>
                    {settings.shopName.trim().charAt(0).toUpperCase() || "P"}
                  </span>
                )}
                <div className="min-w-0">
                  <p className="truncate font-[family-name:var(--font-display)] text-lg font-extrabold">
                    {settings.shopName || "Nama usaha"}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {settings.description?.trim() || "Katalog produk"}
                  </p>
                </div>
                <span className="ml-auto shrink-0 rounded-md px-3 py-2 text-sm font-semibold"
                  style={{ background: accent.buttonBackground, color: accent.buttonForeground }}>
                  Pesan lewat WhatsApp
                </span>
              </div>
              <p className="border-t border-[var(--pp-line)] px-4 py-2 text-xs text-muted-foreground">
                Pratinjau kepala katalog. Simpan pengaturan untuk menerapkannya.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <Switch checked={settings.isActive}
                onCheckedChange={(checked) => setSettings({ ...settings, isActive: checked })} />
              Katalog bisa dibuka pelanggan
            </label>
            <Button type="button" className="min-h-11" disabled={saving}
              onClick={() => void run(
                () => api("/api/catalog/settings", { method: "PUT", body: JSON.stringify({
                  ...settings,
                  whatsappNumber: settings.whatsappNumber?.trim() ? settings.whatsappNumber.trim() : null,
                  description: settings.description?.trim() ? settings.description.trim() : null,
                  logoUrl: settings.logoUrl?.trim() ? settings.logoUrl.trim() : null,
                  bannerUrl: settings.bannerUrl?.trim() ? settings.bannerUrl.trim() : null,
                }) }),
                "Pengaturan katalog disimpan",
              )}>
              Simpan pengaturan
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="min-w-0 overflow-hidden">
        <CardHeader>
          <CardTitle className="text-base">
            Produk {limit === null ? `(${products.length})` : `(${products.length} dari ${limit})`}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <form className="grid gap-4 sm:grid-cols-2" onSubmit={(event) => {
            event.preventDefault();
            const payload = {
              name: form.name,
              description: form.description.trim() || null,
              price: Number(form.price.replace(/\D/g, "")) || 0,
              stock: Number(form.stock.replace(/\D/g, "")) || 0,
              imageUrl: form.imageUrl.trim() || null,
              isHidden: form.isHidden,
            };
            void run(async () => {
              if (editingId) await api(`/api/catalog/products/${editingId}`, { method: "PATCH", body: JSON.stringify(payload) });
              else await api("/api/catalog/products", { method: "POST", body: JSON.stringify(payload) });
              setEditingId(null);
              setForm(emptyProduct);
            }, editingId ? "Produk diubah" : "Produk ditambah");
          }}>
            <div className="space-y-1.5">
              <Label htmlFor="productName">Nama produk</Label>
              <Input id="productName" className="min-h-11" required value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="productPrice">Harga (Rp)</Label>
                <Input id="productPrice" className="min-h-11" inputMode="numeric" required value={form.price}
                  onChange={(event) => setForm({ ...form, price: event.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="productStock">Stok</Label>
                <Input id="productStock" className="min-h-11" inputMode="numeric" required value={form.stock}
                  onChange={(event) => setForm({ ...form, stock: event.target.value })} />
              </div>
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="productDescription">Keterangan singkat</Label>
              <Textarea id="productDescription" value={form.description}
                onChange={(event) => setForm({ ...form, description: event.target.value })} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="productImage">Link foto produk</Label>
              <Input id="productImage" className="min-h-11" placeholder="https://..." value={form.imageUrl}
                onChange={(event) => setForm({ ...form, imageUrl: event.target.value })} />
              <p className="text-xs text-muted-foreground">
                Tempel link foto yang sudah ada di internet dan diawali https://. PesanPro tidak menyimpan file foto.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2">
              <label className="flex min-h-11 items-center gap-2 text-sm">
                <Switch checked={form.isHidden} onCheckedChange={(checked) => setForm({ ...form, isHidden: checked })} />
                Sembunyikan dari katalog
              </label>
              <div className="flex gap-2">
                {editingId ? (
                  <Button type="button" variant="outline" className="min-h-11"
                    onClick={() => { setEditingId(null); setForm(emptyProduct); }}>Batal edit</Button>
                ) : null}
                <Button type="submit" className="min-h-11" disabled={saving}>
                  {editingId ? <Pencil size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
                  {editingId ? "Simpan produk" : "Tambah produk"}
                </Button>
              </div>
            </div>
          </form>

          {products.length === 0 ? (
            <p className="rounded-md border border-dashed border-[var(--pp-line)] p-4 text-sm text-muted-foreground">
              Belum ada produk. Isi nama, harga, dan stok di atas, lalu klik Tambah produk.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--pp-line)]">
              {products.map((product) => (
                <li key={product.id} className="flex flex-wrap items-center gap-3 py-3">
                  {product.imageUrl ? (
                    // Foto milik pemilik usaha dari URL https; bukan file PesanPro.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={product.imageUrl} alt="" className="size-14 rounded-md border border-[var(--pp-line)] object-cover" loading="lazy" />
                  ) : null}
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{product.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {rupiah(product.price)} · Stok {product.stock}
                      {product.heldQuantity > 0 ? ` · Ditahan ${product.heldQuantity}` : ""}
                    </p>
                  </div>
                  {product.isHidden ? <Badge variant="secondary">Disembunyikan</Badge>
                    : product.stock === 0 ? <Badge variant="secondary">Habis</Badge> : null}
                  <Button type="button" variant="outline" className="min-h-11" onClick={() => {
                    setEditingId(product.id);
                    setForm({
                      name: product.name,
                      description: product.description ?? "",
                      price: String(product.price),
                      stock: String(product.stock),
                      imageUrl: product.imageUrl ?? "",
                      isHidden: product.isHidden,
                    });
                  }}>
                    <Pencil size={16} aria-hidden="true" /> Edit
                  </Button>
                  <Button type="button" variant="outline" className="min-h-11" disabled={saving}
                    onClick={() => {
                      if (!window.confirm(`Hapus produk "${product.name}"?`)) return;
                      void run(() => api(`/api/catalog/products/${product.id}`, { method: "DELETE" }), "Produk dihapus");
                    }}>
                    <Trash2 size={16} aria-hidden="true" /> Hapus
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card className="min-w-0 overflow-hidden">
        <CardHeader><CardTitle className="text-base">Order katalog</CardTitle></CardHeader>
        <CardContent>
          {orders.length === 0 ? (
            <p className="text-sm text-muted-foreground">Belum ada order dari katalog.</p>
          ) : (
            <ul className="divide-y divide-[var(--pp-line)]">
              {orders.map((order) => (
                <li key={order.id} className="space-y-2 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-semibold">{order.code}</span>
                    <Badge variant={order.status === "CONFIRMED" ? "default" : "secondary"}>{ORDER_LABEL[order.status]}</Badge>
                    <span className="text-sm text-muted-foreground">
                      {new Date(order.createdAt).toLocaleString("id-ID")}
                    </span>
                  </div>
                  <p className="text-sm">
                    {order.productName} x {order.quantity} · Total {rupiah(order.total)}
                    {order.shippingFee === 0 ? " (belum ongkir)" : ""}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {order.customerName}
                    {order.customerPhone ? ` · ${order.customerPhone}` : ""}
                    {order.address ? ` · ${order.address}` : ""}
                    {order.note ? ` · Catatan: ${order.note}` : ""}
                  </p>
                  {order.status === "PENDING_PAYMENT" ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs text-muted-foreground">
                        Ditahan sampai {new Date(order.expiresAt).toLocaleString("id-ID")}
                      </span>
                      <Button type="button" className="min-h-11" disabled={saving}
                        onClick={() => void run(
                          () => api(`/api/catalog/orders/${order.id}`, { method: "PATCH", body: JSON.stringify({ action: "confirm" }) }),
                          "Pembayaran dikonfirmasi, order jadi Terjual",
                        )}>
                        Transfer sudah masuk
                      </Button>
                      <Button type="button" variant="outline" className="min-h-11" disabled={saving}
                        onClick={() => {
                          if (!window.confirm(`Batalkan order ${order.code}? Stoknya kembali.`)) return;
                          void run(
                            () => api(`/api/catalog/orders/${order.id}`, { method: "PATCH", body: JSON.stringify({ action: "cancel" }) }),
                            "Order dibatalkan, stok kembali",
                          );
                        }}>
                        Batalkan order
                      </Button>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
