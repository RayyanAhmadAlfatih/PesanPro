import { NextResponse, NextRequest } from "next/server";
import { getAuthenticatedUser } from "@/lib/api-auth";
import { requireIdempotencyKey } from "@/lib/api-v1";
import { normalizeRecipient } from "@/lib/message-recipient";
import { enqueueMessage } from "@/lib/message-job-service";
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

        // Poll content is validated again by the durable job boundary.
        await enqueueMessage({
            actor: { id: user.id, role: user.role, ownerId: user.ownerId, apiKeyId: user.apiKeyId },
            operation: "message.poll",
            idempotencyKey: requireIdempotencyKey(request.headers),
            sessionPublicId: sessionId,
            recipient: jid,
            type: "POLL",
            poll: { name: question, values: options, selectableCount: count },
        });

        return NextResponse.json({ status: true, message: "Operation successful" });

    } catch (error) {
        const commercialError = commercialErrorResponse(error);
        if (commercialError) return commercialError;
        logger.error("LegacyMessageRoute", "Send poll failed", error);
        return NextResponse.json({ status: false, message: "Failed to send poll", error: "Failed to send poll" }, { status: 500 });
    }
}
