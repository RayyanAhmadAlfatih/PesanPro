import { beforeEach, describe, expect, it, vi } from "vitest";
import { EntitlementDeniedError } from "./billing";
import {
  capForMediaKind,
  getMediaUploadCaps,
  getMediaUploadLimits,
  mediaTooLargeError,
  tentativeMediaKind,
} from "./media-upload-policy";

const mocks = vi.hoisted(() => ({ requireEntitlement: vi.fn() }));

vi.mock("./billing", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./billing")>();
  return { ...actual, requireEntitlement: mocks.requireEntitlement };
});

// getEnv dibungkus agar batas platform bisa diubah per kasus tanpa menambah
// variabel lingkungan sungguhan.
const envStub = vi.hoisted(() => ({ maxUploadSizeMb: 500 }));
vi.mock("./env", () => ({
  getEnv: () => ({ MAX_UPLOAD_SIZE_MB: envStub.maxUploadSizeMb }),
}));

describe("media upload caps", () => {
  beforeEach(() => {
    mocks.requireEntitlement.mockReset();
    envStub.maxUploadSizeMb = 500;
  });

  it("menerapkan batas per jenis: 100 MB gambar, 64 MB video, 500 MB dokumen", () => {
    expect(getMediaUploadCaps()).toEqual({
      imageBytes: 100 * 1024 * 1024,
      videoBytes: 64 * 1024 * 1024,
      audioBytes: 100 * 1024 * 1024,
      documentBytes: 500 * 1024 * 1024,
      platformLimitBytes: 500 * 1024 * 1024,
    });
  });

  it("membiarkan operator menurunkan semua batas lewat saklar platform", () => {
    envStub.maxUploadSizeMb = 50;
    const caps = getMediaUploadCaps();
    expect(caps.imageBytes).toBe(50 * 1024 * 1024);
    expect(caps.videoBytes).toBe(50 * 1024 * 1024);
    expect(caps.documentBytes).toBe(50 * 1024 * 1024);
  });

  it("memilih batas sesuai jenis media", () => {
    const caps = getMediaUploadCaps();
    expect(capForMediaKind(caps, "VIDEO")).toBe(caps.videoBytes);
    expect(capForMediaKind(caps, "DOCUMENT")).toBe(caps.documentBytes);
  });

  it("menyimpulkan jenis sementara dari MIME yang diumumkan", () => {
    expect(tentativeMediaKind("image/png")).toBe("IMAGE");
    expect(tentativeMediaKind("video/mp4; charset=binary")).toBe("VIDEO");
    expect(tentativeMediaKind("audio/ogg")).toBe("AUDIO");
    expect(tentativeMediaKind("application/pdf")).toBe("DOCUMENT");
    expect(tentativeMediaKind("application/octet-stream")).toBe("DOCUMENT");
  });
});

describe("media upload error copy", () => {
  it("menyebut WhatsApp untuk video, bukan batas server", () => {
    const error = mediaTooLargeError("VIDEO", 64 * 1024 * 1024);
    expect(error.code).toBe("MEDIA_VIDEO_TOO_LARGE");
    expect(error.message).toContain("WhatsApp");
    expect(error.message).toContain("64 MB");
    expect(error.message).not.toContain("paket");
  });

  it("menyebut jenis dan batasnya untuk jenis lain", () => {
    const error = mediaTooLargeError("DOCUMENT", 500 * 1024 * 1024);
    expect(error.code).toBe("MEDIA_TOO_LARGE");
    expect(error.message).toContain("Dokumen");
    expect(error.message).toContain("500 MB");
    expect(error.message).not.toContain("paket");
  });
});

describe("getMediaUploadLimits", () => {
  beforeEach(() => {
    mocks.requireEntitlement.mockReset();
  });

  it("membuka unggahan untuk akun yang berhak", async () => {
    mocks.requireEntitlement.mockResolvedValue({ feature: "API_ACCESS", enabled: true, limit: null, source: "PLAN" });
    await expect(getMediaUploadLimits("user-1")).resolves.toMatchObject({ videoBytes: 64 * 1024 * 1024 });
  });

  it("menutup unggahan untuk akun yang belum aktif", async () => {
    mocks.requireEntitlement.mockRejectedValue(new EntitlementDeniedError("API_ACCESS"));
    await expect(getMediaUploadLimits("user-1")).rejects.toBeInstanceOf(EntitlementDeniedError);
  });
});
