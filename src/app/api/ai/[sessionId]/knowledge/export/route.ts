import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/api-auth";
import { exportAiKnowledgeCsv } from "@/lib/ai-config-service";
import { apiV1Exception, getRequestId } from "@/lib/api-v1";

type Context = { params: Promise<{ sessionId: string }> };

export async function GET(request: NextRequest, { params }: Context) {
  const requestId = getRequestId(request.headers);
  try {
    const user = await getAuthenticatedUser(request);
    if (!user) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });
    const csv = await exportAiKnowledgeCsv(user, (await params).sessionId);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="knowledge-${(await params).sessionId}.csv"`,
      },
    });
  } catch (error) { return apiV1Exception(requestId, error); }
}
