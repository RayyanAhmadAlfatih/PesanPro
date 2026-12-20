import { NextResponse, NextRequest } from "next/server";
import { getAuthenticatedUser } from "@/lib/api-auth";
import { requireIdempotencyKey } from "@/lib/api-v1";
import { enqueueMessage } from "@/lib/message-job-service";
import { commercialErrorResponse } from "@/lib/commercial-errors";
import { logger } from "@/lib/logger";

// POST: Send contact card
export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ sessionId: string; jid: string }> }
) {
    try {
        const user = await getAuthenticatedUser(request);
        if (!user) {
            return NextResponse.json({ status: false, message: "Unauthorized", error: "Unauthorized" }, { status: 401 });
        }

        const { sessionId, jid } = await params;
        const body = await request.json();
        const { contacts } = body;

        if (!contacts || !Array.isArray(contacts)) {
            return NextResponse.json({ status: false, message: "contacts (array) is required", error: "contacts (array) is required" }, { status: 400 });
        }

        if (contacts.length === 0) {
            return NextResponse.json({ status: false, message: "At least one contact is required", error: "At least one contact is required" }, { status: 400 });
        }

        if (contacts.length > 10) {
            return NextResponse.json({ status: false, message: "At most 10 contacts per message", error: "At most 10 contacts per message" }, { status: 400 });
        }

        // Validate contacts structure
        for (const contact of contacts) {
            if (!contact.displayName || !contact.vcard) {
                return NextResponse.json({ status: false, message: "Each contact must have displayName and vcard", error: "Each contact must have displayName and vcard" }, { status: 400 });
            }
            if (typeof contact.displayName !== "string" || contact.displayName.length > 100 || typeof contact.vcard !== "string" || contact.vcard.length > 2048) {
                return NextResponse.json({ status: false, message: "displayName max 100 chars and vcard max 2048 chars", error: "displayName max 100 chars and vcard max 2048 chars" }, { status: 400 });
            }
        }

        // enqueueMessage performs the tenant/session check and reserves quota
        // atomically with the durable job. The worker sends the contact later.
        await enqueueMessage({
            actor: { id: user.id, role: user.role, ownerId: user.ownerId, apiKeyId: user.apiKeyId },
            operation: "message.contact",
            idempotencyKey: requireIdempotencyKey(request.headers),
            sessionPublicId: sessionId,
            recipient: decodeURIComponent(jid),
            type: "CONTACT",
            contacts,
        });

        return NextResponse.json({ status: true, message: "Operation successful" });

    } catch (error) {
        const commercialError = commercialErrorResponse(error);
        if (commercialError) return commercialError;
        logger.error("LegacyMessageRoute", "Send contact failed", error);
        return NextResponse.json({ status: false, message: "Failed to send contact", error: "Failed to send contact" }, { status: 500 });
    }
}
