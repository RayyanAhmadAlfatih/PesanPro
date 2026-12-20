import crypto from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import {
  isSafeArchivePath,
  verifyBackupManifest,
  type BackupManifest,
} from "./backup-policy";
import type { PrivateMediaBackupTransport } from "./private-media-storage";

export function assertBackupMediaCompatibility(
  includesB2: boolean,
  hasB2Files: boolean,
  targetDriver?: "local" | "b2",
) {
  if (includesB2 !== hasB2Files) throw new Error("Backup B2 metadata and manifest disagree");
  if (targetDriver && includesB2 !== (targetDriver === "b2")) {
    throw new Error(includesB2
      ? "This backup contains B2 objects but the target is not using B2"
      : "This backup does not contain B2 objects; restore to a B2 target is refused");
  }
}

function stagedPath(root: string, key: string) {
  if (!key || key.includes("\\") || key.endsWith("/") || !isSafeArchivePath(key)) {
    throw new Error("B2 backup contains an unsafe object key");
  }
  const resolvedRoot = path.resolve(root);
  const resolved = path.resolve(resolvedRoot, key);
  if (resolved === resolvedRoot || !resolved.startsWith(`${resolvedRoot}${path.sep}`)) {
    throw new Error("B2 backup object escapes the staging directory");
  }
  return resolved;
}

/** Download every B2 object into an isolated directory and create its manifest. */
export async function stageB2MediaForBackup(
  transport: PrivateMediaBackupTransport,
  destination: string,
): Promise<BackupManifest> {
  await fs.mkdir(destination, { recursive: true, mode: 0o700 });
  const keys = await transport.list();
  if (new Set(keys).size !== keys.length) throw new Error("B2 backup returned duplicate object keys");
  const files: BackupManifest["files"] = [];
  for (const key of [...keys].sort()) {
    const buffer = await transport.get(key);
    if (!buffer) throw new Error("B2 object disappeared while creating the backup");
    const target = stagedPath(destination, key);
    await fs.mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
    await fs.writeFile(target, buffer, { flag: "wx", mode: 0o600 });
    files.push({
      path: key,
      size: buffer.length,
      sha256: crypto.createHash("sha256").update(buffer).digest("hex"),
    });
  }
  return {
    format: "pesanpro-backup",
    version: 1,
    createdAt: new Date().toISOString(),
    files,
  };
}

/**
 * Restore staged objects idempotently. Existing identical objects are retained;
 * different content is never overwritten. Every restored object is read back.
 */
export async function restoreB2MediaFromStaging(
  transport: PrivateMediaBackupTransport,
  stagedRoot: string,
  manifest: BackupManifest,
): Promise<{ created: number; unchanged: number }> {
  await verifyBackupManifest(stagedRoot, manifest, []);
  let created = 0;
  let unchanged = 0;
  for (const entry of [...manifest.files].sort((left, right) => left.path.localeCompare(right.path))) {
    const buffer = await fs.readFile(stagedPath(stagedRoot, entry.path));
    const existing = await transport.get(entry.path);
    if (existing) {
      if (!existing.equals(buffer)) throw new Error("B2 restore refused to overwrite different object content");
      unchanged += 1;
      continue;
    }
    await transport.put(entry.path, buffer, "application/octet-stream");
    const stored = await transport.get(entry.path);
    if (!stored?.equals(buffer)) throw new Error("B2 restore verification failed");
    created += 1;
  }
  return { created, unchanged };
}
