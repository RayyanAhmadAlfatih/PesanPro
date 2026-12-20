import type { Server } from "socket.io";

export type SessionEventScope = "message" | "device";

export function messageSessionRoom(sessionId: string) {
  return `${sessionId}:messages`;
}

export function deviceSessionRoom(sessionId: string) {
  return `${sessionId}:device`;
}

/**
 * API keys can open a socket only when they have at least one scope that is
 * meaningful for a session room. A device:read-only key may authenticate, but
 * it is not granted access to message or pairing rooms.
 */
export function canAuthenticateSocketApiKey(scopes: readonly string[]) {
  return scopes.some((scope) =>
    scope === "device:read" || scope === "device:write" || scope === "message:read"
  );
}

/** Browser sessions use the original room; API keys use only scoped rooms. */
export function apiKeySessionRooms(sessionId: string, scopes: readonly string[]) {
  const rooms: string[] = [];
  if (scopes.includes("message:read")) rooms.push(messageSessionRoom(sessionId));
  if (scopes.includes("device:write")) rooms.push(deviceSessionRoom(sessionId));
  return rooms;
}

/**
 * Keep the original browser room and add a separate room for scoped API keys.
 * API keys never join the original room, so an event cannot leak through it.
 */
export function emitSessionEvent(
  io: Server | null | undefined,
  sessionId: string,
  event: string,
  payload: unknown,
  scope: SessionEventScope,
) {
  if (!io) return;
  const scopedRoom = scope === "message" ? messageSessionRoom(sessionId) : deviceSessionRoom(sessionId);
  io.to(sessionId).emit(event, payload);
  io.to(scopedRoom).emit(event, payload);
}
