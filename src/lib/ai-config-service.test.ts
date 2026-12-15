import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Role } from "@prisma/client";

const mocks = vi.hoisted(() => ({
  canAccessSession: vi.fn(),
  resolveTenantId: vi.fn(),
  requireEntitlement: vi.fn(),
  getEffectiveEntitlement: vi.fn(),
  sessionFindUnique: vi.fn(),
  configFindUnique: vi.fn(),
  configUpsert: vi.fn(),
  knowledgeCount: vi.fn(),
  knowledgeFindMany: vi.fn(),
  knowledgeFindFirst: vi.fn(),
  knowledgeCreate: vi.fn(),
  knowledgeCreateMany: vi.fn(),
  knowledgeUpdate: vi.fn(),
  knowledgeDelete: vi.fn(),
  transaction: vi.fn(),
  encrypt: vi.fn(),
}));

vi.mock("./api-auth", () => ({ canAccessSession: mocks.canAccessSession }));
vi.mock("./billing", () => ({
  resolveTenantId: mocks.resolveTenantId,
  requireEntitlement: mocks.requireEntitlement,
  getEffectiveEntitlement: mocks.getEffectiveEntitlement,
}));
vi.mock("./crypto", () => ({ encrypt: mocks.encrypt }));
vi.mock("./prisma", () => ({
  prisma: {
    session: { findUnique: mocks.sessionFindUnique },
    aiConfig: { findUnique: mocks.configFindUnique, upsert: mocks.configUpsert },
    aiKnowledge: {
      count: mocks.knowledgeCount,
      findMany: mocks.knowledgeFindMany,
      findFirst: mocks.knowledgeFindFirst,
      create: mocks.knowledgeCreate,
      createMany: mocks.knowledgeCreateMany,
      update: mocks.knowledgeUpdate,
      delete: mocks.knowledgeDelete,
    },
    $transaction: mocks.transaction,
  },
}));

import {
  createAiKnowledge,
  deleteAiKnowledge,
  getAiConfig,
  importAiKnowledgeCsv,
  knowledgeToCsv,
  parseCsvRows,
  updateAiKnowledge,
  upsertAiConfig,
} from "./ai-config-service";

const actor = { id: "user-1", role: "USER" as Role };

function tx() {
  return {
    aiConfig: { upsert: mocks.configUpsert },
    aiKnowledge: {
      count: mocks.knowledgeCount,
      findFirst: mocks.knowledgeFindFirst,
      create: mocks.knowledgeCreate,
      createMany: mocks.knowledgeCreateMany,
      update: mocks.knowledgeUpdate,
    },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.canAccessSession.mockResolvedValue(true);
  mocks.resolveTenantId.mockResolvedValue("owner-1");
  mocks.requireEntitlement.mockResolvedValue({ feature: "AI_KNOWLEDGE", enabled: true, limit: BigInt(50), source: "PLAN" });
  mocks.getEffectiveEntitlement.mockResolvedValue({ feature: "AI_KNOWLEDGE", enabled: true, limit: BigInt(50), source: "PLAN" });
  mocks.sessionFindUnique.mockResolvedValue({ id: "session-db-1", userId: "owner-1", sessionId: "device-1" });
  mocks.knowledgeCount.mockResolvedValue(0);
  mocks.transaction.mockImplementation(async (operation: (client: unknown) => unknown) => operation(tx()));
});

describe("tenant isolation", () => {
  it("hides the session when access is denied", async () => {
    mocks.canAccessSession.mockResolvedValue(false);

    await expect(getAiConfig(actor, "device-1")).rejects.toMatchObject({ code: "AI_SESSION_NOT_FOUND", status: 404 });
    expect(mocks.configFindUnique).not.toHaveBeenCalled();
  });

  it("hides the session when it belongs to another tenant", async () => {
    mocks.resolveTenantId.mockResolvedValue("owner-2");

    await expect(getAiConfig(actor, "device-1")).rejects.toMatchObject({ code: "AI_SESSION_NOT_FOUND", status: 404 });
    expect(mocks.configFindUnique).not.toHaveBeenCalled();
  });

  it("refuses knowledge updates scoped to a foreign session", async () => {
    mocks.knowledgeFindFirst.mockResolvedValue(null);

    await expect(updateAiKnowledge(actor, "device-1", "entry-9", { question: "x", answer: "y" }))
      .rejects.toMatchObject({ code: "AI_KNOWLEDGE_NOT_FOUND", status: 404 });
    expect(mocks.knowledgeUpdate).not.toHaveBeenCalled();
  });

  it("refuses knowledge deletion scoped to a foreign session", async () => {
    mocks.knowledgeFindFirst.mockResolvedValue(null);

    await expect(deleteAiKnowledge(actor, "device-1", "entry-9"))
      .rejects.toMatchObject({ code: "AI_KNOWLEDGE_NOT_FOUND", status: 404 });
    expect(mocks.knowledgeDelete).not.toHaveBeenCalled();
  });
});

