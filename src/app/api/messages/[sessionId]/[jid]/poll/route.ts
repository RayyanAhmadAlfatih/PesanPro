import { NextResponse, NextRequest } from "next/server";
import { waManager } from "@/modules/whatsapp/manager";
import { getAuthenticatedUser, canAccessSession } from "@/lib/api-auth";
import { normalizeRecipient } from "@/lib/message-recipient";
import { fireSentWebhook } from "@/lib/webhook";
import { runWithMessageQuota } from "@/lib/message-quota";
import { commercialErrorResponse } from "@/lib/commercial-errors";
import { logger } from "@/lib/logger";

// POST: Send poll message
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
        const { question, options, selectableCount } = body;

        if (!question || !options || !Array.isArray(options)) {
            return NextResponse.json({ status: false, message: "question and options (array) are required", error: "question and options (array) are required" }, { status: 400 });
        }

        if (typeof question !== "string" || question.trim().length === 0 || question.length > 300) {
            return NextResponse.json({ status: false, message: "question must be a non-empty string of at most 300 characters", error: "question must be a non-empty string of at most 300 characters" }, { status: 400 });
        }

        if (!options.every((option: unknown) => typeof option === "string" && option.trim().length > 0 && option.length <= 100)) {
            return NextResponse.json({ status: false, message: "Each option must be a non-empty string of at most 100 characters", error: "Each option must be a non-empty string of at most 100 characters" }, { status: 400 });
        }

        if (options.length < 2 || options.length > 12) {
            return NextResponse.json({ status: false, message: "Poll must have between 2 and 12 options", error: "Poll must have between 2 and 12 options" }, { status: 400 });
        }

        const count = selectableCount || 1;
        if (count < 1 || count > options.length) {
            return NextResponse.json({ status: false, message: "selectableCount must be between 1 and number of options", error: "selectableCount must be between 1 and number of options" }, { status: 400 });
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

        // Send poll message
        const sendResult = await runWithMessageQuota({ userId: user.id, sessionId, endpoint: "message.poll" }, () => socket.sendMessage(jid, {
            poll: {
                name: question,
                values: options,
                selectableCount: count
            }
        }));

        // Fire webhook for sent message (non-blocking)
        fireSentWebhook(sessionId, jid, { type: 'poll', text: question }, sendResult).catch(() => {});

        return NextResponse.json({ status: true, message: "Operation successful" });

    } catch (error) {
        const commercialError = commercialErrorResponse(error);
        if (commercialError) return commercialError;
        logger.error("API", "Send poll error:", error);
        return NextResponse.json({ status: false, message: "Failed to send poll", error: "Failed to send poll" }, { status: 500 });
    }
}
