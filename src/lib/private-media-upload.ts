import crypto from "node:crypto";
import path from "node:path";
import { createHash } from "node:crypto";
import { createWriteStream } from "node:fs";
import { mkdir, unlink } from "node:fs/promises";
import { Readable } from "node:stream";
import Busboy from "busboy";
import { getEnv } from "./env";
import { MessageJobError } from "./message-job-errors";
import {
  capForMediaKind,
  getMediaUploadCaps,
  mediaTooLargeError,
  tentativeMediaKind,
  type MediaKind,
  type MediaUploadLimits,
} from "./media-upload-policy";
import { resolvePrivateMediaPath } from "./private-media-storage";

const MULTIPART_OVERHEAD_BYTES = 64 * 1024;
// Tanda tangan file diperiksa dari bagian awal; 64 KB pertama cukup.
const HEAD_BYTES = 64 * 1024;
let activeUploads = 0;

export type ParsedPrivateMediaUpload = {
  originalName: string;
  declaredMimeType: string;
  sessionPublicId?: string;
  /** Nilai kolom `type` dari alur lama (image/video/audio/document). */
  legacyType?: string;
  /** Nilai kolom `caption` dari alur lama. */
  caption?: string;
  kind: MediaKind;
  /** Jalur absolut file sementara; dihapus otomatis bila alur ini gagal. */
  tempPath: string;
  head: Buffer;
  sizeBytes: number;
  checksumSha256: string;
};

function contentLength(request: Request) {
  const value = request.headers.get("content-length");
  if (!value) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}

async function withUploadSlot<T>(operation: () => Promise<T>) {
  const limit = getEnv().MAX_CONCURRENT_MEDIA_UPLOADS;
  if (activeUploads >= limit) {
    throw new MessageJobError("MEDIA_UPLOAD_BUSY", "Too many media uploads are in progress", 429, true);
  }
  activeUploads += 1;
  try {
    return await operation();
  } finally {
    activeUploads -= 1;
  }
}

/**
 * Menerima unggahan multipart dan menulis isinya langsung ke file sementara di
 * disk, bukan menahannya di memori. Jenis file disimpulkan dari bagian awal
 * supaya batas ukuran per jenis bisa ditegakkan ketika data masih mengalir.
 */
