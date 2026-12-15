import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/api-auth";
import { importAiKnowledgeCsv } from "@/lib/ai-config-service";
import { apiV1Exception, getRequestId } from "@/lib/api-v1";

type Context = { params: Promise<{ sessionId: string }> };

// Body JSON { "csv": "category,question,..." } — dashboard mengirim isi file
// sebagai teks, jadi server tidak perlu menyimpan unggahan sementara.
export async function POST(request: NextRequest, { params }: Context) {
  const requestId = getRequestId(request.headers);
  try {
    const user = await getAuthenticatedUser(request);
    if (!user) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });
    const body = await request.json();
    const csv = typeof body === "object" && body !== null && typeof (body as Record<string, unknown>).csv === "string"
      ? (body as { csv: string }).csv
      : null;
    if (csv === null) {
      return NextResponse.json({ status: false, message: "csv field is required" }, { status: 422 });
    }
    const data = await importAiKnowledgeCsv(user, (await params).sessionId, csv);
    return NextResponse.json({ status: true, message: "CSV import finished", data });
  } catch (error) { return apiV1Exception(requestId, error); }
}
