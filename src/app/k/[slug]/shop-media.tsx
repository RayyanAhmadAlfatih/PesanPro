"use client";

import { useState } from "react";

/**
 * Banner dan logo toko dari link https pemilik usaha. Kalau gambarnya
 * gagal dimuat, banner hilang dan logo kembali ke inisial nama usaha,
 * halaman katalog tetap utuh.
 */

export function ShopBanner({ src, shopName }: { src: string; shopName: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    // Gambar milik pemilik usaha dari URL https; bukan file PesanPro.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={`Banner ${shopName}`}
      className="aspect-[3/1] w-full border-b border-[var(--pp-line)] object-cover"
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}

export function ShopLogo({
  src,
  shopName,
  initial,
  background,
  foreground,
}: {
  src: string | null;
  shopName: string;
  initial: string;
  background: string;
  foreground: string;
}) {
  const [failed, setFailed] = useState(false);
  if (src && !failed) {
    return (
      // Gambar milik pemilik usaha dari URL https; bukan file PesanPro.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={`Logo ${shopName}`}
        className="h-12 w-12 shrink-0 rounded-xl border border-[var(--pp-line)] object-cover"
        loading="lazy"
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl font-[family-name:var(--font-display)] text-xl font-extrabold"
      style={{ background, color: foreground }}
    >
      {initial}
    </span>
  );
}
