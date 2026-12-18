import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/api-auth";
import { apiV1Exception, getRequestId } from "@/lib/api-v1";
import { cancelCatalogOrder, confirmCatalogOrder } from "@/lib/catalog";

type Context = { params: Promise<{ id: string }> };
const actionSchema = z.object({ action: z.enum(["confirm", "cancel"]) });

export async function PATCH(request: NextRequest, { params }: Context) {
  const requestId = getRequestId(request.headers);
  try {
    const user = await getAuthenticatedUser(request);
    if (!user) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });
    const { action } = actionSchema.parse(await request.json());
    const orderId = (await params).id;
    const order = action === "confirm"
      ? await confirmCatalogOrder(user, orderId)
      : await cancelCatalogOrder(user, orderId);
    return NextResponse.json({ status: true, data: order });
  } catch (error) {
    return apiV1Exception(requestId, error);
  }
}
