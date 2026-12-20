import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Server } from "socket.io";

const mocks = vi.hoisted(() => ({
  getUserByApiKey: vi.fn(),
  canAccessSession: vi.fn(),
  decode: vi.fn(),
  findUnique: vi.fn(),
}));

vi.mock("../lib/api-key-auth", () => ({ getUserByApiKey: mocks.getUserByApiKey }));
vi.mock("../lib/api-auth", () => ({ canAccessSession: mocks.canAccessSession }));
vi.mock("../lib/prisma", () => ({ prisma: { user: { findUnique: mocks.findUnique } } }));
vi.mock("../lib/env", () => ({ getEnv: () => ({ AUTH_SECRET: "test-only-secret" }) }));
vi.mock("../lib/logger", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn(), success: vi.fn() },
}));
vi.mock("next-auth/jwt", () => ({ decode: mocks.decode }));

import { setupSocket } from "./socket";
import { apiKeySessionRooms, emitSessionEvent } from "./socket-rooms";

type Handler = (...args: unknown[]) => unknown;

function socketHarness() {
  let middleware: Handler | undefined;
  let connection: Handler | undefined;
  const io = {
    use: vi.fn((handler: Handler) => { middleware = handler; }),
    on: vi.fn((event: string, handler: Handler) => {
      if (event === "connection") connection = handler;
    }),
  };
  setupSocket(io as unknown as Server);

  const handlers: Record<string, Handler> = {};
  const socket = {
    id: "socket-test",
    handshake: { auth: {} as Record<string, string>, address: "127.0.0.1" },
    request: { headers: {} as Record<string, string> },
    data: {} as Record<string, unknown>,
    on: vi.fn((event: string, handler: Handler) => { handlers[event] = handler; }),
    join: vi.fn(async () => undefined),
    emit: vi.fn(),
  };

  return {
    socket,
    handlers,
    authenticate: async () => {
      const next = vi.fn();
      await middleware?.(socket, next);
      connection?.(socket);
      return next;
    },
  };
}

function emitterHarness() {
  const emit = vi.fn();
  const to = vi.fn(() => ({ emit }));
  return { io: { to }, emit, to };
}

describe("Socket.IO session scopes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.canAccessSession.mockResolvedValue(true);
  });

  it("does not grant message or pairing rooms to a device:read-only API key", async () => {
    mocks.getUserByApiKey.mockResolvedValue({
      id: "user-1", role: "USER", apiKeyScopes: ["device:read"],
    });
    const { socket, handlers, authenticate } = socketHarness();
    socket.handshake.auth.apiKey = "test-api-key";

    const next = await authenticate();
    expect(next).toHaveBeenCalledWith();
    await handlers["join-session"]("session-1");

    expect(socket.join).not.toHaveBeenCalled();
    expect(socket.emit).toHaveBeenCalledWith("error", { message: "Forbidden: insufficient socket scope" });
    expect(apiKeySessionRooms("session-1", ["device:read"])).toEqual([]);
  });

  it("keeps message and device rooms separate for correctly scoped API keys", async () => {
    mocks.getUserByApiKey.mockResolvedValue({
      id: "user-1", role: "USER", apiKeyScopes: ["message:read", "device:write"],
    });
    const { socket, handlers, authenticate } = socketHarness();
    socket.handshake.auth.apiKey = "test-api-key";

    await authenticate();
    await handlers["join-session"]("session-1");

    expect(socket.join).toHaveBeenCalledWith("session-1:messages");
    expect(socket.join).toHaveBeenCalledWith("session-1:device");
    expect(socket.join).not.toHaveBeenCalledWith("session-1");
  });

  it("keeps browser session access on the original room", async () => {
    mocks.decode.mockResolvedValue({ id: "user-1", sessionVersion: 1 });
    mocks.findUnique.mockResolvedValue({ role: "USER", status: "ACTIVE", sessionVersion: 1 });
    const { socket, handlers, authenticate } = socketHarness();
    socket.request.headers.cookie = "authjs.session-token=test-cookie";

    const next = await authenticate();
    expect(next).toHaveBeenCalledWith();
    await handlers["join-session"]("session-1");

    expect(socket.join).toHaveBeenCalledWith("session-1");
  });

  it("emits message and device events only to their scoped rooms in addition to browser room", () => {
    const message = emitterHarness();
    emitSessionEvent(message.io as unknown as Server, "session-1", "message.upsert", { messages: [] }, "message");
    expect(message.to).toHaveBeenCalledWith("session-1");
    expect(message.to).toHaveBeenCalledWith("session-1:messages");

    const device = emitterHarness();
    emitSessionEvent(device.io as unknown as Server, "session-1", "connection.update", { qr: null }, "device");
    expect(device.to).toHaveBeenCalledWith("session-1");
    expect(device.to).toHaveBeenCalledWith("session-1:device");
  });
});
