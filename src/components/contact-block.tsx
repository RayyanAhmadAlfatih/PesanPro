// Blok kontak publik PesanPro. Satu sumber untuk footer landing, indeks
// dokumentasi, dan bawah tiap panduan, supaya alamatnya tidak beda-beda
// antar halaman. Tidak ada janji jam balas di sini.

const CONTACTS = [
  {
    label: "DM Threads",
    handle: "@digitoolslab",
    href: "https://www.threads.net/@digitoolslab",
    external: true,
  },
  {
    label: "DM Instagram",
    handle: "@digitoolslab",
    href: "https://www.instagram.com/digitoolslab",
    external: true,
  },
  {
    label: "Telegram",
    handle: "@rayyanalfatih2709",
    href: "https://t.me/rayyanalfatih2709",
    external: true,
  },
  {
    label: "Email",
    handle: "pesanpro@kingofcoding.my.id",
    href: "mailto:pesanpro@kingofcoding.my.id",
    external: false,
  },
] as const;

export function ContactBlock({
  id,
  heading = "Hubungi kami",
  description = "Mau tanya dulu sebelum daftar? Kirim pesan lewat salah satu jalur ini.",
  className = "",
}: {
  id?: string;
  heading?: string;
  description?: string;
  className?: string;
}) {
  return (
    <section
      id={id}
      aria-label={heading}
      className={`scroll-mt-24 rounded-xl border border-[var(--pp-line)] bg-[var(--pp-white)] p-5 text-[var(--pp-ink)] sm:p-6 ${className}`}
    >
      <h2 className="font-[family-name:var(--font-display)] text-lg font-bold tracking-tight">
        {heading}
      </h2>
      <p className="mt-1.5 text-sm leading-relaxed text-[var(--pp-muted)]">{description}</p>
      <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
        {CONTACTS.map((contact) => (
          <li key={contact.label}>
            <a
              href={contact.href}
              {...(contact.external ? { target: "_blank", rel: "noreferrer" } : {})}
              className="flex min-h-11 flex-wrap items-center gap-x-2 gap-y-0.5 rounded-md border border-[var(--pp-line)] bg-[var(--pp-paper)] px-4 py-2.5 text-sm transition-colors hover:border-[var(--pp-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--pp-ink)]"
            >
              <span className="font-semibold">{contact.label}</span>
              <span className="break-all text-[var(--pp-muted)]">{contact.handle}</span>
            </a>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm leading-relaxed text-[var(--pp-muted)]">
        Admin tidak pernah meminta kata sandi, kode OTP, QR, atau kode pairing. Kalau ada yang
        meminta itu atas nama PesanPro, jangan diberikan.
      </p>
    </section>
  );
}
