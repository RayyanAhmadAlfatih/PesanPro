import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/api-auth";
import { apiV1Exception, getRequestId } from "@/lib/api-v1";
import { createCatalogProduct } from "@/lib/catalog";

export async function POST(request: NextRequest) {
  const requestId = getRequestId(request.headers);
  try {
    const user = await getAuthenticatedUser(request);
    if (!user) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });
    const product = await createCatalogProduct(user, await request.json());
    return NextResponse.json({ status: true, data: product }, { status: 201 });
  } catch (error) {
    return apiV1Exception(requestId, error);
  }
}
