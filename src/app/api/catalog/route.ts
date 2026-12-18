import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/api-auth";
import { apiV1Exception, getRequestId } from "@/lib/api-v1";
import { getOrCreateCatalogSettings, listCatalogOrders, listCatalogProducts } from "@/lib/catalog";

export async function GET(request: NextRequest) {
  const requestId = getRequestId(request.headers);
  try {
    const user = await getAuthenticatedUser(request);
    if (!user) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });
    const [settings, catalog, orders] = await Promise.all([
      getOrCreateCatalogSettings(user),
      listCatalogProducts(user),
      listCatalogOrders(user),
    ]);
    return NextResponse.json({ status: true, data: { settings, ...catalog, orders } });
  } catch (error) {
    return apiV1Exception(requestId, error);
  }
}
