import crypto from "node:crypto";
import path from "node:path";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import { NextRequest } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/api-auth";
import { apiV1Error, apiV1Exception, apiV1Success, getRequestId } from "@/lib/api-v1";
import { getMediaUploadLimits } from "@/lib/media-upload-policy";
import { storePrivateMedia } from "@/lib/private-media";
import { resolvePrivateMediaPath } from "@/lib/private-media-storage";
import { safeFetch, readResponseBufferWithLimit } from "@/lib/ssrf";

const schema = z.object({
  url: z.string().url().max(2048),
  sessionId: z.string().min(1).max(191).optional(),
  fileName: z.string().min(1).max(191).optional(),
}).strict();

export async function POST(request: NextRequest) {
  const requestId = getRequestId(request.headers);
  try {
    const user = await getAuthenticatedUser(request);
    if (!user) return apiV1Error(requestId, "UNAUTHORIZED", "Authentication is required", 401);
    const input = schema.parse(await request.json());
    const limits = await getMediaUploadLimits(user.id);
    // Media hasil impor dari URL diambil lewat memori dengan batas dokumen;
    // alur unggahan langsung memakai streaming ke disk.
    const maxBytes = limits.documentBytes;
    const response = await safeFetch(input.url, {}, { timeoutMs: 15_000, maxBytes, maxRedirects: 2 });
    if (!response.ok) return apiV1Error(requestId, "MEDIA_FETCH_FAILED", "Remote media could not be downloaded", 422);
    let buffer: Buffer;
    try {
      buffer = await readResponseBufferWithLimit(response, maxBytes);
    } catch {
      return apiV1Error(requestId, "MEDIA_TOO_LARGE", "Remote media exceeds the upload limit", 413);
    }

    //storePrivateMedia menuntut file sementara; tulis buffer hasil unduhan ke
    // sana supaya alur penerimaannya sama dengan unggahan biasa.
    const tempPath = resolvePrivateMediaPath(`tmp/${crypto.randomUUID()}.part`);
    await mkdir(path.dirname(tempPath), { recursive: true });
    await writeFile(tempPath, buffer, { flag: "wx", mode: 0o600 });
    const data = await storePrivateMedia({
      actor: { id: user.id, role: user.role, ownerId: user.ownerId },
      sessionPublicId: input.sessionId,
      originalName: input.fileName || path.basename(new URL(input.url).pathname) || "remote-media",
      declaredMimeType: response.headers.get("content-type") || "application/octet-stream",
      tempPath,
      head: buffer.subarray(0, 64 * 1024),
      sizeBytes: buffer.length,
      checksumSha256: crypto.createHash("sha256").update(buffer).digest("hex"),
    }).catch(async (error) => {
      await unlink(tempPath).catch(() => undefined);
      throw error;
    });
    return apiV1Success(requestId, data, 201);
  } catch (error) {
    return apiV1Exception(requestId, error);
  }
}
