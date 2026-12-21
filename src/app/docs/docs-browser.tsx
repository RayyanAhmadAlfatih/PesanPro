"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, Search, X } from "lucide-react";
import {
  groupGuides,
  guideDisplayTitle,
  searchGuides,
  type GuideListItem,
} from "@/lib/docs-groups";

export function DocsBrowser({ guides }: { guides: GuideListItem[] }) {
  const [query, setQuery] = useState("");
  const groups = useMemo(() => groupGuides(searchGuides(guides, query)), [guides, query]);
  const found = groups.reduce((total, group) => total + group.guides.length, 0);

  return (
    <div>
      <div className="relative max-w-xl">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-[var(--pp-muted)]"
          aria-hidden="true"
        />
        <label htmlFor="docs-search" className="sr-only">
          Cari panduan
        </label>
        <input
          id="docs-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Cari panduan, contoh: katalog, QR, tagihan"
          className="min-h-11 w-full rounded-md border border-[var(--pp-line)] bg-[var(--pp-white)] py-2 pl-10 pr-11 text-base text-[var(--pp-ink)] placeholder:text-[var(--pp-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--pp-ink)]"
        />
        {query ? (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label="Hapus pencarian"
            className="absolute right-1 top-1/2 flex min-h-11 min-w-11 -translate-y-1/2 items-center justify-center rounded-md text-[var(--pp-muted)] hover:text-[var(--pp-ink)] focus-visible:outline-2 focus-visible:outline-[var(--pp-ink)]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <p className="mt-3 text-sm text-[var(--pp-muted)]" role="status">
        {query
          ? found > 0
            ? `${found} panduan cocok dengan "${query}".`
            : `Tidak ada panduan yang cocok dengan "${query}". Coba kata lain, contoh: katalog atau tagihan.`
          : "Baru pertama kali? Mulai dari kelompok Baru mulai."}
      </p>

      {groups.map((group) => (
        <section key={group.id} className="mt-10" aria-labelledby={`docs-group-${group.id}`}>
          <h2
            id={`docs-group-${group.id}`}
            className="font-[family-name:var(--font-display)] text-xl font-extrabold tracking-tight text-[var(--pp-ink)]"
          >
            {group.label}
          </h2>
          <p className="mt-1 text-sm text-[var(--pp-muted)]">{group.description}</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {group.guides.map((guide) => (
              <Link
                key={guide.slug}
                href={`/docs/${guide.slug}`}
                className="group flex h-full flex-col rounded-xl border border-[var(--pp-line)] bg-[var(--pp-white)] p-5 transition-colors hover:border-[var(--pp-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--pp-ink)]"
              >
                <span className="text-base font-semibold text-[var(--pp-ink)]">
                  {guideDisplayTitle(guide.title)}
                </span>
                {guide.summary ? (
                  <span className="mt-2 text-sm leading-relaxed text-[var(--pp-muted)]">{guide.summary}</span>
                ) : null}
                <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-[var(--pp-ink)]">
                  Baca panduan
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </span>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
