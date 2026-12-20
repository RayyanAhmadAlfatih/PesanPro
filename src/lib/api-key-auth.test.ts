import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  prisma: {
    apiKey: { findUnique: vi.fn(), update: vi.fn() },
    user: { findUnique: vi.fn(), update: vi.fn() },
  },
}));

vi.mock("./prisma", () => ({ prisma: mocks.prisma }));

import { getUserByApiKey, getUserByApiKeyId } from "./api-key-auth";
import { hashApiKey } from "./api-key";

const VALID_KEY = "wag_new_valid_secret_123456";
const LEGACY_SECRET = "wag_legacy_secret_123456";

const activeUser = {
  id: "user-1",
  email: "tenant@example.com",
  name: "Tenant",
  role: "USER",
  status: "ACTIVE",
  ownerId: null,
  sessionVersion: 1,
};

function storedKey(overrides: Record<string, unknown> = {}) {
  return {
    id: "key-1",
    keyHash: hashApiKey(VALID_KEY),
    revokedAt: null,
    expiresAt: null,
    ipAllowlist: [],
    scopes: ["message:send"],
    user: activeUser,
    ...overrides,
  };
}

describe("getUserByApiKey (fail-closed API key auth)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.prisma.apiKey.findUnique.mockResolvedValue(null);
  });

  it("rejects a legacy hashed User.apiKey without consulting the user table", async () => {
    mocks.prisma.user.findUnique.mockResolvedValue({ ...activeUser, apiKey: hashApiKey(LEGACY_SECRET) });

    await expect(getUserByApiKey(LEGACY_SECRET)).resolves.toBeNull();
    expect(mocks.prisma.user.findUnique).not.toHaveBeenCalled();
    expect(mocks.prisma.user.update).not.toHaveBeenCalled();
  });

  it("rejects a legacy plaintext User.apiKey without migrating it", async () => {
    mocks.prisma.user.findUnique.mockResolvedValue({ ...activeUser, apiKey: LEGACY_SECRET });

    await expect(getUserByApiKey(LEGACY_SECRET)).resolves.toBeNull();
    expect(mocks.prisma.user.findUnique).not.toHaveBeenCalled();
    expect(mocks.prisma.user.update).not.toHaveBeenCalled();
  });

  it("rejects a revoked new-style API key", async () => {
    mocks.prisma.apiKey.findUnique.mockResolvedValue(storedKey({ revokedAt: new Date() }));

    await expect(getUserByApiKey(VALID_KEY)).resolves.toBeNull();
    expect(mocks.prisma.apiKey.update).not.toHaveBeenCalled();
  });

  it("rejects an expired new-style API key", async () => {
    mocks.prisma.apiKey.findUnique.mockResolvedValue(storedKey({ expiresAt: new Date(Date.now() - 60_000) }));

    await expect(getUserByApiKey(VALID_KEY)).resolves.toBeNull();
    expect(mocks.prisma.apiKey.update).not.toHaveBeenCalled();
  });

  it("rejects a new-style API key used from an IP outside its allowlist", async () => {
    mocks.prisma.apiKey.findUnique.mockResolvedValue(storedKey({ ipAllowlist: ["203.0.113.4"] }));

    await expect(getUserByApiKey(VALID_KEY, "198.51.100.9")).resolves.toBeNull();
    expect(mocks.prisma.apiKey.update).not.toHaveBeenCalled();
  });

  it("accepts a valid key with its stored scopes and stamps lastUsedAt", async () => {
    mocks.prisma.apiKey.findUnique.mockResolvedValue(storedKey({
      scopes: ["message:send", "device:read", "invalid"],
      ipAllowlist: ["203.0.113.4"],
    }));

    const result = await getUserByApiKey(VALID_KEY, "::ffff:203.0.113.4");

    expect(mocks.prisma.apiKey.findUnique).toHaveBeenCalledWith({
      where: { keyHash: hashApiKey(VALID_KEY) },
      include: { user: { select: expect.objectContaining({ id: true, status: true }) } },
    });
    expect(mocks.prisma.apiKey.update).toHaveBeenCalledWith({
      where: { id: "key-1" },
      data: { lastUsedAt: expect.any(Date) },
    });
    expect(result).toMatchObject({
      id: "user-1",
      email: "tenant@example.com",
      apiKeyId: "key-1",
      apiKeyScopes: ["message:send", "device:read"],
    });
  });

  it("revalidates a socket key by id without touching lastUsedAt", async () => {
    mocks.prisma.apiKey.findUnique.mockResolvedValue(storedKey({ scopes: ["message:read"] }));

    const result = await getUserByApiKeyId("key-1", "203.0.113.4");

    expect(mocks.prisma.apiKey.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "key-1" } }));
    expect(mocks.prisma.apiKey.update).not.toHaveBeenCalled();
    expect(result).toMatchObject({ id: "user-1", apiKeyId: "key-1", apiKeyScopes: ["message:read"] });
  });

  it("rejects revoked and expired keys during socket revalidation", async () => {
    mocks.prisma.apiKey.findUnique.mockResolvedValueOnce(storedKey({ revokedAt: new Date() }));
    await expect(getUserByApiKeyId("key-1")).resolves.toBeNull();

    mocks.prisma.apiKey.findUnique.mockResolvedValueOnce(storedKey({ expiresAt: new Date(Date.now() - 1) }));
    await expect(getUserByApiKeyId("key-1")).resolves.toBeNull();
  });
});
