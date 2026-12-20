import { beforeEach, describe, expect, it, vi } from "vitest";
import { IntegrationType } from "@prisma/client";

const mocks = vi.hoisted(() => ({
  canAccessSession: vi.fn(),
  resolveTenantId: vi.fn(),
  requireEntitlement: vi.fn(),
  sessionFindUnique: vi.fn(),
  tokenCreate: vi.fn(),
  auditCreate: vi.fn(),
}));

vi.mock("./api-auth", () => ({ canAccessSession: mocks.canAccessSession }));
vi.mock("./billing", () => ({
  resolveTenantId: mocks.resolveTenantId,
  requireEntitlement: mocks.requireEntitlement,
}));
vi.mock("./prisma", () => ({
  prisma: {
    session: { findUnique: mocks.sessionFindUnique },
    integrationToken: { create: mocks.tokenCreate },
    auditLog: { create: mocks.auditCreate },
  },
}));
vi.mock("./rate-limit", () => ({ getClientIp: vi.fn(() => null) }));

import { createIntegrationToken } from "./integration-service";

const input = {
  name: "Test integration",
  type: IntegrationType.GOOGLE_FORMS,
  sessionId: "session-public",
};

describe("integration token creation scope", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.canAccessSession.mockResolvedValue(true);
    mocks.resolveTenantId.mockResolvedValue("tenant-1");
    mocks.requireEntitlement.mockResolvedValue({});
    mocks.sessionFindUnique.mockResolvedValue({
      id: "session-db-1", sessionId: "session-public", userId: "tenant-1",
    });
    mocks.tokenCreate.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      ...data,
      id: "token-1",
      tokenHash: "hashed-test-token",
      tokenPreview: "ppint_test...preview",
      revokedAt: null,
      lastUsedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      session: { sessionId: "session-public", name: "Test device" },
    }));
    mocks.auditCreate.mockResolvedValue({});
  });

  it("rejects a webhook:write-only API key before creating a token", async () => {
    await expect(createIntegrationToken({
      id: "user-1", role: "USER", authMethod: "apiKey", apiKeyId: "key-1",
      apiKeyScopes: ["webhook:write"],
    }, input)).rejects.toMatchObject({ code: "INTEGRATION_SCOPE_DENIED", status: 403 });

    expect(mocks.tokenCreate).not.toHaveBeenCalled();
    expect(mocks.canAccessSession).not.toHaveBeenCalled();
  });

  it("allows an API key that also has message:send", async () => {
    const result = await createIntegrationToken({
      id: "user-1", role: "USER", authMethod: "apiKey", apiKeyId: "key-1",
      apiKeyScopes: ["webhook:write", "message:send"],
    }, input);

    expect(result.secret).toMatch(/^ppint_/);
    expect(mocks.tokenCreate).toHaveBeenCalledTimes(1);
  });

  it("keeps the browser-session creation path working", async () => {
    const result = await createIntegrationToken({
      id: "user-1", role: "USER", authMethod: "session",
    }, input);

    expect(result.secret).toMatch(/^ppint_/);
    expect(mocks.tokenCreate).toHaveBeenCalledTimes(1);
  });
});
