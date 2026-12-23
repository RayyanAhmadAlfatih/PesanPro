import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  sessionFindUnique: vi.fn(),
  triggerCreate: vi.fn(),
  triggerFindUnique: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    session: { findUnique: mocks.sessionFindUnique },
    autoReplyTriggerLog: { create: mocks.triggerCreate, findUnique: mocks.triggerFindUnique },
  },
}));

import { ingestAutoReplyMessage } from "./autoreply";

const event = {
  sessionDbId: "session-1",
  sourceMessageId: "msg-1",
  text: "berapa kak",
  recipientJid: "6281200000000@s.whatsapp.net",
  senderJid: "6281300000000@s.whatsapp.net",
  isGroup: false,
  fromMe: false,
};

describe("ingestAutoReplyMessage mode bayangan", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.INTENT_SHADOW_ENABLED;
    mocks.sessionFindUnique.mockResolvedValue({ id: "session-1", userId: "tenant-1" });
    mocks.triggerCreate.mockResolvedValue({ id: "trigger-1" });
  });
  afterEach(() => {
    delete process.env.INTENT_SHADOW_ENABLED;
  });

  it("flag mati: tidak mencatat label, hasil sama seperti sebelumnya", async () => {
    const result = await ingestAutoReplyMessage(event);
    expect(result).toEqual({ accepted: true, idempotent: false, triggerId: "trigger-1" });
    const data = mocks.triggerCreate.mock.calls[0][0].data;
    expect(data.shadowIntent).toBeUndefined();
    expect(data.tenantId).toBe("tenant-1");
    expect(data.sourceText).toBe("berapa kak");
  });

  it("flag menyala: label tercatat, hasil ingest sama persis", async () => {
    process.env.INTENT_SHADOW_ENABLED = "1";
    const result = await ingestAutoReplyMessage(event);
    expect(result).toEqual({ accepted: true, idempotent: false, triggerId: "trigger-1" });
    const data = mocks.triggerCreate.mock.calls[0][0].data;
    expect(data.shadowIntent).toBe("tanya_harga");
    expect(data.shadowConfidence).toBeGreaterThan(0.5);
    expect(data.shadowRunnerUp).toBeTruthy();
    // Kolom perilaku lama tidak berubah.
    expect(data.tenantId).toBe("tenant-1");
    expect(data.sessionId).toBe("session-1");
    expect(data.sourceText).toBe("berapa kak");
    expect(data.isGroup).toBe(false);
  });
});
