import { NextResponse, NextRequest } from "next/server";
import { getAuthenticatedUser } from "@/lib/api-auth";
import { requireIdempotencyKey } from "@/lib/api-v1";
import { normalizeRecipient } from "@/lib/message-recipient";
import { enqueueMessage } from "@/lib/message-job-service";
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

        // Location is persisted with its coordinates and sent by the worker.
        await enqueueMessage({
            actor: { id: user.id, role: user.role, ownerId: user.ownerId, apiKeyId: user.apiKeyId },
            operation: "message.location",
            idempotencyKey: requireIdempotencyKey(request.headers),
            sessionPublicId: sessionId,
            recipient: jid,
            type: "LOCATION",
            location: {
                degreesLatitude: latitude,
                degreesLongitude: longitude,
                ...(name ? { name } : {}),
                ...(address ? { address } : {}),
            },
        });

        return NextResponse.json({ status: true, message: "Operation successful" });

    } catch (error) {
        const commercialError = commercialErrorResponse(error);
        if (commercialError) return commercialError;
        logger.error("LegacyMessageRoute", "Send location failed", error);
        return NextResponse.json({ status: false, message: "Failed to send location", error: "Failed to send location" }, { status: 500 });
    }
}
