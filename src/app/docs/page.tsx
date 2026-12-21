import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { listGuides } from "@/lib/docs";
import { auth } from "@/lib/auth";
import { DocsBrowser } from "./docs-browser";
import { ContactBlock } from "@/components/contact-block";
import pkg from "../../../package.json";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
  // Judul tab ditambah nama aplikasi oleh template di layout utama.
  title: "Dokumentasi",
  description:
    "Panduan PesanPro untuk pemilik usaha dan developer: balasan otomatis, broadcast, katalog, API, dan webhook.",
};

export default async function DocsPage() {
  const session = await auth().catch(() => null);
  const isSuperadmin = session?.user?.role === "SUPERADMIN";
  const guides = await listGuides({ includeInternal: isSuperadmin });

  return (
    <div className="min-h-screen bg-[var(--pp-paper)] text-[var(--pp-ink)]">
      <header className="border-b border-[var(--pp-line)]">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link
            href="/"
            className="flex min-h-11 items-center gap-2 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--pp-ink)]"
          >
            <Image src="/brand/logo-icon.png" alt="" width={32} height={32} className="h-8 w-8" />
            PesanPro Docs
          </Link>
          <nav className="flex items-center gap-2 text-sm">
            <Link
              href="/"
              className="flex min-h-11 items-center px-2 text-[var(--pp-muted)] transition-colors hover:text-[var(--pp-ink)] focus-visible:outline-2 focus-visible:outline-[var(--pp-ink)]"
            >
              Beranda
            </Link>
            <Link
              href="/auth/login"
              className="flex min-h-11 items-center px-2 text-[var(--pp-muted)] transition-colors hover:text-[var(--pp-ink)] focus-visible:outline-2 focus-visible:outline-[var(--pp-ink)]"
            >
              Masuk
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6">
        <h1 className="font-[family-name:var(--font-display)] text-3xl font-extrabold tracking-tight">
          Panduan PesanPro
        </h1>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-[var(--pp-muted)]">
          Panduan untuk pemilik usaha dan developer. Semua contoh memakai fitur yang benar-benar ada di aplikasi.
        </p>

        <ContactBlock
          heading="Masih bingung? Tanya langsung"
          description="Belum ketemu jawabannya di panduan? Kirim pertanyaan lewat salah satu jalur ini."
          className="mt-8"
        />

        <div className="mt-8">
          {guides.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--pp-line)] bg-[var(--pp-white)] p-6 text-sm text-[var(--pp-muted)]">
              Panduan belum tersedia di server ini.
            </p>
          ) : (
            <DocsBrowser guides={guides} />
          )}
        </div>
      </main>

      <footer className="border-t border-[var(--pp-line)]">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-2 px-4 py-6 text-xs text-[var(--pp-muted)] sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>PesanPro v{pkg.version}</span>
          <Link href="/" className="underline-offset-2 hover:underline">
            Kembali ke beranda
          </Link>
        </div>
      </footer>
    </div>
  );
}