export async function parsePrivateMediaUpload(
  request: Request,
  options: { limits?: MediaUploadLimits } = {},
): Promise<ParsedPrivateMediaUpload> {
  return withUploadSlot(async () => {
    const caps = options.limits ?? getMediaUploadCaps();
    const streamCeiling = Math.max(caps.imageBytes, caps.videoBytes, caps.audioBytes, caps.documentBytes);
    const declaredLength = contentLength(request);
    if (declaredLength !== null && declaredLength > streamCeiling + MULTIPART_OVERHEAD_BYTES) {
      throw new MessageJobError("MEDIA_TOO_LARGE", "Media melebihi batas ukuran unggahan.", 413, false);
    }
    if (!request.body) throw new MessageJobError("VALIDATION_ERROR", "A media file is required", 422, false);
    const contentType = request.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().startsWith("multipart/form-data")) {
      throw new MessageJobError("UNSUPPORTED_CONTENT_TYPE", "Media uploads must use multipart/form-data", 415, false);
    }

    const tmpPath = resolvePrivateMediaPath(`tmp/${crypto.randomUUID()}.part`);
    await mkdir(path.dirname(tmpPath), { recursive: true });

    try {
      return await new Promise<ParsedPrivateMediaUpload>((resolve, reject) => {
        let settled = false;
        let sessionPublicId: string | undefined;
        let legacyType: string | undefined;
        let caption: string | undefined;
        let fileCount = 0;
        let tooLarge: MessageJobError | null = null;
        let writtenBytes = 0;
        let head: Buffer | null = null;
        const headParts: Buffer[] = [];
        let headBytes = 0;
        let fileEnd = false;
        let uploadedInfo: { filename: string; mimeType: string } | null = null;
        const hash = createHash("sha256");
        let kind: MediaKind | null = null;
        let kindCap = streamCeiling;
        let out: ReturnType<typeof createWriteStream> | null = null;

        const fail = (error: unknown) => {
          if (settled) return;
          settled = true;
          reject(error);
        };
        const cleanupTemp = () => unlink(tmpPath).catch(() => undefined);

        let parser: ReturnType<typeof Busboy>;
        try {
          parser = Busboy({
            headers: Object.fromEntries(request.headers.entries()),
            limits: { fileSize: streamCeiling, files: 1, fields: 3, parts: 5 },
          });
        } catch {
          fail(new MessageJobError("INVALID_MULTIPART_BODY", "Media upload body is invalid", 400, false));
          return;
        }

        parser.on("field", (name, value) => {
          if (name === "sessionId" && value.trim()) sessionPublicId = value.trim();
          if (name === "type" && value.trim()) legacyType = value.trim();
          if (name === "caption") caption = value;
        });
        parser.on("file", (fieldName, stream, info) => {
          fileCount += 1;
          if (fieldName !== "file" || fileCount > 1) {
            stream.resume();
            fail(new MessageJobError("VALIDATION_ERROR", "Exactly one media file is required", 422, false));
            return;
          }

          kind = tentativeMediaKind(info.mimeType);
          kindCap = capForMediaKind(caps, kind);
          uploadedInfo = { filename: info.filename, mimeType: info.mimeType };
          out = createWriteStream(tmpPath, { flags: "wx", mode: 0o600 });
          out.on("error", fail);

          stream.on("limit", () => {
            tooLarge ??= mediaTooLargeError(kind!, kindCap);
          });
          stream.on("data", (chunk: Buffer) => {
            writtenBytes += chunk.length;
            hash.update(chunk);
            if (!head) {
              const take = chunk.subarray(0, Math.min(chunk.length, HEAD_BYTES - headBytes));
              headParts.push(take);
              headBytes += take.length;
              if (headBytes >= HEAD_BYTES) head = Buffer.concat(headParts);
            }
            if (writtenBytes > kindCap) {
              // Berhenti menulis lebih awal, tapi biarkan aliran mengalir sampai
              // habis supaya koneksi ditutup dengan rapi tanpa menumpuk memori.
              tooLarge ??= mediaTooLargeError(kind!, kindCap);
              return;
            }
            const drained = out!.write(chunk);
            if (!drained) {
              stream.pause();
              out!.once("drain", () => stream.resume());
            }
          });
          stream.on("error", fail);
          stream.on("end", () => {
            if (!head) head = Buffer.concat(headParts);
            fileEnd = true;
            out!.end();
          });
        });
        parser.on("filesLimit", () => fail(new MessageJobError("VALIDATION_ERROR", "Exactly one media file is required", 422, false)));
        parser.on("fieldsLimit", () => fail(new MessageJobError("INVALID_MULTIPART_BODY", "Media upload contains an unexpected extra field", 400, false)));
        parser.on("partsLimit", () => fail(new MessageJobError("INVALID_MULTIPART_BODY", "Media upload contains too many parts", 400, false)));
        parser.on("error", () => fail(new MessageJobError("INVALID_MULTIPART_BODY", "Media upload body is invalid", 400, false)));
        parser.on("close", () => {
          if (settled) return;
          if (tooLarge) {
            settled = true;
            void cleanupTemp();
            reject(tooLarge);
            return;
          }
          if (!fileEnd || writtenBytes === 0 || !head || head.length === 0) {
            settled = true;
            void cleanupTemp();
            reject(new MessageJobError("VALIDATION_ERROR", "A media file is required", 422, false));
            return;
          }
          settled = true;
          resolve({
            originalName: uploadedInfo!.filename,
            declaredMimeType: uploadedInfo!.mimeType,
            kind: kind!,
            tempPath: tmpPath,
            head,
            sizeBytes: writtenBytes,
            checksumSha256: hash.digest("hex"),
            sessionPublicId,
            legacyType,
            caption,
          });
        });

        Readable.fromWeb(request.body as never)
          .on("error", fail)
          .pipe(parser);
      });
    } catch (error) {
      await unlink(tmpPath).catch(() => undefined);
      throw error;
    }
  });
}
