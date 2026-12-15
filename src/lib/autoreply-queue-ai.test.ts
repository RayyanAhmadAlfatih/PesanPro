import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  enqueueMessage: vi.fn(),
  requireEntitlement: vi.fn(),
  triggerUpdateMany: vi.fn(),
  ruleFindMany: vi.fn(),
  isRecipientSuppressed: vi.fn(),
  decrypt: vi.fn(),
  checkPersistentRateLimit: vi.fn(),
  configFindUnique: vi.fn(),
  knowledgeFindMany: vi.fn(),
  knowledgeUpdate: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("./message-job-service", () => ({ enqueueMessage: mocks.enqueueMessage }));
vi.mock("./billing", () => {
  class EntitlementDeniedError extends Error {}
  class SubscriptionInactiveError extends Error {}
  return { EntitlementDeniedError, SubscriptionInactiveError, requireEntitlement: mocks.requireEntitlement };
});
vi.mock("./usage", () => ({ QuotaExceededError: class QuotaExceededError extends Error {} }));
vi.mock("./suppression", () => ({ isRecipientSuppressed: mocks.isRecipientSuppressed }));
vi.mock("./crypto", () => ({ decrypt: mocks.decrypt }));
vi.mock("./rate-limit", () => ({ checkPersistentRateLimit: mocks.checkPersistentRateLimit }));
vi.mock("./prisma", () => ({
  prisma: {
    autoReplyTriggerLog: {
      updateMany: mocks.triggerUpdateMany,
      findFirst: vi.fn().mockResolvedValue({ id: "trigger-1" }),
      update: vi.fn().mockResolvedValue({}),
    },
    autoReply: { findMany: mocks.ruleFindMany },
    aiConfig: { findUnique: mocks.configFindUnique },
    aiKnowledge: { findMany: mocks.knowledgeFindMany, update: mocks.knowledgeUpdate },
    $transaction: mocks.transaction,
  },
}));

import { EntitlementDeniedError } from "./billing";
import { processClaimedAutoReply, type ClaimedAutoReplyTrigger } from "./autoreply-queue";

const now = new Date("2026-09-03T00:00:00Z");

function claim(overrides: { ruleId?: string | null; snapshotMessageType?: "TEXT" | null; sourceText?: string } = {}) {
  return {
    claimToken: "worker-a:claim-a",
    leaseMs: 30_000,
    trigger: {
      id: "trigger-1",
      tenantId: "owner-1",
      sessionId: "session-db-1",
      ruleId: overrides.ruleId ?? null,
      messageJobId: null,
      eventKey: "event-key",
      sourceMessageId: "wa-message-1",
      sourceText: overrides.sourceText ?? "halo",
      recipientJid: "628123456789@s.whatsapp.net",
      senderJid: "628123456789@s.whatsapp.net",
      isGroup: false,
      ruleVersion: null,
      chainDepth: 0,
      snapshotResponse: null,
      snapshotMediaId: null,
      snapshotMessageType: overrides.snapshotMessageType ?? null,
      status: "PROCESSING",
      availableAt: now,
      reasonCode: null,
      safeErrorMessage: null,
      aiMeta: null,
      attempts: 1,
      lockedBy: "worker-a:claim-a",
      leaseExpiresAt: new Date("2026-09-03T00:00:30Z"),
      heartbeatAt: now,
      enqueuedAt: null,
      finishedAt: null,
      createdAt: now,
      updatedAt: now,
      session: {
        id: "session-db-1",
        userId: "owner-1",
        name: "Toko Roti",
        sessionId: "device-1",
        status: "CONNECTED",
        qr: null,
        config: null,
        createdAt: now,
        updatedAt: now,
        user: { id: "user-1", role: "USER", ownerId: null, name: "Budi" },
        botConfig: null,
      },
      rule: null,
    },
  } as unknown as ClaimedAutoReplyTrigger;
}

const enabledConfig = {
  id: "cfg-1",
  sessionId: "session-db-1",
  enabled: true,
  provider: "openai",
  baseUrl: null,
  model: "gpt-4o-mini",
  apiKeyEnc: "ciphertext",
  apiKeyIv: "iv",
  apiKeyTag: "tag",
  apiKeyPreview: "sk-...abc9",
  systemPrompt: null,
  workingHours: null,
  fallbackText: null,
  maxTokens: 300,
};

function openAiResponse(content: string) {
  return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content } }], usage: { prompt_tokens: 10, completion_tokens: 5 } }) } as Response;
}

