import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { marked } from "marked";

const GUIDES_DIR = path.join(process.cwd(), "docs", "panduan");

export type GuideSummary = {
  slug: string;
  title: string;
  summary: string;
};

function firstParagraph(markdown: string) {
  const lines = markdown.split("\n");
  const start = lines.findIndex((line) => line.startsWith("# "));
  for (let index = start + 1; index < lines.length; index += 1) {
    const line = lines[index].trim();
    if (!line) continue;
    if (line.startsWith("#") || line.startsWith(">") || line.startsWith("|") || line.startsWith("-") || line.startsWith("```")) {
      continue;
    }
    return line.replace(/\*\*/g, "").slice(0, 180);
  }
  return "";
}

export function isGuideSlug(slug: string) {
  return /^\d{2}-[a-z0-9-]+$/.test(slug);
}

/**
 * Internal guides are operator/business documentation. They stay in the
 * repository but are hidden from the public docs list and unreadable there
 * unless the viewer is a superadmin. `09-` carries internal margin and pricing
 * strategy: it must never be reachable without a superadmin session.
 */
const INTERNAL_GUIDE_PREFIXES = ["09-", "10-"];

export function isInternalGuideSlug(slug: string) {
  return INTERNAL_GUIDE_PREFIXES.some((prefix) => slug.startsWith(prefix));
}

export async function listGuides(options: { includeInternal?: boolean } = {}): Promise<GuideSummary[]> {
  const entries = await readdir(GUIDES_DIR, { withFileTypes: true });
  const files = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".md") && entry.name !== "README.md")
    .map((entry) => entry.name)
    .sort();

  const visible = files.filter((file) => options.includeInternal || !isInternalGuideSlug(file.replace(/\.md$/, "")));
  return Promise.all(visible.map(async (file) => {
    const markdown = await readFile(path.join(GUIDES_DIR, file), "utf8");
    const title = markdown.split("\n").find((line) => line.startsWith("# "))?.replace(/^#\s+/, "") ?? file;
    return {
      slug: file.replace(/\.md$/, ""),
      title,
      summary: firstParagraph(markdown),
    };
  }));
}

function rewriteMarkdownLinks(html: string) {
  return html.replace(/href="([^"]+)"/g, (match, href: string) => {
    if (/^(https?:|mailto:|#)/i.test(href)) return match;
    const [rawPath, hash] = href.split("#");
    if (!rawPath.toLowerCase().endsWith(".md")) return match;
    const base = rawPath.split("/").pop()?.replace(/\.md$/i, "") ?? "";
    if (base.toLowerCase() === "readme") return `href="/docs${hash ? `#${hash}` : ""}"`;
    return `href="/docs/${base}${hash ? `#${hash}` : ""}"`;
  });
}

export async function readGuide(slug: string, options: { includeInternal?: boolean } = {}): Promise<{ title: string; html: string } | null> {
  if (!isGuideSlug(slug)) return null;
  if (isInternalGuideSlug(slug) && !options.includeInternal) return null;
  try {
    const markdown = await readFile(path.join(GUIDES_DIR, `${slug}.md`), "utf8");
    const rawTitle = markdown.split("\n").find((line) => line.startsWith("# "))?.replace(/^#\s+/, "") ?? slug;
    // File-order numbers ("18 — Katalog") are for the repo, not the reader:
    // the docs index cards already hide them, so the article and tab do too.
    const title = rawTitle.replace(/^\d{2}\s*[—-]\s*/, "").trim();
    const html = rewriteMarkdownLinks(await marked.parse(markdown, { gfm: true }))
      .replace(/<h1>\d{2}\s*[—-]\s*/, "<h1>");
    return { title, html };
  } catch {
    return null;
  }
}
