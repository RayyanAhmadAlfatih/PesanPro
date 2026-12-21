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
import { CATALOG_UNIT_PRESETS } from "@/lib/catalog-units";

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
type Variant = {
  id: string;
  name: string;
  price: number;
  stock: number;
  isHidden: boolean;
};
type Product = {
  id: string;
  name: string;
  description: string | null;
  price: number;
  stock: number;
  unitLabel: string;
  minQuantity: number;
  quantityStep: number;
  variants: Variant[];
  heldQuantity: number;
  imageUrl: string | null;
  isHidden: boolean;
};
type VariantForm = { id?: string; name: string; price: string; stock: string; isHidden: boolean };
type Order = {
  id: string;
  code: string;
  productName: string;
  variantName: string | null;
  unitLabel: string;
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

const emptyProduct = {
  name: "",
  description: "",
  price: "",
  stock: "",
  unitLabel: "pcs",
  minQuantity: "1",
  quantityStep: "1",
  variants: [] as VariantForm[],
  imageUrl: "",
  isHidden: false,
};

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
    setProducts((data.products as Product[]).map((product) => ({
      ...product,
      unitLabel: product.unitLabel ?? "pcs",
      minQuantity: product.minQuantity ?? 1,
      quantityStep: product.quantityStep ?? 1,
      variants: product.variants ?? [],
    })));
    setOrders((data.orders as Order[]).map((order) => ({
      ...order,
      variantName: order.variantName ?? null,
      unitLabel: order.unitLabel ?? "pcs",
    })));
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
                <p className="text-xs text-muted-foreground">
                  Ukuran yang disarankan 512 x 512 piksel, bentuk persegi. Logo tampil kecil di samping nama
                  usaha, jadi pakai gambar sederhana tanpa tulisan kecil.
                </p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bannerUrl">Link banner atas (boleh kosong)</Label>
                <Input id="bannerUrl" className="min-h-11" placeholder="https://..."
                  value={settings.bannerUrl ?? ""}
                  onChange={(event) => setSettings({ ...settings, bannerUrl: event.target.value })} />
                <p className="text-xs text-muted-foreground">
                  Ukuran yang disarankan 1200 x 400 piksel, bentuk melebar 3 banding 1. Bagian penting gambar
                  taruh di tengah, karena sisi gambar bisa terpotong di layar yang berbeda.
                </p>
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
            const variantRows = form.variants.filter(
              (variant) => variant.name.trim() || variant.price.trim() || variant.stock.trim(),
            );
            const payload = {
              name: form.name,
              description: form.description.trim() || null,
              // Produk bervarian memakai harga dan stok tiap varian. Harga
              // produk diisi dari varian pertama supaya daftar tetap terbaca.
              price: variantRows.length > 0
                ? Number(variantRows[0].price.replace(/\D/g, "")) || 0
                : Number(form.price.replace(/\D/g, "")) || 0,
              stock: variantRows.length > 0
                ? variantRows.reduce((sum, variant) => sum + (Number(variant.stock.replace(/\D/g, "")) || 0), 0)
                : Number(form.stock.replace(/\D/g, "")) || 0,
              unitLabel: form.unitLabel.trim() || "pcs",
              minQuantity: Math.max(1, Number(form.minQuantity.replace(/\D/g, "")) || 1),
              quantityStep: Math.max(1, Number(form.quantityStep.replace(/\D/g, "")) || 1),
              variants: variantRows.map((variant) => ({
                ...(variant.id ? { id: variant.id } : {}),
                name: variant.name.trim(),
                price: Number(variant.price.replace(/\D/g, "")) || 0,
                stock: Number(variant.stock.replace(/\D/g, "")) || 0,
                isHidden: variant.isHidden,
              })),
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
                <Label htmlFor="productPrice">Harga per {form.unitLabel.trim() || "pcs"} (Rp)</Label>
                <Input id="productPrice" className="min-h-11" inputMode="numeric" required value={form.price}
                  onChange={(event) => setForm({ ...form, price: event.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="productStock">Stok ({form.unitLabel.trim() || "pcs"})</Label>
                <Input id="productStock" className="min-h-11" inputMode="numeric" required value={form.stock}
                  onChange={(event) => setForm({ ...form, stock: event.target.value })} />
              </div>
            </div>
            <div className="space-y-2 sm:col-span-2">
              <span id="unit-label" className="text-sm font-medium">Satuan jual</span>
              <div className="flex flex-wrap gap-1.5" role="group" aria-labelledby="unit-label">
                {CATALOG_UNIT_PRESETS.map((unit) => {
                  const active = form.unitLabel.trim().toLowerCase() === unit;
                  return (
                    <button key={unit} type="button" aria-pressed={active}
                      onClick={() => setForm({ ...form, unitLabel: unit })}
                      className={`min-h-11 rounded-md border px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--pp-ink)] ${active ? "border-2 border-[var(--pp-ink)] bg-[var(--pp-highlight)] font-bold" : "border-[var(--pp-line)]"}`}>
                      per {unit}
                    </button>
                  );
                })}
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="productUnit">Atau ketik satuan sendiri</Label>
                  <Input id="productUnit" className="min-h-11" maxLength={24} value={form.unitLabel}
                    placeholder="Contoh: ikat, 250 gram"
                    onChange={(event) => setForm({ ...form, unitLabel: event.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="productMinQuantity">Beli paling sedikit</Label>
                  <Input id="productMinQuantity" className="min-h-11" inputMode="numeric" value={form.minQuantity}
                    onChange={(event) => setForm({ ...form, minQuantity: event.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="productQuantityStep">Naik kelipatan</Label>
                  <Input id="productQuantityStep" className="min-h-11" inputMode="numeric" value={form.quantityStep}
                    onChange={(event) => setForm({ ...form, quantityStep: event.target.value })} />
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                Harga dan stok dihitung per 1 satuan ini. Contoh harga per 100 gram: pembeli ambil 3 berarti
                300 gram. Beli paling sedikit dan kelipatan dalam satuan yang sama, misalnya telur per butir
                paling sedikit 10, naik kelipatan 5.
              </p>
            </div>
            <div className="space-y-3 rounded-md border border-[var(--pp-line)] p-4 sm:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold">Varian (boleh kosong)</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Untuk pilihan seperti aroma, rasa, warna, atau ukuran. Tiap varian punya harga dan stok
                    sendiri. Kalau varian diisi, pembeli wajib memilih satu dan harga/stok produk di atas
                    tidak dipakai.
                  </p>
                </div>
                <Button type="button" variant="outline" className="min-h-11"
                  disabled={form.variants.length >= 50}
                  onClick={() => setForm({
                    ...form,
                    variants: [...form.variants, { name: "", price: "", stock: "", isHidden: false }],
                  })}>
                  <Plus size={16} aria-hidden="true" /> Tambah varian
                </Button>
              </div>
              {form.variants.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Belum ada varian. Produk dijual dengan harga dan stok di atas.
                </p>
              ) : (
                <ul className="space-y-3">
                  {form.variants.map((variant, index) => (
                    <li key={variant.id ?? `baru-${index}`} className="grid gap-2 rounded-md bg-[var(--pp-paper)] p-3 sm:grid-cols-[1fr_9rem_7rem_auto]">
                      <div className="space-y-1.5">
                        <Label htmlFor={`variantName-${index}`}>Nama varian</Label>
                        <Input id={`variantName-${index}`} className="min-h-11" maxLength={80}
                          placeholder="Contoh: Aroma Sakura" value={variant.name}
                          onChange={(event) => setForm({
                            ...form,
                            variants: form.variants.map((row, i) => i === index ? { ...row, name: event.target.value } : row),
                          })} />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor={`variantPrice-${index}`}>Harga (Rp)</Label>
                        <Input id={`variantPrice-${index}`} className="min-h-11" inputMode="numeric" value={variant.price}
                          onChange={(event) => setForm({
                            ...form,
                            variants: form.variants.map((row, i) => i === index ? { ...row, price: event.target.value } : row),
                          })} />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor={`variantStock-${index}`}>Stok</Label>
                        <Input id={`variantStock-${index}`} className="min-h-11" inputMode="numeric" value={variant.stock}
                          onChange={(event) => setForm({
                            ...form,
                            variants: form.variants.map((row, i) => i === index ? { ...row, stock: event.target.value } : row),
                          })} />
                      </div>
                      <div className="flex items-end gap-2">
                        <label className="flex min-h-11 items-center gap-2 text-sm">
                          <Switch checked={variant.isHidden}
                            onCheckedChange={(checked) => setForm({
                              ...form,
                              variants: form.variants.map((row, i) => i === index ? { ...row, isHidden: checked } : row),
                            })} />
                          Sembunyikan
                        </label>
                        <Button type="button" variant="outline" className="min-h-11"
                          aria-label={`Hapus varian ${variant.name || index + 1}`}
                          onClick={() => setForm({
                            ...form,
                            variants: form.variants.filter((_, i) => i !== index),
                          })}>
                          <Trash2 size={16} aria-hidden="true" />
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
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
                      {product.variants.length > 0
                        ? `${product.variants.length} varian · Stok total ${product.variants.reduce((sum, v) => sum + v.stock, 0)} ${product.unitLabel}`
                        : `${rupiah(product.price)} / ${product.unitLabel} · Stok ${product.stock} ${product.unitLabel}`}
                      {product.minQuantity > 1 ? ` · Min. ${product.minQuantity}` : ""}
                      {product.heldQuantity > 0 ? ` · Ditahan ${product.heldQuantity}` : ""}
                    </p>
                    {product.variants.length > 0 ? (
                      <p className="text-xs text-muted-foreground">
                        {product.variants.map((variant) =>
                          `${variant.name}${variant.isHidden ? " (disembunyikan)" : ""}: ${rupiah(variant.price)} / ${product.unitLabel}, stok ${variant.stock}`,
                        ).join(" · ")}
                      </p>
                    ) : null}
                  </div>
                  {product.isHidden ? <Badge variant="secondary">Disembunyikan</Badge>
                    : (product.variants.length > 0
                        ? product.variants.every((variant) => variant.isHidden || variant.stock === 0)
                        : product.stock === 0)
                      ? <Badge variant="secondary">Habis</Badge> : null}
                  <Button type="button" variant="outline" className="min-h-11" onClick={() => {
                    setEditingId(product.id);
                    setForm({
                      name: product.name,
                      description: product.description ?? "",
                      price: String(product.price),
                      stock: String(product.stock),
                      unitLabel: product.unitLabel,
                      minQuantity: String(product.minQuantity),
                      quantityStep: String(product.quantityStep),
                      variants: product.variants.map((variant) => ({
                        id: variant.id,
                        name: variant.name,
                        price: String(variant.price),
                        stock: String(variant.stock),
                        isHidden: variant.isHidden,
                      })),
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
                    {order.productName}
                    {order.variantName ? `, varian ${order.variantName}` : ""} x {order.quantity} {order.unitLabel}
                    {" "}· Total {rupiah(order.total)}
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
