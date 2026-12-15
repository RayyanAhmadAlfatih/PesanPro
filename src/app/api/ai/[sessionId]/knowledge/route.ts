import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/api-auth";
import { createAiKnowledge, listAiKnowledge, parseAiKnowledgeBody } from "@/lib/ai-config-service";
import { apiV1Exception, getRequestId } from "@/lib/api-v1";

type Context = { params: Promise<{ sessionId: string }> };

export async function GET(request: NextRequest, { params }: Context) {
  const requestId = getRequestId(request.headers);
  try {
    const user = await getAuthenticatedUser(request);
    if (!user) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });
    const query = request.nextUrl.searchParams;
    const data = await listAiKnowledge(user, (await params).sessionId, {
      search: query.get("search") ?? undefined,
      category: query.get("category") ?? undefined,
      enabledOnly: query.get("enabledOnly") === "true",
    });
    return NextResponse.json({ status: true, message: "Knowledge entries retrieved successfully", data });
  } catch (error) { return apiV1Exception(requestId, error); }
}

export async function POST(request: NextRequest, { params }: Context) {
  const requestId = getRequestId(request.headers);
  try {
    const user = await getAuthenticatedUser(request);
    if (!user) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });
    const input = parseAiKnowledgeBody(await request.json());
    const data = await createAiKnowledge(user, (await params).sessionId, input);
    return NextResponse.json({ status: true, message: "Knowledge entry created successfully", data }, { status: 201 });
  } catch (error) { return apiV1Exception(requestId, error); }
}
