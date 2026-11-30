import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { Role } from "@prisma/client";

const mocks = vi.hoisted(() => ({
  getAuthenticatedUser: vi.fn(),
  createBroadcast: vi.fn(),
  commercialErrorResponse: vi.fn(),
}));

vi.mock("@/lib/api-auth", () => ({ getAuthenticatedUser: mocks.getAuthenticatedUser }));
vi.mock("@/lib/broadcast-service", () => ({ createBroadcast: mocks.createBroadcast }));
vi.mock("@/lib/commercial-errors", () => ({ commercialErrorResponse: mocks.commercialErrorResponse }));

import { POST } from "./route";

function request(key?: string) {
  const headers = new Headers({ "content-type": "application/json" });
  if (key !== undefined) headers.set("idempotency-key", key);
  return new NextRequest("http://localhost/api/messages/device-1/broadcast", {
    method: "POST",
    headers,
    body: JSON.stringify({ recipients: ["628123456789@s.whatsapp.net"], message: "Halo pelanggan" }),
  });
}

const params = { params: Promise.resolve({ sessionId: "device-1" }) };
const user = { id: "user-1", role: "USER" as Role, ownerId: null, apiKeyId: undefined };

describe("POST /api/messages/[sessionId]/broadcast", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getAuthenticatedUser.mockResolvedValue(user);
    mocks.commercialErrorResponse.mockReturnValue(null);
    mocks.createBroadcast.mockResolvedValue({
      broadcast: { id: "broadcast-1", progress: { total: 1 } },
      idempotent: false,
    });
  });

  it("rejects a legacy invalid idempotency key with 422 instead of minting a UUID", async () => {
    const response = await POST(request("bad!"), params);

    expect(response.status).toBe(422);
    await expect(response.json()).resolves.toMatchObject({ code: "INVALID_IDEMPOTENCY_KEY" });
    expect(mocks.createBroadcast).not.toHaveBeenCalled();
  });

  it("uses the supplied key verbatim and stays idempotent on replay", async () => {
    const key = "broadcast-key-12345";
    mocks.createBroadcast
      .mockResolvedValueOnce({ broadcast: { id: "broadcast-1", progress: { total: 1 } }, idempotent: false })
      .mockResolvedValueOnce({ broadcast: { id: "broadcast-1", progress: { total: 1 } }, idempotent: true });

    const first = await POST(request(key), params);
    const replay = await POST(request(key), params);

    expect(first.status).toBe(202);
    expect(replay.status).toBe(200);
    await expect(replay.json()).resolves.toMatchObject({
      data: { broadcastId: "broadcast-1", idempotent: true },
    });
    expect(mocks.createBroadcast.mock.calls.map(([, , createKey]) => createKey)).toEqual([key, key]);
  });

  it("rejects a missing key with the same 422 code", async () => {
    const response = await POST(request(), params);

    expect(response.status).toBe(422);
    await expect(response.json()).resolves.toMatchObject({ code: "INVALID_IDEMPOTENCY_KEY" });
  });
});
