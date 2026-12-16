import { MetadataRoute } from "next";
import { listGuides } from "@/lib/docs";
import { SEO_PAGES } from "@/lib/seo-pages";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
    // Only generate sitemap if indexing is allowed
    if (process.env.NEXT_PUBLIC_ALLOW_INDEXING !== "true") {
        return [];
    }

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://pesanpro.kingofcoding.my.id";
    const now = new Date();

    // Panduan publik saja: listGuides tanpa includeInternal menyembunyikan
    // panduan internal superadmin (09-/10-) dari sitemap juga.
    let guideUrls: MetadataRoute.Sitemap = [];
    try {
        const guides = await listGuides();
        guideUrls = guides.map((guide) => ({
            url: `${baseUrl}/docs/${guide.slug}`,
            lastModified: now,
            changeFrequency: "monthly" as const,
            priority: 0.6,
        }));
    } catch {
        guideUrls = [];
    }

    return [
        {
            url: baseUrl,
            lastModified: now,
            changeFrequency: "monthly",
            priority: 1,
        },
        ...SEO_PAGES.map((page) => ({
            url: `${baseUrl}/${page.slug}`,
            lastModified: now,
            changeFrequency: "monthly" as const,
            priority: 0.8,
        })),
        {
            url: `${baseUrl}/docs`,
            lastModified: now,
            changeFrequency: "monthly",
            priority: 0.7,
        },
        ...guideUrls,
        {
            url: `${baseUrl}/privacy`,
            lastModified: now,
            changeFrequency: "monthly",
            priority: 0.3,
        },
        {
            url: `${baseUrl}/terms`,
            lastModified: now,
            changeFrequency: "monthly",
            priority: 0.3,
        },
    ];
}
