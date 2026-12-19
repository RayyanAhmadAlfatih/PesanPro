import { NextResponse, NextRequest } from "next/server";
import { waManager } from "@/modules/whatsapp/manager";
import { getAuthenticatedUser, canAccessSession } from "@/lib/api-auth";
import { normalizeRecipient } from "@/lib/message-recipient";
import { runWithMessageQuota } from "@/lib/message-quota";
import { commercialErrorResponse } from "@/lib/commercial-errors";
import { logger } from "@/lib/logger";

// POST: Send formatted text message with options (List/Button alternative)
export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ sessionId: string; jid: string }> }
) {
    try {
        const { sessionId, jid: rawJid } = await params;
        // Same normalization as the queue-based /send endpoint, so a bare or
        // formatted phone number cannot become a silent no-delivery JID here.
        const jid = normalizeRecipient(decodeURIComponent(rawJid));

        const user = await getAuthenticatedUser(request);
        if (!user) {
            return NextResponse.json({ status: false, message: "Unauthorized", error: "Unauthorized" }, { status: 401 });
        }

        const body = await request.json();
        const { title, options, footer } = body;

        if (!title || !options || !Array.isArray(options)) {
            return NextResponse.json({ status: false, message: "title and options (array) are required", error: "title and options (array) are required" }, { status: 400 });
        }

        if (typeof title !== "string" || title.trim().length === 0 || title.length > 100) {
            return NextResponse.json({ status: false, message: "title must be a non-empty string of at most 100 characters", error: "title must be a non-empty string of at most 100 characters" }, { status: 400 });
        }

        if (footer !== undefined && (typeof footer !== "string" || footer.length > 100)) {
            return NextResponse.json({ status: false, message: "footer must be a string of at most 100 characters", error: "footer must be a string of at most 100 characters" }, { status: 400 });
        }

        if (options.length === 0) {
            return NextResponse.json({ status: false, message: "At least one option is required", error: "At least one option is required" }, { status: 400 });
        }

        if (options.length > 10) {
            return NextResponse.json({ status: false, message: "At most 10 options per list", error: "At most 10 options per list" }, { status: 400 });
        }

        if (!options.every((option: unknown) => typeof option === "string" && option.trim().length > 0 && option.length <= 100)) {
            return NextResponse.json({ status: false, message: "Each option must be a non-empty string of at most 100 characters", error: "Each option must be a non-empty string of at most 100 characters" }, { status: 400 });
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

        // Format text with title and options list
        let formattedText = `*${title}*\n\n`;
        options.forEach((option: string, index: number) => {
            formattedText += `${index + 1}. ${option}\n`;
        });
        if (footer) {
            formattedText += `\n_${footer}_`;
        }

        // Send formatted text message
        await runWithMessageQuota({ userId: user.id, sessionId, endpoint: "message.list" }, () => socket.sendMessage(jid, {
            text: formattedText
        }));

        return NextResponse.json({ status: true, message: "Operation successful" });

    } catch (error) {
        const commercialError = commercialErrorResponse(error);
        if (commercialError) return commercialError;
        logger.error("API", "Send list error:", error);
        return NextResponse.json({ status: false, message: "Failed to send list message", error: "Failed to send list message" }, { status: 500 });
    }
}
