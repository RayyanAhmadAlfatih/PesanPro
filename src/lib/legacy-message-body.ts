import { NextResponse, type NextRequest } from "next/server";

export const LEGACY_MESSAGE_BODY_MAX_BYTES = 32 * 1024;
export const LEGACY_MESSAGE_TEXT_MAX_LENGTH = 4096;
export const LEGACY_MESSAGE_MENTIONS_MAX = 20;

export class LegacyMessageBodyError extends Error {
  constructor(public readonly status: 400 | 413, message: string) {
    super(message);
    this.name = "LegacyMessageBodyError";
  }
}

function bodyTooLarge() {
  return new LegacyMessageBodyError(413, "Request body exceeds the legacy message limit");
}

/** Read JSON without allowing an unbounded request body into memory. */
export async function readLegacyJsonBody(request: NextRequest): Promise<unknown> {
  const contentLength = request.headers.get("content-length");
  if (contentLength) {
    const declared = Number(contentLength);
    if (Number.isFinite(declared) && declared > LEGACY_MESSAGE_BODY_MAX_BYTES) throw bodyTooLarge();
  }
  if (!request.body) throw new LegacyMessageBodyError(400, "JSON body is required");

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > LEGACY_MESSAGE_BODY_MAX_BYTES) {
        await reader.cancel().catch(() => undefined);
        throw bodyTooLarge();
      }
      chunks.push(value);
    }
  } catch (error) {
    if (error instanceof LegacyMessageBodyError) throw error;
    throw new LegacyMessageBodyError(400, "Invalid JSON body");
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new LegacyMessageBodyError(400, "Invalid JSON body");
  }
}

export function assertLegacyMessageLimits(text: string, mentions: unknown) {
  if (text.length > LEGACY_MESSAGE_TEXT_MAX_LENGTH) {
    throw new LegacyMessageBodyError(413, "Message text exceeds 4096 characters");
  }
  if (mentions === undefined) return;
  if (!Array.isArray(mentions) || !mentions.every((mention) => typeof mention === "string")) {
    throw new LegacyMessageBodyError(400, "mentions must be an array of strings");
  }
  if (mentions.length > LEGACY_MESSAGE_MENTIONS_MAX) {
    throw new LegacyMessageBodyError(413, "mentions exceeds the legacy message limit");
  }
}

export function legacyMessageBodyErrorResponse(error: unknown) {
  if (!(error instanceof LegacyMessageBodyError)) return null;
  return NextResponse.json(
    { status: false, message: error.message, error: error.message },
    { status: error.status },
  );
}
