import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { assertBackupMediaCompatibility, restoreB2MediaFromStaging, stageB2MediaForBackup } from "./backup-b2";
import { verifyBackupManifest } from "./backup-policy";
import type { PrivateMediaBackupTransport } from "./private-media-storage";

const roots: string[] = [];
function transportFor(objects: Map<string, Buffer>): PrivateMediaBackupTransport {
  return {
    list: vi.fn(async () => [...objects.keys()]),
    get: vi.fn(async (key: string) => objects.get(key) ?? null),
    put: vi.fn(async (key: string, buffer: Buffer) => {
      objects.set(key, Buffer.from(buffer));
    }),
  };
}

describe("B2 backup and restore drill", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(async () => {
    await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
  });

  async function temporaryRoot() {
    const root = await mkdtemp(path.join(os.tmpdir(), "pesanpro-b2-backup-"));
    roots.push(root);
    return root;
  }

  it("refuses inconsistent backup metadata and incompatible media drivers", () => {
    expect(() => assertBackupMediaCompatibility(false, false)).not.toThrow();
    expect(() => assertBackupMediaCompatibility(true, true)).not.toThrow();
    expect(() => assertBackupMediaCompatibility(false, true)).toThrow("metadata and manifest disagree");
    expect(() => assertBackupMediaCompatibility(false, false, "b2")).toThrow("does not contain B2 objects");
    expect(() => assertBackupMediaCompatibility(true, true, "local")).toThrow("target is not using B2");
    expect(() => assertBackupMediaCompatibility(false, false, "local")).not.toThrow();
    expect(() => assertBackupMediaCompatibility(true, true, "b2")).not.toThrow();
  });

  it("exports and restores every dummy object with verified checksums", async () => {
    const root = await temporaryRoot();
    const sourceObjects = new Map([
      ["tenant/a.txt", Buffer.from("alpha")],
      ["payment-proofs/user/proof.txt", Buffer.from("proof")],
    ]);
    const staged = path.join(root, "staged");
    const manifest = await stageB2MediaForBackup(transportFor(sourceObjects), staged);

    expect(manifest.files).toHaveLength(2);
    await verifyBackupManifest(staged, manifest, []);
    expect(await readFile(path.join(staged, "tenant/a.txt"), "utf8")).toBe("alpha");

    const targetObjects = new Map<string, Buffer>();
    const targetTransport = transportFor(targetObjects);
    await expect(restoreB2MediaFromStaging(targetTransport, staged, manifest)).resolves.toEqual({ created: 2, unchanged: 0 });
    expect(targetObjects.get("tenant/a.txt")?.toString()).toBe("alpha");
    expect(targetObjects.get("payment-proofs/user/proof.txt")?.toString()).toBe("proof");

    await expect(restoreB2MediaFromStaging(targetTransport, staged, manifest)).resolves.toEqual({ created: 0, unchanged: 2 });
    expect(targetTransport.put).toHaveBeenCalledTimes(2);
  });

  it("resumes after an interrupted put without overwriting different content", async () => {
    const root = await temporaryRoot();
    const sourceObjects = new Map([
      ["tenant/a.txt", Buffer.from("alpha")],
      ["tenant/b.txt", Buffer.from("beta")],
    ]);
    const staged = path.join(root, "staged");
    const manifest = await stageB2MediaForBackup(transportFor(sourceObjects), staged);
    const targetObjects = new Map<string, Buffer>([["tenant/a.txt", Buffer.from("alpha")]]);
    const targetTransport = transportFor(targetObjects);
    const put = targetTransport.put as ReturnType<typeof vi.fn>;
    put.mockImplementationOnce(async () => {
      throw new Error("simulated interruption");
    }).mockImplementationOnce(async (key: string, buffer: Buffer) => {
      targetObjects.set(key, Buffer.from(buffer));
    });

    await expect(restoreB2MediaFromStaging(targetTransport, staged, manifest)).rejects.toThrow("simulated interruption");
    expect(targetObjects.get("tenant/a.txt")?.toString()).toBe("alpha");

    await expect(restoreB2MediaFromStaging(targetTransport, staged, manifest)).resolves.toEqual({ created: 1, unchanged: 1 });
    expect(targetObjects.get("tenant/b.txt")?.toString()).toBe("beta");

    targetObjects.set("tenant/a.txt", Buffer.from("different"));
    await expect(restoreB2MediaFromStaging(targetTransport, staged, manifest)).rejects.toThrow("refused to overwrite");
    expect(targetObjects.get("tenant/a.txt")?.toString()).toBe("different");
  });

  it("rejects an unsafe object key before writing outside staging", async () => {
    const root = await temporaryRoot();
    const transport = transportFor(new Map([["../escape.txt", Buffer.from("bad")]]));

    await expect(stageB2MediaForBackup(transport, path.join(root, "staged"))).rejects.toThrow("unsafe object key");
  });
});
