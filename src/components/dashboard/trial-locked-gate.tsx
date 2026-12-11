"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";

// Halaman yang tetap boleh dibuka saat akun terkunci. Tagihan untuk membayar,
// Pengaturan untuk mengganti password, Bantuan untuk menghubungi admin.
const OPEN_PATHS = ["/dashboard/billing", "/dashboard/security", "/dashboard/support"];

export function TrialLockedGate({
  locked,
  denied,
  children,
}: {
  locked: boolean;
  denied: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  if (!locked) return <>{children}</>;
  if (OPEN_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`))) return <>{children}</>;

  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="w-full max-w-xl rounded-lg border border-[var(--pp-line)] bg-[var(--pp-white)] p-6 sm:p-8">
        <span className="inline-flex size-11 items-center justify-center rounded-md border border-[var(--pp-ink)] bg-[var(--pp-highlight)]">
          <Lock size={20} aria-hidden="true" className="text-[var(--pp-ink)]" />
        </span>
        <h1 className="mt-4 font-[family-name:var(--font-display)] text-2xl font-extrabold tracking-tight">
          {denied ? "Trial tidak bisa dipakai" : "Masa coba sudah selesai"}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {denied
            ? "Nomor WhatsApp yang kamu pasang sudah pernah memakai trial. Satu nomor hanya boleh mencoba sekali. Datamu tetap tersimpan."
            : "Akun ini terkunci karena masa coba berakhir. Datamu tetap tersimpan, dan semua kembali aktif begitu pembayaran masuk."}
        </p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          <Button asChild className="min-h-11">
            <Link href="/dashboard/billing">Pilih paket di Tagihan</Link>
          </Button>
          <Button asChild variant="outline" className="min-h-11">
            <Link href="/dashboard/support">Hubungi bantuan</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
