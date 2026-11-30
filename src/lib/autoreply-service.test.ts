import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Role } from "@prisma/client";

const mocks = vi.hoisted(() => ({
  canAccessSession: vi.fn(),
  resolveTenantId: vi.fn(),
  requireEntitlement: vi.fn(),
  sessionFindUnique: vi.fn(),
  ruleFindFirst: vi.fn(),
  ruleUpdateMany: vi.fn(),
  logFindMany: vi.fn(),
  transaction: vi.fn(),
  maskJid: vi.fn(),
}));

vi.mock("./api-auth", () => ({ canAccessSession: mocks.canAccessSession }));
vi.mock("./billing", () => ({
  resolveTenantId: mocks.resolveTenantId,
  requireEntitlement: mocks.requireEntitlement,
}));
vi.mock("./autoreply-privacy", () => ({ maskAutoReplyJid: mocks.maskJid }));
vi.mock("./prisma", () => ({
  prisma: {
    session: { findUnique: mocks.sessionFindUnique },
    autoReply: { findFirst: mocks.ruleFindFirst, updateMany: mocks.ruleUpdateMany },
    autoReplyTriggerLog: { findMany: mocks.logFindMany },
    $transaction: mocks.transaction,
  },
}));

import { listAutoReplyLogs, setAutoReplyRuleEnabled } from "./autoreply-service";

const actor = { id: "user-1", role: "USER" as Role };

function tx() {
  return {
    autoReply: { findFirst: mocks.ruleFindFirst, updateMany: mocks.ruleUpdateMany },
  };
}

describe("auto-reply rule enablement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.canAccessSession.mockResolvedValue(true);
    mocks.resolveTenantId.mockResolvedValue("owner-1");
    mocks.requireEntitlement.mockResolvedValue({});
    mocks.sessionFindUnique.mockResolvedValue({ id: "session-db-1", userId: "owner-1", sessionId: "device-1" });
    mocks.ruleUpdateMany.mockResolvedValue({ count: 1 });
    mocks.maskJid.mockImplementation((jid: string | null) => jid);
    mocks.transaction.mockImplementation(async (operation: (client: unknown) => unknown) => operation(tx()));
  });

  it("rejects re-enabling a rule whose media was deleted after it was disabled", async () => {
    mocks.ruleFindFirst.mockResolvedValue({ id: "rule-1", mediaId: "media-1", media: { status: "DELETED" } });

    await expect(setAutoReplyRuleEnabled(actor, "device-1", "rule-1", true))
      .rejects.toMatchObject({ code: "AUTOREPLY_MEDIA_UNAVAILABLE", status: 409 });
    expect(mocks.ruleUpdateMany).not.toHaveBeenCalled();
  });

  it("re-enables a rule whose media is still active", async () => {
    mocks.ruleFindFirst.mockResolvedValue({ id: "rule-1", mediaId: "media-1", media: { status: "ACTIVE" } });

    await expect(setAutoReplyRuleEnabled(actor, "device-1", "rule-1", true))
      .resolves.toEqual({ id: "rule-1", isEnabled: true });
    expect(mocks.ruleUpdateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "rule-1", sessionId: "session-db-1", deletedAt: null },
      data: { isEnabled: true, version: { increment: 1 } },
    }));
  });

  it("still allows disabling a rule with unavailable media", async () => {
    mocks.ruleFindFirst.mockResolvedValue({ id: "rule-1", mediaId: "media-1", media: { status: "DELETED" } });

    await expect(setAutoReplyRuleEnabled(actor, "device-1", "rule-1", false))
      .resolves.toEqual({ id: "rule-1", isEnabled: false });
    expect(mocks.requireEntitlement).not.toHaveBeenCalled();
    expect(mocks.ruleUpdateMany).toHaveBeenCalledTimes(1);
  });
});

describe("auto-reply trigger logs", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.canAccessSession.mockResolvedValue(true);
    mocks.resolveTenantId.mockResolvedValue("owner-1");
    mocks.sessionFindUnique.mockResolvedValue({ id: "session-db-1", userId: "owner-1", sessionId: "device-1" });
    mocks.maskJid.mockImplementation((jid: string | null) => jid);
    mocks.logFindMany.mockResolvedValue([]);
  });

  it("can exclude SKIPPED trigger logs when requested", async () => {
    await listAutoReplyLogs(actor, "device-1", 50, { excludeSkipped: true });

    expect(mocks.logFindMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { sessionId: "session-db-1", status: { not: "SKIPPED" } },
    }));
  });

  it("keeps the existing unfiltered query by default", async () => {
    await listAutoReplyLogs(actor, "device-1", 50);

    expect(mocks.logFindMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { sessionId: "session-db-1" },
    }));
  });
});
