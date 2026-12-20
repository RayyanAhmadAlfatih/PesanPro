import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { Role } from "@prisma/client";

const mocks = vi.hoisted(() => ({
  getAuthenticatedUser: vi.fn(),
  getMediaUploadLimits: vi.fn(),
  safeFetchBufferWithMetadata: vi.fn(),
  storePrivateMedia: vi.fn(),
  mkdir: vi.fn(),
  writeFile: vi.fn(),
  unlink: vi.fn(),
  resolvePrivateMediaPath: vi.fn(() => "/tmp/pesanpro-test/media.part"),
}));

vi.mock("@/lib/api-auth", () => ({ getAuthenticatedUser: mocks.getAuthenticatedUser }));
vi.mock("@/lib/media-upload-policy", () => ({ getMediaUploadLimits: mocks.getMediaUploadLimits }));
vi.mock("@/lib/private-media", () => ({ storePrivateMedia: mocks.storePrivateMedia }));
vi.mock("@/lib/private-media-storage", () => ({ resolvePrivateMediaPath: mocks.resolvePrivateMediaPath }));
vi.mock("node:fs/promises", () => ({
  mkdir: mocks.mkdir,
  writeFile: mocks.writeFile,
  unlink: mocks.unlink,
}));
vi.mock("@/lib/ssrf", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/ssrf")>();
  return { ...actual, safeFetchBufferWithMetadata: mocks.safeFetchBufferWithMetadata };
});

import { POST } from "./route";
import { SSRFError } from "@/lib/ssrf";

const user = { id: "user-1", role: "USER" as Role, ownerId: null };
function request() {
  return new NextRequest("http://localhost/api/v1/media/import", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ url: "http://93.184.216.34/image.png", fileName: "image.png" }),
  });
}

describe("POST /api/v1/media/import", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getAuthenticatedUser.mockResolvedValue(user);
    mocks.getMediaUploadLimits.mockResolvedValue({ documentBytes: 1024 });
    mocks.safeFetchBufferWithMetadata.mockResolvedValue({ buffer: Buffer.from("image"), contentType: "image/png" });
    mocks.storePrivateMedia.mockResolvedValue({ id: "media-1" });
    mocks.mkdir.mockResolvedValue(undefined);
    mocks.writeFile.mockResolvedValue(undefined);
    mocks.unlink.mockResolvedValue(undefined);
  });

  it("uses the pinned buffer fetcher and preserves the remote content type", async () => {
    const response = await POST(request());

    expect(response.status).toBe(201);
    expect(mocks.safeFetchBufferWithMetadata).toHaveBeenCalledWith(
      "http://93.184.216.34/image.png",
      expect.objectContaining({ timeoutMs: 15_000, maxBytes: 1024, maxRedirects: 2 }),
    );
    expect(mocks.storePrivateMedia).toHaveBeenCalledWith(expect.objectContaining({
      declaredMimeType: "image/png",
      sizeBytes: 5,
    }));
  });

  it("maps a blocked SSRF destination to a safe 422 response", async () => {
    mocks.safeFetchBufferWithMetadata.mockRejectedValue(new SSRFError("Private IP blocked"));

    const response = await POST(request());

    expect(response.status).toBe(422);
    await expect(response.json()).resolves.toMatchObject({ error: { code: "MEDIA_FETCH_FAILED" } });
    expect(mocks.storePrivateMedia).not.toHaveBeenCalled();
  });

  it("keeps the upload-limit response for an oversized body", async () => {
    mocks.safeFetchBufferWithMetadata.mockRejectedValue(new SSRFError("Response body too large: exceeds limit 1024"));

    const response = await POST(request());

    expect(response.status).toBe(413);
    await expect(response.json()).resolves.toMatchObject({ error: { code: "MEDIA_TOO_LARGE" } });
  });
});
