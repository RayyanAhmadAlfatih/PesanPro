import { NextResponse, NextRequest } from "next/server";
import { waManager } from "@/modules/whatsapp/manager";
import { getAuthenticatedUser, canAccessSession } from "@/lib/api-auth";
import { normalizeRecipient } from "@/lib/message-recipient";
import { commercialErrorResponse } from "@/lib/commercial-errors";
import { logger } from "@/lib/logger";

// POST: Send reaction to message
export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ sessionId: string; jid: string; messageId: string }> }
) {
    try {
        const user = await getAuthenticatedUser(request);
        if (!user) {
            return NextResponse.json({ status: false, message: "Unauthorized", error: "Unauthorized" }, { status: 401 });
        }

        const { sessionId, jid, messageId } = await params;
        const body: unknown = await request.json();
        const rawEmoji = typeof body === "object" && body !== null && "emoji" in body ? body.emoji : undefined;
        const emoji = typeof rawEmoji === "string" ? rawEmoji : undefined;
        // Reactions to our own outgoing messages need fromMe: true on the key,
        // exactly like the star route. Defaults to false for existing callers.
        const fromMe = typeof body === "object" && body !== null && "fromMe" in body ? body.fromMe : false;

        // Emoji empty string is valid (removes reaction)
        if (emoji === undefined) {
            return NextResponse.json({ status: false, message: "emoji is required", error: "emoji is required" }, { status: 400 });
        }

        if (typeof fromMe !== "boolean") {
            return NextResponse.json({ status: false, message: "fromMe must be a boolean", error: "fromMe must be a boolean" }, { status: 400 });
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

        // Same normalization as the queue-based /send endpoint.
        const decodedJid = normalizeRecipient(decodeURIComponent(jid));

        // Send reaction (empty string removes reaction)
        await instance.socket.sendMessage(decodedJid, {
            react: {
                text: emoji,
                key: {
                    remoteJid: decodedJid,
                    fromMe,
                    id: messageId
                }
            }
        });

        return NextResponse.json({ 
            success: true,
            message: emoji ? "Reaction sent" : "Reaction removed"
        });

    } catch (error) {
        const commercialError = commercialErrorResponse(error);
        if (commercialError) return commercialError;
        logger.error("API", "Send reaction error:", error);
        return NextResponse.json({ status: false, message: "Failed to send reaction", error: "Failed to send reaction" }, { status: 500 });
    }
}
