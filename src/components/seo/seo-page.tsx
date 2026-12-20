import Link from "next/link";
import { Button } from "@/components/ui/button";
import { SEO_FACTS_CHECKED_AT, SEO_PLANS, type SeoPage } from "@/lib/seo-pages";

/** Template bersama halaman publik SEO/GEO. Isi per halaman ada di seo-pages.ts. */
export function SeoPageView({ page }: { page: SeoPage }) {
  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: page.faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: { "@type": "Answer", text: faq.answer },
    })),
  };

  return (
    <div className="min-h-screen bg-[var(--pp-paper)] text-[var(--pp-ink)]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      <header className="border-b border-[var(--pp-line)]">
        <div className="mx-auto flex w-full max-w-4xl items-center justify-between px-4 py-4 sm:px-6">
          <Link href="/" className="text-lg font-extrabold tracking-tight">
            PesanPro
          </Link>
          <nav className="flex items-center gap-2 text-sm font-semibold">
            <Link href="/harga-wa-gateway" className="inline-flex min-h-11 items-center px-3 hover:underline">
              Harga
            </Link>
            <Link href="/docs" className="inline-flex min-h-11 items-center px-3 hover:underline">
              Panduan
            </Link>
            <Link href="/auth/register">
              <Button size="sm" className="min-h-11 rounded-md px-4">
                Coba gratis
              </Button>
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl px-4 pb-16 pt-10 sm:px-6 sm:pt-14">
        <p className="pp-eyebrow">PesanPro · WA gateway untuk UMKM</p>
        <h1 className="pp-page-title">{page.h1}</h1>
        <p className="mt-6 text-lg leading-relaxed">{page.answer}</p>

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link href="/auth/register">
            <Button size="lg" className="min-h-11 rounded-lg px-6 text-base">
              Daftar trial gratis 14 hari
            </Button>
          </Link>
          <Link href="/harga-wa-gateway">
            <Button variant="outline" size="lg" className="min-h-11 rounded-lg px-6 text-base">
              Lihat harga
            </Button>
          </Link>
        </div>
        <p className="mt-3 text-sm text-[var(--pp-muted)]">
          Trial berisi 500 pesan, tanpa kartu kredit. PesanPro adalah layanan unofficial, bukan
          dari Meta.
        </p>

        {page.sections.map((section) => (
          <section key={section.heading} className="mt-12">
            <h2 className="pp-section-title">{section.heading}</h2>
            {section.paragraphs.map((paragraph) => (
              <p key={paragraph.slice(0, 40)} className="mt-4 leading-relaxed text-[var(--pp-muted)]">
                {paragraph}
              </p>
            ))}
            {section.bullets ? (
              <ul className="mt-4 list-disc space-y-2 pl-6 leading-relaxed text-[var(--pp-muted)]">
                {section.bullets.map((bullet) => (
                  <li key={bullet.slice(0, 40)}>{bullet}</li>
                ))}
              </ul>
            ) : null}
          </section>
        ))}

        {page.steps ? (
          <section className="mt-12">
            <h2 className="pp-section-title">{page.steps.heading}</h2>
            <ol className="mt-4 list-decimal space-y-2 pl-6 leading-relaxed text-[var(--pp-muted)]">
              {page.steps.items.map((item) => (
                <li key={item.slice(0, 40)}>{item}</li>
              ))}
            </ol>
          </section>
        ) : null}

        {page.table ? (
          <section className="mt-12">
            <h2 className="pp-section-title">Perbandingan singkat</h2>
            <div className="mt-4 overflow-x-auto rounded-xl border border-[var(--pp-line)] bg-[var(--pp-white)]">
              <table className="w-full text-left text-sm">
                <caption className="px-4 py-3 text-left text-[var(--pp-muted)]">
                  {page.table.caption}
                </caption>
                <thead>
                  <tr className="border-y border-[var(--pp-line)]">
                    {page.table.head.map((head) => (
                      <th key={head} scope="col" className="px-4 py-3 font-bold">
                        {head}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {page.table.rows.map((row) => (
                    <tr key={row[0]} className="border-b border-[var(--pp-line)] last:border-0">
                      {row.map((cell, index) =>
                        index === 0 ? (
                          <th key={cell} scope="row" className="px-4 py-3 font-semibold">
                            {cell}
                          </th>
                        ) : (
                          <td key={cell} className="px-4 py-3 text-[var(--pp-muted)]">
                            {cell}
                          </td>
                        ),
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}

        <section className="mt-12">
          <h2 className="pp-section-title">Harga PesanPro</h2>
          <p className="mt-3 text-sm text-[var(--pp-muted)]">
            Fakta harga PesanPro dicek {SEO_FACTS_CHECKED_AT}.
          </p>
          <div className="mt-4 overflow-x-auto rounded-xl border border-[var(--pp-line)] bg-[var(--pp-white)]">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--pp-line)]">
                  <th scope="col" className="px-4 py-3 font-bold">Paket</th>
                  <th scope="col" className="px-4 py-3 font-bold">Harga</th>
                  <th scope="col" className="px-4 py-3 font-bold">Kuota pesan</th>
                  <th scope="col" className="px-4 py-3 font-bold">Perangkat</th>
                </tr>
              </thead>
              <tbody>
                {SEO_PLANS.map((plan) => (
                  <tr key={plan.name} className="border-b border-[var(--pp-line)] last:border-0">
                    <th scope="row" className="px-4 py-3 font-semibold">{plan.name}</th>
                    <td className="px-4 py-3">{plan.price}</td>
                    <td className="px-4 py-3 text-[var(--pp-muted)]">{plan.messages}</td>
                    <td className="px-4 py-3 text-[var(--pp-muted)]">{plan.devices}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4 leading-relaxed text-[var(--pp-muted)]">
            Fitur inti seperti broadcast, balasan otomatis kata kunci (bukan AI), jadwal kirim, API,
            dan webhook mengikuti paket yang aktif. Plugin WordPress dan integrasi lain perlu dipasang
            serta diuji. Retensi bawaan adalah 30 hari untuk isi pesan dan 24 jam untuk media; konfigurasi
            operator dan referensi workflow aktif dapat memperpanjang retensi.
          </p>
        </section>

        <section className="mt-12 rounded-xl border border-[var(--pp-line)] bg-[var(--pp-highlight)] px-6 py-5">
          <h2 className="pp-section-title">Jujur soal risiko</h2>
          <p className="mt-3 leading-relaxed">
            PesanPro adalah WA gateway unofficial, bukan layanan resmi Meta atau WhatsApp. Nomor
            bisa dibatasi atau diblokir, terutama kalau dipakai spam. Pakai nomor khusus usaha,
            kirim hanya ke orang yang setuju menerima pesan, dan jangan kirim ke nomor acak.
          </p>
        </section>

        <section className="mt-12">
          <h2 className="pp-section-title">Tanya jawab</h2>
          <div className="mt-4 space-y-3">
            {page.faqs.map((faq) => (
              <details
                key={faq.question}
                className="rounded-xl border border-[var(--pp-line)] bg-[var(--pp-white)] px-5 py-4"
              >
                <summary className="min-h-11 cursor-pointer font-semibold">{faq.question}</summary>
                <p className="mt-2 leading-relaxed text-[var(--pp-muted)]">{faq.answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="mt-12">
          <h2 className="pp-section-title">Baca juga</h2>
          <ul className="mt-4 space-y-2">
            {page.related.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="inline-flex min-h-11 items-center font-semibold underline decoration-[var(--pp-line)] underline-offset-4 hover:decoration-[var(--pp-ink)]">
                  {link.label}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/" className="inline-flex min-h-11 items-center font-semibold underline decoration-[var(--pp-line)] underline-offset-4 hover:decoration-[var(--pp-ink)]">
                Beranda PesanPro
              </Link>
            </li>
          </ul>
        </section>

        <section className="mt-12 rounded-xl border border-[var(--pp-line)] bg-[var(--pp-white)] px-6 py-6 text-center">
          <h2 className="pp-section-title">Coba dulu, bayar kalau cocok</h2>
          <p className="mx-auto mt-3 max-w-xl leading-relaxed text-[var(--pp-muted)]">
            Trial gratis 14 hari berisi 500 pesan. Hubungkan nomor khusus usaha lewat QR, kirim
            pesan pertama, lalu putuskan.
          </p>
          <Link href="/auth/register" className="mt-5 inline-block">
            <Button size="lg" className="min-h-11 rounded-lg px-6 text-base">
              Daftar trial gratis
            </Button>
          </Link>
        </section>
      </main>

      <footer className="border-t border-[var(--pp-line)]">
        <div className="mx-auto flex w-full max-w-4xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-6 text-sm text-[var(--pp-muted)] sm:px-6">
          <span>PesanPro, WA gateway unofficial untuk UMKM. Bukan layanan Meta.</span>
          <Link href="/privacy" className="inline-flex min-h-11 items-center hover:underline">Privasi</Link>
          <Link href="/terms" className="inline-flex min-h-11 items-center hover:underline">Ketentuan</Link>
          <Link href="/docs" className="inline-flex min-h-11 items-center hover:underline">Panduan</Link>
        </div>
      </footer>
    </div>
  );
}