const fetchMock = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  mocks.triggerUpdateMany.mockResolvedValue({ count: 1 });
  mocks.enqueueMessage.mockResolvedValue({ job: { id: "message-job-1" }, idempotent: false });
  mocks.requireEntitlement.mockResolvedValue({});
  mocks.isRecipientSuppressed.mockResolvedValue(false);
  mocks.ruleFindMany.mockResolvedValue([]);
  mocks.configFindUnique.mockResolvedValue(null);
  mocks.knowledgeFindMany.mockResolvedValue([]);
  mocks.knowledgeUpdate.mockResolvedValue({});
  mocks.decrypt.mockReturnValue("sk-decrypted");
  mocks.checkPersistentRateLimit.mockResolvedValue({ success: true, remaining: 59, resetMs: Date.now() + 60_000 });
  mocks.transaction.mockImplementation(async (operation: (client: unknown) => unknown) => operation({
    autoReplyTriggerLog: { findFirst: vi.fn().mockResolvedValue({ id: "trigger-1" }), update: vi.fn().mockResolvedValue({}) },
    autoReplyCooldown: {
      upsert: vi.fn().mockResolvedValue({}),
      findUniqueOrThrow: vi.fn().mockResolvedValue({ windowStartedAt: new Date("2026-01-01T00:00:00Z"), triggerCount: 0, lastTriggeredAt: new Date("2026-01-01T00:00:00Z") }),
      update: vi.fn().mockResolvedValue({}),
    },
    $queryRaw: vi.fn().mockResolvedValue([]),
  }));
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("rule takes precedence over AI", () => {
  it("does not touch the AI config when a rule matches", async () => {
    mocks.ruleFindMany.mockResolvedValue([{
      id: "rule-1",
      sessionId: "session-db-1",
      name: "Sapa",
      keyword: "halo",
      matchType: "CONTAINS",
      response: "Halo juga!",
      mediaId: null,
      media: null,
      isMedia: false,
      mediaUrl: null,
      mediaType: null,
      triggerType: "ALL",
      priority: 100,
      version: 1,
      timezone: "Asia/Jakarta",
      activeDays: null,
      activeStartTime: null,
      activeEndTime: null,
      cooldownSeconds: 0,
      rateLimitCount: 5,
      rateLimitWindowSeconds: 60,
      maxChainDepth: 3,
      isEnabled: true,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
      createdById: "user-1",
    }]);

    const result = await processClaimedAutoReply(claim());

    expect(result).toEqual({ action: "ENQUEUED", messageJobId: "message-job-1" });
    expect(mocks.configFindUnique).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(mocks.enqueueMessage.mock.calls[0][0].text).toBe("Halo juga!");
  });
});

