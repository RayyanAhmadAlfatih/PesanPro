import crypto from "node:crypto";
import { NextResponse, NextRequest } from "next/server";
import { getAuthenticatedUser, canAccessSession } from "@/lib/api-auth";
import { commercialErrorResponse } from "@/lib/commercial-errors";
import { enqueueMessage } from "@/lib/message-job-service";
import { storePrivateMedia } from "@/lib/private-media";
import { parsePrivateMediaUpload } from "@/lib/private-media-upload";
import { getMediaUploadLimits } from "@/lib/media-upload-policy";
import { logger } from "@/lib/logger";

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

        // Periksa akses perangkat sebelum menerima isi unggahan.
        const canAccess = await canAccessSession(user.id, user.role, sessionId);
        if (!canAccess) {
            return NextResponse.json({ status: false, message: "Forbidden - Cannot access this session", error: "Forbidden - Cannot access this session" }, { status: 403 });
        }

        const decodedJid = decodeURIComponent(jid);

        const limits = await getMediaUploadLimits(user.id);
        // Unggahan mengalir ke disk, bukan ke memori; batas per jenis ditegakkan
        // selagi data berjalan.
        const upload = await parsePrivateMediaUpload(request, { limits });

        // WhatsApp Channel (Newsletter) strictly enforces JPEG format for images
        // Sending PNGs or other formats will cause the Mobile client to crash/fail to load.
        if (decodedJid.includes('@newsletter') && upload.legacyType === 'image' && upload.declaredMimeType !== 'image/jpeg') {
            return NextResponse.json(
                {
                    status: false,
                    message: "WhatsApp Channels/Newsletters sementara waktu HANYA mendukung format gambar JPG/JPEG. Silakan gunakan format tersebut.",
                    error: "Unsupported media format for Newsletter"
                },
                { status: 400 }
            );
        }

        const media = await storePrivateMedia({
            actor: { id: user.id, role: user.role, ownerId: user.ownerId },
            sessionPublicId: sessionId,
            originalName: upload.originalName,
            declaredMimeType: upload.declaredMimeType,
            tempPath: upload.tempPath,
            head: upload.head,
            sizeBytes: upload.sizeBytes,
            checksumSha256: upload.checksumSha256,
        });
        const caption = upload.caption ?? "";

        const sent = await enqueueMessage({
            actor: { id: user.id, role: user.role, ownerId: user.ownerId, apiKeyId: user.apiKeyId },
            operation: "legacy.message.media",
            idempotencyKey: request.headers.get("idempotency-key") || `legacy-media-${crypto.randomUUID()}`,
            sessionPublicId: sessionId,
            recipient: decodedJid,
            type: media.mediaType,
            mediaId: media.id,
            caption,
        });

        return NextResponse.json({ status: true, message: "Media queued successfully", data: sent.job }, { status: 202 });

    } catch (e) {
        const commercialError = commercialErrorResponse(e);
        if (commercialError) return commercialError;
        logger.error("API", "Media send error", e);
        return NextResponse.json({ status: false, message: "Failed to send media", error: "Failed to send media" }, { status: 500 });
    }
}
