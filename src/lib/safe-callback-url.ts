/**
 * Tujuan sesudah login hanya boleh path internal PesanPro.
 *
 * Nilai callbackUrl datang dari query string, jadi bisa diisi siapa pun
 * yang membuat link login. Tanpa pemeriksaan ini, link seperti
 * /auth/login?callbackUrl=https://situs-jahat.example akan melempar user
 * yang baru login ke situs luar (open redirect, issue #31).
 */
export function safeCallbackUrl(
  value: string | null | undefined,
  fallback = "/dashboard",
): string {
  if (!value) return fallback;
  const trimmed = value.trim();
  // Hanya path absolut internal: mulai satu "/", bukan "//" (protocol-relative)
  // dan tanpa backslash yang bisa ditafsirkan browser sebagai pemisah host.
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return fallback;
  }
  try {
    const url = new URL(trimmed, "https://pesanpro.invalid");
    if (url.origin !== "https://pesanpro.invalid") return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}
