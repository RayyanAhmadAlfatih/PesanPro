import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { Role } from "@prisma/client";

const mocks = vi.hoisted(() => ({
  getAuthenticatedUser: vi.fn(),
  canAccessSession: vi.fn(),
  enqueueMessage: vi.fn(),
  checkPersistentRateLimit: vi.fn(),
}));

vi.mock("@/lib/api-auth", () => ({
  getAuthenticatedUser: mocks.getAuthenticatedUser,
  canAccessSession: mocks.canAccessSession,
}));
vi.mock("@/lib/message-job-service", () => ({ enqueueMessage: mocks.enqueueMessage }));
vi.mock("@/lib/rate-limit", () => ({
  checkPersistentRateLimit: mocks.checkPersistentRateLimit,
  rateLimitHeaders: () => ({}),
}));

import { POST as send } from "@/app/api/messages/[sessionId]/[jid]/send/route";
import { POST as reply } from "@/app/api/messages/[sessionId]/[jid]/reply/route";
import { LEGACY_MESSAGE_BODY_MAX_BYTES } from "./legacy-message-body";

const user = { id: "user-1", role: "USER" as Role, ownerId: null, apiKeyId: undefined };
const params = { params: Promise.resolve({ sessionId: "device-1", jid: "628123456789%40s.whatsapp.net" }) };

function request(body: unknown) {
  return new NextRequest("http://localhost/api/messages/device-1/628123456789%40s.whatsapp.net", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

const cases = [
  { name: "send", post: send, body: { message: "x".repeat(LEGACY_MESSAGE_BODY_MAX_BYTES) } },
  { name: "reply", post: reply, body: { messageId: "message-1", message: "x".repeat(LEGACY_MESSAGE_BODY_MAX_BYTES) } },
] as const;

describe("legacy send/reply body protection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getAuthenticatedUser.mockResolvedValue(user);
    mocks.canAccessSession.mockResolvedValue(true);
    mocks.checkPersistentRateLimit.mockResolvedValue({ success: true });
    mocks.enqueueMessage.mockResolvedValue({ job: { id: "job-1", status: "QUEUED" }, idempotent: false });
  });

  it.each(cases)("$name rejects an oversized body without creating a job", async ({ post, body }) => {
    const response = await post(request(body), params);
    expect(response.status).toBe(413);
    expect(mocks.enqueueMessage).not.toHaveBeenCalled();
  });

  it("send rejects excessive mentions without creating a job", async () => {
    const response = await send(request({
      message: "Halo",
      mentions: Array.from({ length: 21 }, () => "mention"),
    }), params);
    expect(response.status).toBe(413);
    expect(mocks.enqueueMessage).not.toHaveBeenCalled();
  });

  it("reply rejects text over 4096 characters without creating a job", async () => {
    const response = await reply(request({ messageId: "message-1", message: "x".repeat(4097) }), params);
    expect(response.status).toBe(413);
    expect(mocks.enqueueMessage).not.toHaveBeenCalled();
  });

  it.each([
    { name: "send", post: send, body: { message: "Halo" } },
    { name: "reply", post: reply, body: { messageId: "message-1", message: "Halo" } },
  ] as const)("$name keeps normal messages queued", async ({ post, body }) => {
    const response = await post(request(body), params);
    expect(response.status).toBe(202);
    expect(mocks.enqueueMessage).toHaveBeenCalledTimes(1);
  });
});
