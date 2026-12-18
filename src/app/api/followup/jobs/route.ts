import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/api-auth";
import { apiV1Exception, getRequestId } from "@/lib/api-v1";
import { listFollowUpJobs } from "@/lib/followup";

export async function GET(request: NextRequest) {
  const requestId = getRequestId(request.headers);
  try {
    const user = await getAuthenticatedUser(request);
    if (!user) return NextResponse.json({ status: false, message: "Unauthorized" }, { status: 401 });
    return NextResponse.json({ status: true, data: await listFollowUpJobs(user) });
  } catch (error) {
    return apiV1Exception(requestId, error);
  }
}
