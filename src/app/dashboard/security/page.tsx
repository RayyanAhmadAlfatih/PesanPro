import type { Metadata } from "next";
import { ChangePasswordForm } from "@/components/dashboard/change-password-form";

export const metadata: Metadata = {
    title: "Pengaturan | PesanPro",
};

// Halaman pengaturan milik setiap pengguna login. Konfigurasi sistem tinggal
// di /dashboard/settings yang dibungkus SuperadminOnly, supaya tenant tidak
// pernah bisa membuka setelan platform dari sini. Integrasi, Antrian Pesan,
// dan Bantuan sekarang menu sidebar sendiri (#83), tidak lagi ngumpet di sini.
export default function SecurityPage() {
    return (
        <div className="space-y-8">
            <div>
                <h1 className="pp-page-title">Pengaturan</h1>
                <p className="mt-1 text-sm text-muted-foreground">Ganti kata sandi akun Anda.</p>
            </div>

            <ChangePasswordForm />
        </div>
    );
}
