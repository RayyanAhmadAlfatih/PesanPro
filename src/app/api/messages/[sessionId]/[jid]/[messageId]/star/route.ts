import { NextResponse, NextRequest } from "next/server";
import { waManager } from "@/modules/whatsapp/manager";
import { getAuthenticatedUser, canAccessSession } from "@/lib/api-auth";
import { normalizeRecipient } from "@/lib/message-recipient";
import { commercialErrorResponse } from "@/lib/commercial-errors";
import { logger } from "@/lib/logger";

/**
 * POST /api/messages/{sessionId}/{jid}/{messageId}/star
 * Star or unstar a specific message
 */
export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ sessionId: string; jid: string; messageId: string }> }
) {
    try {
        const user = await getAuthenticatedUser(request);
        if (!user) {
            return NextResponse.json({ status: false, message: "Unauthorized", error: "Unauthorized" }, { status: 401 });
        }

        const { sessionId, jid: rawJid, messageId } = await params;
        // Same normalization as the queue-based /send endpoint.
        const jid = normalizeRecipient(decodeURIComponent(rawJid));

        const body: unknown = await request.json();
        const rawStar = typeof body === "object" && body !== null && "star" in body ? body.star : true;
        const rawFromMe = typeof body === "object" && body !== null && "fromMe" in body ? body.fromMe : false;

        if (typeof rawStar !== "boolean" || typeof rawFromMe !== "boolean") {
            return NextResponse.json({ status: false, message: "star and fromMe must be booleans", error: "star and fromMe must be booleans" }, { status: 400 });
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

        // Star/unstar the message
        await instance.socket.chatModify({
            star: {
                messages: [{ id: messageId, fromMe: rawFromMe }],
                star: rawStar
            }
        }, jid);

        return NextResponse.json({
            success: true,
            message: rawStar ? "Message starred" : "Message unstarred"
        });

    } catch (error) {
        const commercialError = commercialErrorResponse(error);
        if (commercialError) return commercialError;
        logger.error("API", "Star message error:", error);
        return NextResponse.json({ status: false, message: "Failed to star/unstar message", error: "Failed to star/unstar message" }, { status: 500 });
    }
}
