import { Prisma, SubscriptionStatus } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser, isAdmin } from "@/lib/api-auth";
import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/audit";
import { getClientIp } from "@/lib/rate-limit";
import { MessageJobError } from "@/lib/message-job-errors";
import { applyAdminSubscriptionInTransaction } from "@/lib/admin-subscription";

const updateSchema = z.object({
  planId: z.string().min(1),
  // TRIAL kembali ditawarkan, jadi admin juga boleh memberi trial manual.
  status: z.nativeEnum(SubscriptionStatus),
  endsAt: z.string().datetime().optional().nullable(),
  graceEndsAt: z.string().datetime().optional().nullable(),
  reason: z.string().trim().min(3).max(200),
});

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string }> },
) {
  const actor = await getAuthenticatedUser(request);
  if (!actor || !isAdmin(actor.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const parsed = updateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid subscription", details: parsed.error.flatten() }, { status: 400 });
  const { userId } = await params;
  const endsAt = parsed.data.endsAt ? new Date(parsed.data.endsAt) : null;
  const graceEndsAt = parsed.data.graceEndsAt ? new Date(parsed.data.graceEndsAt) : null;
  if (endsAt && endsAt <= new Date()) {
    return NextResponse.json({ error: "Subscription end must be in the future" }, { status: 400 });
  }
  if (graceEndsAt && (!endsAt || graceEndsAt <= endsAt)) {
    return NextResponse.json({ error: "Grace period must end after the subscription" }, { status: 400 });
  }

  try {
    const subscription = await prisma.$transaction(async (tx) => {
      return applyAdminSubscriptionInTransaction(tx, {
        userId,
        planId: parsed.data.planId,
        status: parsed.data.status,
        endsAt,
        graceEndsAt,
        reason: parsed.data.reason,
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    await recordAudit({
      userId: actor.id,
      userEmail: actor.email,
      action: "subscription.update",
      resource: "subscription",
      resourceId: subscription.id,
      ip: getClientIp(request.headers),
      userAgent: request.headers.get("user-agent"),
      meta: { targetUserId: userId, planId: parsed.data.planId, status: parsed.data.status, reason: parsed.data.reason },
    });
    return NextResponse.json({ data: subscription });
  } catch (error) {
    if (error instanceof MessageJobError && error.code === "USER_NOT_FOUND") {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }
    if (error instanceof MessageJobError && error.code === "PLAN_NOT_FOUND") {
      return NextResponse.json({ error: "Plan was not found or is inactive" }, { status: 404 });
    }
    throw error;
  }
}
