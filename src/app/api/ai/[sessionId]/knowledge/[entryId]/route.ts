import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/api-auth";
import { deleteAiKnowledge, updateAiKnowledge } from "@/lib/ai-config-service";
import { apiV1Exception, getRequestId } from "@/lib/api-v1";

type Context = { params: Promise<{ sessionId: string; entryId: string }> };

export async function PATCH(request: NextRequest, { params }: Context) {
  const requestId = getRequestId(request.headers);
  try {
    const user = await getAuthenticatedUser(request);
    if (!user) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });
    const context = await params;
    const data = await updateAiKnowledge(user, context.sessionId, context.entryId, await request.json());
    return NextResponse.json({ status: true, message: "Knowledge entry updated successfully", data });
  } catch (error) { return apiV1Exception(requestId, error); }
}

export async function DELETE(request: NextRequest, { params }: Context) {
  const requestId = getRequestId(request.headers);
  try {
    const user = await getAuthenticatedUser(request);
    if (!user) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });
    const context = await params;
    const data = await deleteAiKnowledge(user, context.sessionId, context.entryId);
    return NextResponse.json({ status: true, message: "Knowledge entry deleted successfully", data });
  } catch (error) { return apiV1Exception(requestId, error); }
}