describe("AI replies when no rule matches", () => {
  it("keeps the legacy skip when AI is not configured", async () => {
    await expect(processClaimedAutoReply(claim())).resolves.toMatchObject({ action: "SKIPPED", reasonCode: "NO_RULE_MATCHED" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("keeps the legacy skip when AI is disabled", async () => {
    mocks.configFindUnique.mockResolvedValue({ ...enabledConfig, enabled: false });

    await expect(processClaimedAutoReply(claim())).resolves.toMatchObject({ action: "SKIPPED", reasonCode: "NO_RULE_MATCHED" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("keeps the legacy skip when the plan lost the AI entitlement", async () => {
    mocks.configFindUnique.mockResolvedValue(enabledConfig);
    mocks.requireEntitlement.mockImplementation(async (feature: string) => {
      if (feature === "AI_KNOWLEDGE") throw new EntitlementDeniedError("AI_KNOWLEDGE");
      return {};
    });

    await expect(processClaimedAutoReply(claim())).resolves.toMatchObject({ action: "SKIPPED", reasonCode: "NO_RULE_MATCHED" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("answers from the knowledge base without calling any API", async () => {
    mocks.configFindUnique.mockResolvedValue(enabledConfig);
    mocks.knowledgeFindMany.mockResolvedValue([{
      id: "k-1",
      sessionId: "session-db-1",
      category: "Jam buka",
      question: "halo",
      aliases: null,
      answer: "Halo! Toko kami buka jam 8 pagi.",
      sourceUrl: null,
      priority: 100,
      isEnabled: true,
      useCount: 0,
      createdAt: now,
      updatedAt: now,
    }]);

    const result = await processClaimedAutoReply(claim({ sourceText: "halo" }));

    expect(result).toEqual({ action: "ENQUEUED", messageJobId: "message-job-1" });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(mocks.enqueueMessage.mock.calls[0][0].text).toBe("Halo! Toko kami buka jam 8 pagi.");
    expect(mocks.triggerUpdateMany).toHaveBeenLastCalledWith(expect.objectContaining({
      data: expect.objectContaining({ reasonCode: "AI_REPLIED", aiMeta: { source: "knowledge", knowledgeId: "k-1", score: 100 } }),
    }));
    expect(mocks.knowledgeUpdate).toHaveBeenCalledWith({ where: { id: "k-1" }, data: { useCount: { increment: 1 } } });
  });

  it("sends the grounded AI answer and records metadata", async () => {
    mocks.configFindUnique.mockResolvedValue(enabledConfig);
    fetchMock.mockResolvedValue(openAiResponse("Halo! Ada yang bisa dibantu?"));

    const result = await processClaimedAutoReply(claim());

    expect(result).toEqual({ action: "ENQUEUED", messageJobId: "message-job-1" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(mocks.enqueueMessage.mock.calls[0][0].text).toBe("Halo! Ada yang bisa dibantu?");
    expect(mocks.triggerUpdateMany).toHaveBeenLastCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        reasonCode: "AI_REPLIED",
        aiMeta: expect.objectContaining({ source: "ai", model: "gpt-4o-mini", provider: "openai", promptTokens: 10, completionTokens: 5 }),
      }),
    }));
    expect(mocks.decrypt).toHaveBeenCalledWith("ciphertext", "iv", "tag");
  });

  it("sends the fallback text when the AI call fails", async () => {
    mocks.configFindUnique.mockResolvedValue(enabledConfig);
    fetchMock.mockResolvedValue({ ok: false, status: 401, json: async () => ({ error: "bad key" }) } as Response);

    const result = await processClaimedAutoReply(claim());

    expect(result).toEqual({ action: "ENQUEUED", messageJobId: "message-job-1" });
    expect(mocks.enqueueMessage.mock.calls[0][0].text).toBe("Maaf, ada kendala. Admin akan segera membalas.");
    expect(mocks.triggerUpdateMany).toHaveBeenLastCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        reasonCode: "AI_FALLBACK",
        aiMeta: expect.objectContaining({ errorCode: "AI_HTTP_401" }),
      }),
    }));
  });

  it("rejects a fabricated price outside the knowledge base", async () => {
    mocks.configFindUnique.mockResolvedValue({ ...enabledConfig, fallbackText: "Maaf, admin yang akan membalas." });
    mocks.knowledgeFindMany.mockResolvedValue([{
      id: "k-harga",
      sessionId: "session-db-1",
      category: "Harga",
      question: "Berapa harganya?",
      aliases: null,
      answer: "Rp10.000",
      sourceUrl: null,
      priority: 100,
      isEnabled: true,
      useCount: 0,
      createdAt: now,
      updatedAt: now,
    }]);
    // Pertanyaan tidak cocok dengan knowledge, tapi model mengarang harga.
    fetchMock.mockResolvedValue(openAiResponse("Harganya Rp5.000 saja, Kak."));

    const result = await processClaimedAutoReply(claim({ sourceText: "boleh diskon ga?" }));

    expect(result).toEqual({ action: "ENQUEUED", messageJobId: "message-job-1" });
    expect(mocks.enqueueMessage.mock.calls[0][0].text).toBe("Maaf, admin yang akan membalas.");
    expect(mocks.triggerUpdateMany).toHaveBeenLastCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        reasonCode: "AI_FALLBACK",
        aiMeta: expect.objectContaining({ errorCode: "AI_UNGROUNDED" }),
      }),
    }));
  });

  it("skips when the tenant exceeds 60 AI replies per hour", async () => {
    mocks.configFindUnique.mockResolvedValue(enabledConfig);
    mocks.checkPersistentRateLimit.mockResolvedValue({ success: false, remaining: 0, resetMs: Date.now() + 60_000, retryAfterMs: 60_000 });

    await expect(processClaimedAutoReply(claim())).resolves.toMatchObject({ action: "SKIPPED", reasonCode: "AI_RATE_LIMITED" });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(mocks.checkPersistentRateLimit).toHaveBeenCalledWith("ai-reply:owner-1", 60, 3_600_000);
  });

  it("skips when the message arrives outside AI working hours", async () => {
    mocks.configFindUnique.mockResolvedValue({
      ...enabledConfig,
      workingHours: { timezone: "Asia/Jakarta", activeStartTime: "09:00", activeEndTime: "17:00" },
    });

    // 00:00 UTC = 07:00 Jakarta — di luar jam kerja.
    await expect(processClaimedAutoReply(claim())).resolves.toMatchObject({ action: "SKIPPED", reasonCode: "OUTSIDE_SCHEDULE" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
