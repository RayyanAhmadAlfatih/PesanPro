import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/api-auth";
import { apiV1Exception, getRequestId } from "@/lib/api-v1";
import { getAiConfig, parseAiConfigBody, upsertAiConfig } from "@/lib/ai-config-service";

type Context = { params: Promise<{ sessionId: string }> };

export async function GET(request: NextRequest, { params }: Context) {
  const requestId = getRequestId(request.headers);
  try {
    const user = await getAuthenticatedUser(request);
    if (!user) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });
    const data = await getAiConfig(user, (await params).sessionId);
    return NextResponse.json({ status: true, message: "AI configuration retrieved successfully", data });
  } catch (error) { return apiV1Exception(requestId, error); }
}

export async function PUT(request: NextRequest, { params }: Context) {
  const requestId = getRequestId(request.headers);
  try {
    const user = await getAuthenticatedUser(request);
    if (!user) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });
    const input = parseAiConfigBody(await request.json());
    const data = await upsertAiConfig(user, (await params).sessionId, input);
    return NextResponse.json({ status: true, message: "AI configuration saved successfully", data });
  } catch (error) { return apiV1Exception(requestId, error); }
}
