import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/api-auth";
import { apiV1Exception, getRequestId } from "@/lib/api-v1";
import { deleteCatalogProduct, updateCatalogProduct } from "@/lib/catalog";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, { params }: Context) {
  const requestId = getRequestId(request.headers);
  try {
    const user = await getAuthenticatedUser(request);
    if (!user) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });
    const product = await updateCatalogProduct(user, (await params).id, await request.json());
    return NextResponse.json({ status: true, data: product });
  } catch (error) {
    return apiV1Exception(requestId, error);
  }
}

export async function DELETE(request: NextRequest, { params }: Context) {
  const requestId = getRequestId(request.headers);
  try {
    const user = await getAuthenticatedUser(request);
    if (!user) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });
    const result = await deleteCatalogProduct(user, (await params).id);
    return NextResponse.json({ status: true, data: result });
  } catch (error) {
    return apiV1Exception(requestId, error);
  }
}