describe("AI configuration", () => {
  it("never returns stored key material", async () => {
    mocks.configFindUnique.mockResolvedValue({
      id: "cfg-1", sessionId: "session-db-1", enabled: true, provider: "openai",
      baseUrl: null, model: "gpt-4o-mini", apiKeyEnc: "ciphertext", apiKeyIv: "iv", apiKeyTag: "tag",
      apiKeyPreview: "sk-...abc9", systemPrompt: null, workingHours: null, fallbackText: null,
      maxTokens: 300, createdAt: new Date(), updatedAt: new Date(),
    });

    const result = await getAiConfig(actor, "device-1");
    expect(result.config).toMatchObject({ hasApiKey: true, apiKeyPreview: "sk-...abc9" });
    expect(result.config).not.toHaveProperty("apiKeyEnc");
    expect(result.config).not.toHaveProperty("apiKeyIv");
    expect(result.config).not.toHaveProperty("apiKeyTag");
  });

  it("encrypts a new key and stores only the preview", async () => {
    mocks.configFindUnique.mockResolvedValue(null);
    mocks.encrypt.mockReturnValue({ encValue: "ciphertext", iv: "iv", authTag: "tag" });
    mocks.configUpsert.mockResolvedValue({ id: "cfg-1", apiKeyEnc: "ciphertext", apiKeyPreview: "sk-...abc9" });

    const result = await upsertAiConfig(actor, "device-1", { enabled: true, provider: "openai", model: "gpt-4o-mini", apiKey: "sk-test-123456789" });

    expect(mocks.encrypt).toHaveBeenCalledWith("sk-test-123456789");
    expect(mocks.configUpsert).toHaveBeenCalledWith(expect.objectContaining({
      update: expect.objectContaining({ apiKeyEnc: "ciphertext", apiKeyIv: "iv", apiKeyTag: "tag", apiKeyPreview: "sk-...6789" }),
    }));
    expect(result).not.toHaveProperty("apiKeyEnc");
  });

  it("refuses to enable AI without any API key", async () => {
    mocks.configFindUnique.mockResolvedValue(null);

    await expect(upsertAiConfig(actor, "device-1", { enabled: true, provider: "openai", model: "gpt-4o-mini" }))
      .rejects.toMatchObject({ code: "AI_API_KEY_REQUIRED", status: 422 });
    expect(mocks.configUpsert).not.toHaveBeenCalled();
  });
});

describe("knowledge capacity", () => {
  it("rejects a new entry once the plan limit is reached", async () => {
    mocks.knowledgeCount.mockResolvedValue(50);
    mocks.requireEntitlement.mockResolvedValue({ feature: "AI_KNOWLEDGE", enabled: true, limit: BigInt(50), source: "PLAN" });

    await expect(createAiKnowledge(actor, "device-1", { question: "Berapa harganya?", answer: "Rp10.000" }))
      .rejects.toMatchObject({ code: "AI_KNOWLEDGE_LIMIT_REACHED", status: 409 });
    expect(mocks.knowledgeCreate).not.toHaveBeenCalled();
  });

  it("rejects an import that would exceed the plan limit", async () => {
    mocks.knowledgeCount.mockResolvedValue(49);
    const csv = "category,question,aliases,answer\n,Harga?,,".concat("\n").concat(
      Array.from({ length: 5 }, (_, i) => `,Q${i},,A${i}`).join("\n"),
    );

    await expect(importAiKnowledgeCsv(actor, "device-1", csv))
      .rejects.toMatchObject({ code: "AI_KNOWLEDGE_LIMIT_REACHED", status: 409 });
    expect(mocks.knowledgeCreateMany).not.toHaveBeenCalled();
  });

  it("rejects a CSV file without question and answer columns", async () => {
    await expect(importAiKnowledgeCsv(actor, "device-1", "name,value\nfoo,bar\n"))
      .rejects.toMatchObject({ code: "AI_IMPORT_HEADER_INVALID", status: 422 });
  });

  it("rejects a CSV file larger than 2.000 data rows", async () => {
    const csv = "category,question,aliases,answer\n" + Array.from({ length: 2001 }, (_, i) => `,Q${i},,A${i}`).join("\n");

    await expect(importAiKnowledgeCsv(actor, "device-1", csv))
      .rejects.toMatchObject({ code: "AI_IMPORT_TOO_LARGE", status: 422 });
  });
});

describe("CSV round trip", () => {
  it("parses quoted cells with commas and newlines", () => {
    const rows = parseCsvRows('category,question,answer\n"Harga, paket","Baris satu\nbaris dua","Jawab ""ini"""\n');
    expect(rows).toEqual([
      ["category", "question", "answer"],
      ["Harga, paket", "Baris satu\nbaris dua", 'Jawab "ini"'],
    ]);
  });

  it("exports the same four columns the import expects", () => {
    const csv = knowledgeToCsv([
      { category: "Harga", question: "Berapa?", aliases: ["harga", "biaya"], answer: "Rp10.000" },
      { category: null, question: "Bisa COD?", aliases: null, answer: "Bisa, untuk area tertentu" },
    ]);
    const rows = parseCsvRows(csv);
    expect(rows[0]).toEqual(["category", "question", "aliases", "answer"]);
    expect(rows[1]).toEqual(["Harga", "Berapa?", "harga;biaya", "Rp10.000"]);
    expect(rows[2]).toEqual(["", "Bisa COD?", "", "Bisa, untuk area tertentu"]);
  });
});
