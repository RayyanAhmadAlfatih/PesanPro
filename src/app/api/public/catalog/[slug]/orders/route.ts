import { NextRequest, NextResponse } from "next/server";
import { apiV1Exception, getRequestId } from "@/lib/api-v1";
import { createPublicCatalogOrder } from "@/lib/catalog";
import { checkPersistentRateLimit, getClientIp, rateLimitHeaders } from "@/lib/rate-limit";

type Context = { params: Promise<{ slug: string }> };

/**
 * Order dari halaman katalog publik, tanpa akun pelanggan.
 * Dua lapis batas: per alamat IP dan per katalog, supaya satu orang tidak
 * bisa menahan stok usaha orang berkali-kali.
 */
export async function POST(request: NextRequest, { params }: Context) {
  const requestId = getRequestId(request.headers);
  try {
    const slug = (await params).slug;
    const ip = getClientIp(request.headers);
    const perIp = await checkPersistentRateLimit(`catalog-order-ip:${ip}`, 10, 60 * 60 * 1000);
    if (!perIp.success) {
      return NextResponse.json(
        { status: false, error: "Terlalu banyak order. Coba lagi nanti.", code: "RATE_LIMITED" },
        { status: 429, headers: rateLimitHeaders(perIp, 10) },
      );
    }
    const perCatalog = await checkPersistentRateLimit(`catalog-order-shop:${slug}`, 120, 60 * 60 * 1000);
    if (!perCatalog.success) {
      return NextResponse.json(
        { status: false, error: "Katalog ini sedang ramai. Coba lagi nanti.", code: "RATE_LIMITED" },
        { status: 429, headers: rateLimitHeaders(perCatalog, 120) },
      );
    }
    const result = await createPublicCatalogOrder(slug, await request.json());
    return NextResponse.json({ status: true, data: result }, { status: result.duplicate ? 200 : 201 });
  } catch (error) {
    return apiV1Exception(requestId, error);
  }
}
