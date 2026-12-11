import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, LifeBuoy, ListRestart, Plug } from "lucide-react";
import { ChangePasswordForm } from "@/components/dashboard/change-password-form";

export const metadata: Metadata = {
    title: "Pengaturan | PesanPro",
};

const otherPages = [
    { href: "/dashboard/integrations", label: "Integrasi", description: "Form masuk, webhook keluar, dan kunci API", icon: Plug },
    { href: "/dashboard/message-queue", label: "Antrian pesan", description: "Lihat pesan yang sedang atau gagal dikirim", icon: ListRestart },
    { href: "/dashboard/support", label: "Bantuan", description: "Cara menghubungi admin", icon: LifeBuoy },
];

// Halaman pengaturan milik setiap pengguna login. Konfigurasi sistem tinggal
// di /dashboard/settings yang dibungkus SuperadminOnly, supaya tenant tidak
// pernah bisa membuka setelan platform dari sini.
export default function SecurityPage() {
    return (
        <div className="space-y-8">
            <div>
                <h1 className="pp-page-title">Pengaturan</h1>
                <p className="mt-1 text-sm text-muted-foreground">Ganti password, lalu buka pengaturan lain dari sini.</p>
            </div>

            <ChangePasswordForm />

            <section aria-labelledby="halaman-lain">
                <h2 id="halaman-lain" className="pp-section-title">Halaman lain</h2>
                <ul className="mt-3 divide-y divide-[var(--pp-line)] rounded-md border border-[var(--pp-line)] bg-[var(--pp-white)]">
                    {otherPages.map(({ href, label, description, icon: Icon }) => (
                        <li key={href}>
                            <Link
                                href={href}
                                className="flex min-h-11 items-center gap-3 px-4 py-3 text-sm transition-colors hover:bg-[var(--pp-mint)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--pp-ink)]"
                            >
                                <Icon size={18} aria-hidden="true" className="flex-shrink-0 text-[var(--pp-ink)]" />
                                <span className="min-w-0 flex-1">
                                    <span className="block font-semibold">{label}</span>
                                    <span className="block text-muted-foreground">{description}</span>
                                </span>
                                <ChevronRight size={16} aria-hidden="true" className="flex-shrink-0 text-muted-foreground" />
                            </Link>
                        </li>
                    ))}
                </ul>
            </section>
        </div>
    );
}
