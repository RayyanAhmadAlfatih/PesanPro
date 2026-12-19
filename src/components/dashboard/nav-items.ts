import {
    BadgeDollarSign,
    Bell,
    BellRing,
    CalendarClock,
    CreditCard,
    LayoutDashboard,
    LifeBuoy,
    ListRestart,
    Megaphone,
    MessageCircleReply,
    MessagesSquare,
    Plug,
    ShoppingBag,
    QrCode,
    Settings,
    Users,
} from "lucide-react";

/**
 * Satu daftar menu untuk sidebar desktop dan menu mobile (#83).
 * Sebelumnya daftar ini disalin di dua file, jadi menu bisa muncul di
 * satu tempat tapi hilang di tempat lain. Integrasi dan Antrian pesan
 * tinggal di grup Pengiriman yang selalu terlihat, bukan lagi ngumpet
 * di Pengaturan > Halaman lain. Bantuan dipisah sebagai menu tetap di
 * bawah sidebar supaya selalu ketemu.
 */

export interface NavItem {
    href: string;
    label: string;
    icon: React.ElementType;
    external?: boolean;
}

export interface NavGroup {
    label: string;
    items: NavItem[];
}

export const navGroups: NavGroup[] = [
    {
        label: "Utama",
        items: [
            { href: "/dashboard", label: "Ringkasan", icon: LayoutDashboard },
            { href: "/dashboard/sessions", label: "Perangkat & QR", icon: QrCode },
        ],
    },
    {
        label: "Pengiriman",
        items: [
            { href: "/dashboard/broadcast", label: "Kirim Massal", icon: Megaphone },
            { href: "/dashboard/autoreply", label: "Balasan Otomatis", icon: MessageCircleReply },
            { href: "/dashboard/scheduler", label: "Jadwal Kirim", icon: CalendarClock },
            { href: "/dashboard/message-queue", label: "Antrian Pesan", icon: ListRestart },
            { href: "/dashboard/integrations", label: "Integrasi", icon: Plug },
            { href: "/dashboard/catalog", label: "Katalog", icon: ShoppingBag },
            { href: "/dashboard/followup", label: "Follow-up", icon: MessagesSquare },
        ],
    },
    {
        label: "Akun",
        items: [
            { href: "/dashboard/billing", label: "Tagihan", icon: CreditCard },
            { href: "/dashboard/security", label: "Pengaturan", icon: Settings },
        ],
    },
    {
        label: "Operasi",
        items: [
            { href: "/dashboard/users", label: "Pengguna", icon: Users },
            { href: "/dashboard/superadmin", label: "SuperAdmin", icon: BadgeDollarSign },
            { href: "/dashboard/settings", label: "Pengaturan aplikasi", icon: Settings },
            { href: "/dashboard/notifications", label: "Kirim Pengumuman", icon: Bell },
            { href: "/dashboard/announcements", label: "Pengumuman Pop-up", icon: BellRing },
        ],
    },
];

/** Menu tetap di bawah sidebar/menu mobile, di luar grup yang bisa dilipat. */
export const helpNavItem: NavItem = {
    href: "/dashboard/support",
    label: "Bantuan",
    icon: LifeBuoy,
};
