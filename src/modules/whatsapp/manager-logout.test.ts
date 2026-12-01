import { beforeEach, describe, expect, it, vi } from "vitest";

// A dead session used to be a trap: the UI disabled Logout unless CONNECTED,
// and Baileys cannot send a logout frame through a closed socket. The owner
// must still be able to clear local credentials and get a fresh QR.
const mocks = vi.hoisted(() => ({
  sessionUpdate: vi.fn(),
  authDeleteMany: vi.fn(),
  transaction: vi.fn(),
  releaseLock: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    $transaction: mocks.transaction,
    session: { update: mocks.sessionUpdate, findUnique: vi.fn(), findMany: vi.fn(), updateMany: vi.fn() },
    authState: { deleteMany: mocks.authDeleteMany, count: vi.fn() },
  },
}));

vi.mock("./instance", () => ({ WhatsAppInstance: class {} }));
vi.mock("@/lib/session-alerts", () => ({ notifySessionOwner: vi.fn() }));
vi.mock("@/lib/session-runtime-lock", () => ({
  acquireSessionRuntimeLock: vi.fn(),
  createWorkerId: () => "worker-test",
  heartbeatSessionRuntimeLock: vi.fn(),
  releaseSessionRuntimeLock: mocks.releaseLock,
}));

import { WhatsAppManager } from "./manager";

describe("logout from a dead session", () => {
  let manager: WhatsAppManager;

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.transaction.mockImplementation(async (operations: Promise<unknown>[]) => Promise.all(operations));
    mocks.sessionUpdate.mockResolvedValue({});
    mocks.authDeleteMany.mockResolvedValue({ count: 3 });
    manager = WhatsAppManager.getInstance();
    manager.io = { to: () => ({ emit: vi.fn() }) } as never;
    (manager as unknown as { sessions: Map<string, unknown> }).sessions.clear();
  });

  it("clears stale credentials when a STOPPED session has no live socket", async () => {
    await manager.logoutSession("qa-dead-session");

    expect(mocks.transaction).toHaveBeenCalledTimes(1);
    expect(mocks.sessionUpdate).toHaveBeenCalledWith({
      where: { sessionId: "qa-dead-session" },
      data: { status: "LOGGED_OUT", qr: null },
    });
    expect(mocks.authDeleteMany).toHaveBeenCalledWith({ where: { sessionId: "qa-dead-session" } });
    expect(manager.getInstance("qa-dead-session")).toBeUndefined();
  });

  it("shuts down a dead instance before clearing credentials", async () => {
    const logout = vi.fn();
    const shutdown = vi.fn().mockResolvedValue(undefined);
    const instance = { socket: { ws: { isOpen: false }, logout }, shutdown, onRemovedFromManager: null };
    (manager as unknown as { sessions: Map<string, unknown> }).sessions.set("qa-dead-session", instance);

    await manager.logoutSession("qa-dead-session");

    expect(logout).not.toHaveBeenCalled();
    expect(shutdown).toHaveBeenCalledTimes(1);
    expect(mocks.authDeleteMany).toHaveBeenCalledTimes(1);
  });

  it("clears local credentials when a live socket fails mid-logout", async () => {
    const logout = vi.fn().mockRejectedValue(new Error("Connection Closed"));
    const shutdown = vi.fn().mockResolvedValue(undefined);
    const instance = { socket: { ws: { isOpen: true }, logout }, shutdown, isLoggingOut: false, onRemovedFromManager: null };
    (manager as unknown as { sessions: Map<string, unknown> }).sessions.set("qa-dead-session", instance);

    await expect(manager.logoutSession("qa-dead-session")).resolves.toBeUndefined();

    expect(logout).toHaveBeenCalledTimes(1);
    expect(instance.isLoggingOut).toBe(true);
    expect(shutdown).toHaveBeenCalledTimes(1);
    expect(mocks.authDeleteMany).toHaveBeenCalledTimes(1);
  });

  it("asks WhatsApp to unlink the device when the socket is usable", async () => {
    const logout = vi.fn().mockResolvedValue(undefined);
    const shutdown = vi.fn().mockResolvedValue(undefined);
    const instance = { socket: { ws: { isOpen: true }, logout }, shutdown, isLoggingOut: false, onRemovedFromManager: null };
    (manager as unknown as { sessions: Map<string, unknown> }).sessions.set("qa-dead-session", instance);

    await manager.logoutSession("qa-dead-session");

    expect(logout).toHaveBeenCalledTimes(1);
    expect(shutdown).not.toHaveBeenCalled();
    expect(mocks.authDeleteMany).not.toHaveBeenCalled();
  });
});
