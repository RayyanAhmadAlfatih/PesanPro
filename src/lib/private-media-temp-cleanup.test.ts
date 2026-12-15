import { mkdtemp, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("./billing", () => ({
  resolveTenantId: vi.fn(async () => "tenant-1"),
  requireEntitlement: vi.fn(async () => undefined),
}));

vi.mock("./api-auth", () => ({
  canAccessSession: vi.fn(async () => true),
}));

import { storePrivateMedia } from "./private-media";

describe("storePrivateMedia temp cleanup", () => {
  it("menghapus file sementara saat upload ditolak karena isi tidak cocok MIME", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "pp-media-"));
    const tempPath = path.join(dir, "upload.part");
    await writeFile(tempPath, "bukan png");

    await expect(
      storePrivateMedia({
        actor: { id: "user-1", role: "USER" },
        originalName: "tes.png",
        declaredMimeType: "image/png",
        tempPath,
        head: Buffer.from("bukan png"),
        sizeBytes: 9,
        checksumSha256: "0".repeat(64),
      }),
    ).rejects.toThrow();

    expect(existsSync(tempPath)).toBe(false);
  });
});
