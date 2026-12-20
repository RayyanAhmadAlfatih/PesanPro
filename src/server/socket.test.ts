import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Server } from "socket.io";

const mocks = vi.hoisted(() => ({
  getUserByApiKey: vi.fn(),
  getUserByApiKeyId: vi.fn(),
  canAccessSession: vi.fn(),
  decode: vi.fn(),
  findUnique: vi.fn(),
}));

vi.mock("../lib/api-key-auth", () => ({
  getUserByApiKey: mocks.getUserByApiKey,
  getUserByApiKeyId: mocks.getUserByApiKeyId,
}));
vi.mock("../lib/api-auth", () => ({ canAccessSession: mocks.canAccessSession }));
vi.mock("../lib/prisma", () => ({ prisma: { user: { findUnique: mocks.findUnique } } }));
vi.mock("../lib/env", () => ({
  getEnv: () => ({ AUTH_SECRET: "test-only-secret", SESSION_ABSOLUTE_MAX_HOURS: "1" }),
}));
vi.mock("../lib/logger", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn(), success: vi.fn() },
}));
vi.mock("next-auth/jwt", () => ({ decode: mocks.decode }));

import { setupSocket, SOCKET_REVALIDATION_INTERVAL_MS } from "./socket";
import { apiKeySessionRooms, emitSessionEvent } from "./socket-rooms";

type Handler = (...args: unknown[]) => unknown;

const socketCleanups: Array<() => void> = [];

function socketHarness() {
  let middleware: Handler | undefined;
  let connection: Handler | undefined;
  let close: Handler | undefined;
  const io = {
    use: vi.fn((handler: Handler) => { middleware = handler; }),
    on: vi.fn((event: string, handler: Handler) => {
      if (event === "connection") connection = handler;
      if (event === "close") close = handler;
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
    disconnect: vi.fn(() => { handlers["disconnect"]?.(); }),
  };

  const harness = {
    socket,
    handlers,
    authenticate: async () => {
      const next = vi.fn();
      await middleware?.(socket, next);
      connection?.(socket);
      return next;
    },
    close: () => close?.(),
  };
  socketCleanups.push(harness.close);
  return harness;
}

function emitterHarness() {
  const emit = vi.fn();
  const to = vi.fn(() => ({ emit }));
  return { io: { to }, emit, to };
}

function apiKeyUser(scopes: string[]) {
  return {
    id: "user-1",
    role: "USER",
    status: "ACTIVE",
    sessionVersion: 1,
    apiKeyId: "key-1",
    apiKeyScopes: scopes,
  };
}

describe("Socket.IO session scopes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.canAccessSession.mockResolvedValue(true);
  });

  afterEach(() => {
    for (const cleanup of socketCleanups.splice(0)) cleanup();
    vi.useRealTimers();
  });

  it("does not grant message or pairing rooms to a device:read-only API key", async () => {
    const user = apiKeyUser(["device:read"]);
    mocks.getUserByApiKey.mockResolvedValue(user);
    mocks.getUserByApiKeyId.mockResolvedValue(user);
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
    const user = apiKeyUser(["message:read", "device:write"]);
    mocks.getUserByApiKey.mockResolvedValue(user);
    mocks.getUserByApiKeyId.mockResolvedValue(user);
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

  it("disconnects a browser socket when the absolute session cap passes", async () => {
    vi.useFakeTimers();
    const startedAt = Date.now() - 59 * 60 * 1000;
    mocks.decode.mockResolvedValue({ id: "user-1", sessionVersion: 1, sessionStartedAt: startedAt });
    mocks.findUnique.mockResolvedValue({ role: "USER", status: "ACTIVE", sessionVersion: 1 });
    const { socket, authenticate } = socketHarness();
    socket.request.headers.cookie = "authjs.session-token=test-cookie";

    await authenticate();
    expect(socket.disconnect).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2 * 60 * 1000);

    expect(socket.disconnect).toHaveBeenCalledWith(true);
  });

  it("disconnects a browser socket when sessionVersion changes", async () => {
    mocks.decode.mockResolvedValue({ id: "user-1", sessionVersion: 1 });
    mocks.findUnique
      .mockResolvedValueOnce({ role: "USER", status: "ACTIVE", sessionVersion: 1 })
      .mockResolvedValueOnce({ role: "USER", status: "ACTIVE", sessionVersion: 2 });
    const { socket, handlers, authenticate } = socketHarness();
    socket.request.headers.cookie = "authjs.session-token=test-cookie";

    await authenticate();
    await handlers["join-session"]("session-1");

    expect(socket.disconnect).toHaveBeenCalledWith(true);
    expect(socket.join).not.toHaveBeenCalled();
  });

  it("disconnects a browser socket when the account is no longer active", async () => {
    mocks.decode.mockResolvedValue({ id: "user-1", sessionVersion: 1 });
    mocks.findUnique
      .mockResolvedValueOnce({ role: "USER", status: "ACTIVE", sessionVersion: 1 })
      .mockResolvedValueOnce({ role: "USER", status: "DISABLED", sessionVersion: 1 });
    const { socket, handlers, authenticate } = socketHarness();
    socket.request.headers.cookie = "authjs.session-token=test-cookie";

    await authenticate();
    await handlers["join-session"]("session-1");

    expect(socket.disconnect).toHaveBeenCalledWith(true);
  });

  it("keeps a valid browser socket connected during periodic revalidation", async () => {
    vi.useFakeTimers();
    mocks.decode.mockResolvedValue({ id: "user-1", sessionVersion: 1, sessionStartedAt: Date.now() });
    mocks.findUnique.mockResolvedValue({ role: "USER", status: "ACTIVE", sessionVersion: 1 });
    const { socket, authenticate } = socketHarness();
    socket.request.headers.cookie = "authjs.session-token=test-cookie";

    await authenticate();
    await vi.advanceTimersByTimeAsync(SOCKET_REVALIDATION_INTERVAL_MS);

    expect(socket.disconnect).not.toHaveBeenCalled();
  });

  it("disconnects an API key socket after the key is revoked", async () => {
    vi.useFakeTimers();
    const user = apiKeyUser(["message:read"]);
    mocks.getUserByApiKey.mockResolvedValue(user);
    mocks.getUserByApiKeyId.mockResolvedValue(user);
    const { socket, authenticate } = socketHarness();
    socket.handshake.auth.apiKey = "test-api-key";

    await authenticate();
    mocks.getUserByApiKeyId.mockResolvedValue(null);
    await vi.advanceTimersByTimeAsync(SOCKET_REVALIDATION_INTERVAL_MS);

    expect(socket.disconnect).toHaveBeenCalledWith(true);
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
