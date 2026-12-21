export type GuideListItem = {
  slug: string;
  title: string;
  summary: string;
};

export type GuideGroup = {
  id: string;
  label: string;
  description: string;
  guides: GuideListItem[];
};

// Urutan kelompok mengikuti urutan orang belajar memakai PesanPro:
// mulai dulu, lalu jualan, tagihan, developer, dan terakhir masalah.
// Nomor di awal slug hanya penanda file; urutan tampil diatur di sini.
const GROUP_DEFINITIONS: Array<Omit<GuideGroup, "guides"> & { prefixes: string[] }> = [
  {
    id: "baru-mulai",
    label: "Baru mulai",
    description: "Daftar, sambungkan nomor WhatsApp, dan amankan akun.",
    prefixes: ["01-", "16-", "17-"],
  },
  {
    id: "jualan",
    label: "Jualan lewat WhatsApp",
    description: "Balas chat, kirim promo, jadwalkan pesan, dan terima order dari katalog.",
    prefixes: ["03-", "02-", "14-", "18-", "19-", "12-", "04-"],
  },
  {
    id: "tagihan",
    label: "Tagihan & paket",
    description: "Bayar paket dan pakai promo atau voucher.",
    prefixes: ["15-", "13-"],
  },
  {
    id: "developer",
    label: "Untuk developer",
    description: "API, webhook, dan integrasi dari website atau form lain.",
    prefixes: ["05-", "06-", "07-", "11-"],
  },
  {
    id: "masalah",
    label: "Kalau ada masalah",
    description: "Jawaban untuk kendala yang paling sering muncul.",
    prefixes: ["08-"],
  },
  {
    id: "internal",
    label: "Internal operator",
    description: "Hanya tampil untuk superadmin.",
    prefixes: ["09-", "10-"],
  },
];

const FALLBACK_GROUP: Omit<GuideGroup, "guides"> = {
  id: "lainnya",
  label: "Panduan lain",
  description: "Panduan yang belum masuk kelompok di atas.",
};

/** Judul kartu tanpa nomor urut file di depannya. */
export function guideDisplayTitle(title: string) {
  return title.replace(/^\d{2}\s*[—-]\s*/, "").trim();
}

export function groupGuides(guides: GuideListItem[]): GuideGroup[] {
  const assigned = new Set<string>();
  const groups: GuideGroup[] = [];

  for (const definition of GROUP_DEFINITIONS) {
    const members: GuideListItem[] = [];
    for (const prefix of definition.prefixes) {
      for (const guide of guides) {
        if (guide.slug.startsWith(prefix) && !assigned.has(guide.slug)) {
          assigned.add(guide.slug);
          members.push(guide);
        }
      }
    }
    if (members.length > 0) {
      groups.push({
        id: definition.id,
        label: definition.label,
        description: definition.description,
        guides: members,
      });
    }
  }

  const rest = guides.filter((guide) => !assigned.has(guide.slug));
  if (rest.length > 0) {
    groups.push({ ...FALLBACK_GROUP, guides: rest });
  }
  return groups;
}

/** Saring panduan dari kata yang diketik: judul, ringkasan, dan alamat panduan. */
export function searchGuides(guides: GuideListItem[], query: string): GuideListItem[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return guides;
  return guides.filter((guide) => {
    const haystack = `${guideDisplayTitle(guide.title)} ${guide.summary} ${guide.slug.replace(/-/g, " ")}`.toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
}
