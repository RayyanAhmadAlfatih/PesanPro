import { NextResponse, NextRequest } from "next/server";
import { waManager } from "@/modules/whatsapp/manager";
import { getAuthenticatedUser, canAccessSession } from "@/lib/api-auth";
import { normalizeRecipient } from "@/lib/message-recipient";
import { fireSentWebhook } from "@/lib/webhook";
import { runWithMessageQuota } from "@/lib/message-quota";
import { commercialErrorResponse } from "@/lib/commercial-errors";
import { logger } from "@/lib/logger";

// POST: Send location message
export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ sessionId: string; jid: string }> }
) {
    try {
        const { sessionId, jid: rawJid } = await params;
        // Same normalization as the queue-based /send endpoint.
        const jid = normalizeRecipient(decodeURIComponent(rawJid));

        const user = await getAuthenticatedUser(request);
        if (!user) {
            return NextResponse.json({ status: false, message: "Unauthorized", error: "Unauthorized" }, { status: 401 });
        }

        const body = await request.json();
        const { latitude, longitude, name, address } = body;

        if (latitude === undefined || longitude === undefined) {
            return NextResponse.json({ status: false, message: "latitude and longitude are required", error: "latitude and longitude are required" }, { status: 400 });
        }

        // Validate latitude and longitude ranges
        if (latitude < -90 || latitude > 90) {
            return NextResponse.json({ status: false, message: "Latitude must be between -90 and 90", error: "Latitude must be between -90 and 90" }, { status: 400 });
        }

        if (longitude < -180 || longitude > 180) {
            return NextResponse.json({ status: false, message: "Longitude must be between -180 and 180", error: "Longitude must be between -180 and 180" }, { status: 400 });
        }

        // Check if user can access this session
        const canAccess = await canAccessSession(user.id, user.role, sessionId);
        if (!canAccess) {
            return NextResponse.json({ status: false, message: "Forbidden - Cannot access this session", error: "Forbidden - Cannot access this session" }, { status: 403 });
        }

        const instance = waManager.getInstance(sessionId);
        if (!instance?.socket) {
            return NextResponse.json({ status: false, message: "Session not ready", error: "Session not ready" }, { status: 503 });
        }
        const socket = instance.socket;

        // Send location message
        const sendResult = await runWithMessageQuota({ userId: user.id, sessionId, endpoint: "message.location" }, () => socket.sendMessage(jid, {
            location: {
                degreesLatitude: latitude,
                degreesLongitude: longitude,
                name: name || undefined,
                address: address || undefined
            }
        }));

        // Fire webhook for sent message (non-blocking)
        fireSentWebhook(sessionId, jid, { type: 'location', text: name || address || `${latitude},${longitude}` }, sendResult).catch(() => {});

        return NextResponse.json({ status: true, message: "Operation successful" });

    } catch (error) {
        const commercialError = commercialErrorResponse(error);
        if (commercialError) return commercialError;
        logger.error("API", "Send location error:", error);
        return NextResponse.json({ status: false, message: "Failed to send location", error: "Failed to send location" }, { status: 500 });
    }
}
