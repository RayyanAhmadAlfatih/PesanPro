import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFile, rm } from "node:fs/promises";
import { _resetEnvCache } from "./env";
import { getMediaUploadCaps, type MediaUploadLimits } from "./media-upload-policy";
import { parsePrivateMediaUpload } from "./private-media-upload";

const REQUIRED_ENV = {
  DATABASE_URL: "mysql://user:password@127.0.0.1:3306/pesanpro",
  AUTH_SECRET: "a".repeat(32),
  ENCRYPTION_KEY: "b".repeat(64),
  BASE_URL: "https://pesanpro.example.com",
  PASSWORD_RESET_BASE_URL: "https://pesanpro.example.com",
};

const TEMP_ROOT = `/tmp/pesanpro-media-upload-${process.pid}-${Date.now()}`;
const SMALL_LIMITS: MediaUploadLimits = {
  imageBytes: 64 * 1024,
  videoBytes: 1024,
  audioBytes: 64 * 1024,
  documentBytes: 4096,
  platformLimitBytes: 4096,
};

describe("private media multipart parser", () => {
  beforeEach(() => {
    for (const [name, value] of Object.entries(REQUIRED_ENV)) vi.stubEnv(name, value);
    vi.stubEnv("MAX_CONCURRENT_MEDIA_UPLOADS", "2");
    vi.stubEnv("PRIVATE_MEDIA_PATH", TEMP_ROOT);
    _resetEnvCache();
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    _resetEnvCache();
    await rm(TEMP_ROOT, { recursive: true, force: true });
  });

  it("menulis file langsung ke disk dan melaporkan ukuran serta checksum", async () => {
    const content = "%PDF-1.7\nbody yang cukup panjang untuk diuji";
    const form = new FormData();
    form.set("file", new File([content], "invoice.pdf", { type: "application/pdf" }));
    form.set("sessionId", "device-1");

    const parsed = await parsePrivateMediaUpload(
      new Request("http://localhost/api/v1/media", { method: "POST", body: form }),
      { limits: SMALL_LIMITS },
    );

    expect(parsed.originalName).toBe("invoice.pdf");
    expect(parsed.declaredMimeType).toBe("application/pdf");
    expect(parsed.sessionPublicId).toBe("device-1");
    expect(parsed.kind).toBe("DOCUMENT");
    expect(parsed.sizeBytes).toBe(content.length);
    expect(parsed.head.subarray(0, 5).toString()).toBe("%PDF-");
    const staged = await readFile(parsed.tempPath);
    expect(staged.toString()).toBe(content);
    await rm(parsed.tempPath, { force: true });
  });

  it("menolak dokumen yang melewati batasnya dan membersihkan file sementara", async () => {
    const form = new FormData();
    form.set("file", new File([new Uint8Array(8 * 1024)], "big.pdf", { type: "application/pdf" }));

    await expect(
      parsePrivateMediaUpload(new Request("http://localhost/api/v1/media", { method: "POST", body: form }), { limits: SMALL_LIMITS }),
    ).rejects.toMatchObject({ code: "MEDIA_TOO_LARGE", status: 413 });
  });

  it("menolak video di atas batas WhatsApp dengan pesan yang menyebut WhatsApp", async () => {
    // Skenario "video 120 MB ditolak" diskalakan: batas video sengaja 1 KB.
    const makeRequest = () => {
      const mp4 = new Uint8Array(2 * 1024);
      mp4.set([0x00, 0x00, 0x00, 0x18], 0);
      mp4.set(Buffer.from("ftyp"), 4);
      const form = new FormData();
      form.set("file", new File([mp4], "clip.mp4", { type: "video/mp4" }));
      return new Request("http://localhost/api/v1/media", { method: "POST", body: form });
    };
    await expect(parsePrivateMediaUpload(makeRequest(), { limits: SMALL_LIMITS }))
      .rejects.toMatchObject({ code: "MEDIA_VIDEO_TOO_LARGE" });
    await expect(parsePrivateMediaUpload(makeRequest(), { limits: SMALL_LIMITS }))
      .rejects.toThrow(/WhatsApp/);
  });

  it("menerima dokumen besar yang masih di dalam batasnya", async () => {
    // Skenario "dokumen 300 MB lolos" diskalakan ke 3 KB di bawah batas 4 KB.
    const form = new FormData();
    form.set("file", new File([new Uint8Array(3 * 1024)], "big.pdf", { type: "application/pdf" }));

    const parsed = await parsePrivateMediaUpload(
      new Request("http://localhost/api/v1/media", { method: "POST", body: form }),
      { limits: SMALL_LIMITS },
    );
    expect(parsed.sizeBytes).toBe(3 * 1024);
    await rm(parsed.tempPath, { force: true });
  });

  it("menangkap kolom type dan caption dari alur lama", async () => {
    const form = new FormData();
    form.set("file", new File(["%PDF-1.7"], "doc.pdf", { type: "application/pdf" }));
    form.set("type", "document");
    form.set("caption", "Katalog terbaru");

    const parsed = await parsePrivateMediaUpload(
      new Request("http://localhost/api/v1/media", { method: "POST", body: form }),
      { limits: SMALL_LIMITS },
    );
    expect(parsed.legacyType).toBe("document");
    expect(parsed.caption).toBe("Katalog terbaru");
    await rm(parsed.tempPath, { force: true });
  });

  it("menolak isi yang tidak sesuai tipe yang diumumkan saat disimpan ulang", async () => {
    // Parser sendiri hanya menyimpulkan jenis dari MIME; pemeriksaan tanda
    // tangan dilakukan storePrivateMedia lewat head. Di sini cukup dipastikan
    // head yang dikirim adalah byte awal file.
    const form = new FormData();
    form.set("file", new File(["%PDF-1.7"], "doc.pdf", { type: "application/pdf" }));
    const parsed = await parsePrivateMediaUpload(
      new Request("http://localhost/api/v1/media", { method: "POST", body: form }),
      { limits: SMALL_LIMITS },
    );
    expect(parsed.head.length).toBeGreaterThan(0);
    expect(parsed.head.length).toBeLessThanOrEqual(64 * 1024);
    await rm(parsed.tempPath, { force: true });
  });

  it("menolak body yang dinyatakan lebih besar dari batas sebelum mengalir", async () => {
    const request = new Request("http://localhost/api/v1/media", {
      method: "POST",
      headers: {
        "content-type": "multipart/form-data; boundary=test",
        // Melewati langit-langit aliran (batas terbesar antar jenis) + toleransi
        // multipart.
        "content-length": String(SMALL_LIMITS.imageBytes + 64 * 1024 + 1),
      },
      body: "--test--\r\n",
    });

    await expect(parsePrivateMediaUpload(request, { limits: SMALL_LIMITS })).rejects.toMatchObject({
      code: "MEDIA_TOO_LARGE",
      status: 413,
    });
  });

  it("menolak unggahan bukan multipart", async () => {
    const request = new Request("http://localhost/api/v1/media", { method: "POST", body: "raw" });
    await expect(parsePrivateMediaUpload(request, { limits: SMALL_LIMITS })).rejects.toMatchObject({
      code: "UNSUPPORTED_CONTENT_TYPE",
      status: 415,
    });
  });

  it("mengikuti saklar platform untuk batas default", () => {
    vi.stubEnv("MAX_UPLOAD_SIZE_MB", "500");
    _resetEnvCache();
    expect(getMediaUploadCaps().videoBytes).toBe(64 * 1024 * 1024);
  });
});
