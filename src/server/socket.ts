import { Server, Socket } from "socket.io";
import { decode } from "next-auth/jwt";
import { logger } from "../lib/logger";
import { getEnv } from "../lib/env";
import { getUserByApiKey, getUserByApiKeyId } from "../lib/api-key-auth";
import { prisma } from "../lib/prisma";
import {
  hoursToMs,
  isSessionAbsolutelyExpired,
  resolveSessionAbsoluteMaxHours,
} from "../lib/session-policy";
import {
  apiKeySessionRooms,
  canAuthenticateSocketApiKey,
} from "./socket-rooms";
import type { Role } from "@prisma/client";

const SESSION_COOKIE_NAMES = [
  "authjs.session-token",
  "__Secure-authjs.session-token",
  "next-auth.session-token",
  "__Secure-next-auth.session-token",
] as const;

export const SOCKET_REVALIDATION_INTERVAL_MS = 30_000;

type SocketAuthState = {
  role?: Role;
  userId?: string;
  authMethod?: "apiKey" | "session";
  apiKeyScopes?: string[];
  apiKeyId?: string;
  sessionVersion?: number;
  sessionStartedAt?: number | null;
  sessionExpiresAt?: number | null;
};

function getCookieValue(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return rest.join("=");
  }
  return null;
}

async function resolveUserFromSessionCookie(cookieHeader: string | undefined): Promise<SocketAuthState | null> {
  if (!cookieHeader) {
    return null;
  }

  for (const cookieName of SESSION_COOKIE_NAMES) {
    const token = getCookieValue(cookieHeader, cookieName);
    if (!token) {
      continue;
    }

    try {
      const payload = await decode({
        token,
        secret: getEnv().AUTH_SECRET,
        salt: cookieName,
      });

      const userId =
        typeof payload?.id === "string"
          ? payload.id
          : typeof payload?.sub === "string"
            ? payload.sub
            : null;

      if (!userId) {
        continue;
      }

      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { role: true, status: true, sessionVersion: true },
      });

      const tokenVersion = typeof payload?.sessionVersion === "number" ? payload.sessionVersion : 0;
      const sessionStartedAt = typeof payload?.sessionStartedAt === "number"
        ? payload.sessionStartedAt
        : typeof payload?.iat === "number" ? payload.iat * 1000 : Date.now();
      const sessionExpiresAt = typeof payload?.exp === "number" ? payload.exp * 1000 : null;
      const absoluteMaxMs = hoursToMs(resolveSessionAbsoluteMaxHours(String(getEnv().SESSION_ABSOLUTE_MAX_HOURS)));
      const now = Date.now();
      if (
        user?.status === "ACTIVE" &&
        user.sessionVersion === tokenVersion &&
        !isSessionAbsolutelyExpired(sessionStartedAt, now, absoluteMaxMs) &&
        (!sessionExpiresAt || now < sessionExpiresAt)
      ) {
        return {
          userId,
          role: user.role,
          authMethod: "session",
          sessionVersion: user.sessionVersion,
          sessionStartedAt,
          sessionExpiresAt,
        };
      }
    } catch (error) {
      logger.warn("Socket", `Failed to decode session cookie ${cookieName}:`, error);
    }
  }

  return null;
}

async function socketAuthIsValid(socket: Socket): Promise<boolean> {
  const data = socket.data as Record<string, unknown>;
  const userId = typeof data.userId === "string" ? data.userId : null;
  const authMethod = data.authMethod;
  const sessionVersion = typeof data.sessionVersion === "number" ? data.sessionVersion : null;
  if (!userId || sessionVersion === null || (authMethod !== "apiKey" && authMethod !== "session")) return false;

  if (authMethod === "apiKey") {
    const apiKeyId = typeof data.apiKeyId === "string" ? data.apiKeyId : null;
    if (!apiKeyId) return false;
    const user = await getUserByApiKeyId(apiKeyId, socket.handshake.address);
    if (!user || user.id !== userId || user.sessionVersion !== sessionVersion) return false;
    const scopes = user.apiKeyScopes ?? [];
    if (!canAuthenticateSocketApiKey(scopes)) return false;
    data.role = user.role;
    data.apiKeyScopes = scopes;
    return true;
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, status: true, sessionVersion: true },
  });
  const now = Date.now();
  const absoluteMaxMs = hoursToMs(resolveSessionAbsoluteMaxHours(String(getEnv().SESSION_ABSOLUTE_MAX_HOURS)));
  const sessionStartedAt = typeof data.sessionStartedAt === "number" ? data.sessionStartedAt : Date.now();
  data.sessionStartedAt = sessionStartedAt;
  const sessionExpiresAt = typeof data.sessionExpiresAt === "number" ? data.sessionExpiresAt : null;
  const valid = user?.status === "ACTIVE" &&
    user.sessionVersion === sessionVersion &&
    !isSessionAbsolutelyExpired(sessionStartedAt, now, absoluteMaxMs) &&
    (!sessionExpiresAt || now < sessionExpiresAt);
  if (valid) data.role = user.role;
  return valid;
}

async function disconnectIfInvalid(socket: Socket): Promise<boolean> {
  try {
    const valid = await socketAuthIsValid(socket);
    if (!valid) {
      socket.disconnect(true);
      return false;
    }
    return true;
  } catch {
    // Fail closed if auth cannot be revalidated; the socket can reconnect later.
    logger.warn("Socket", `Socket ${socket.id} failed authentication revalidation`);
    socket.disconnect(true);
    return false;
  }
}

export function setupSocket(io: Server) {
  const connectedSockets = new Set<Socket>();
  const revalidationTimer = setInterval(() => {
    for (const socket of connectedSockets) void disconnectIfInvalid(socket);
  }, SOCKET_REVALIDATION_INTERVAL_MS);
  revalidationTimer.unref();
  io.on("close", () => clearInterval(revalidationTimer));

  io.use(async (socket, next) => {
    try {
      const req = socket.request as unknown as { headers: Record<string, string | undefined> };
      const headers = req.headers ?? {};
      const cookieHeader = headers.cookie ?? "";
      const apiKey =
        (socket.handshake.auth as Record<string, unknown> | undefined)?.apiKey as string | undefined ??
        (headers["x-api-key"] as string | undefined) ??
        (headers["x-api-key".toLowerCase()] as string | undefined);

      if (apiKey && typeof apiKey === "string") {
        const user = await getUserByApiKey(apiKey, socket.handshake.address);
        const scopes = user?.apiKeyScopes ?? [];
        if (!user?.apiKeyId || !canAuthenticateSocketApiKey(scopes)) {
          return next(new Error("unauthorized: invalid api key"));
        }

        const data = socket.data as Record<string, unknown>;
        data.userId = user.id;
        data.role = user.role;
        data.authMethod = "apiKey";
        data.apiKeyScopes = scopes;
        data.apiKeyId = user.apiKeyId;
        data.sessionVersion = user.sessionVersion;
        return next();
      }

      const sessionUser = await resolveUserFromSessionCookie(cookieHeader);
      if (sessionUser?.userId && sessionUser.role) {
        const data = socket.data as Record<string, unknown>;
        data.userId = sessionUser.userId;
        data.role = sessionUser.role;
        data.authMethod = "session";
        data.sessionVersion = sessionUser.sessionVersion;
        data.sessionStartedAt = sessionUser.sessionStartedAt;
        data.sessionExpiresAt = sessionUser.sessionExpiresAt;
        return next();
      }

      return next(new Error("unauthorized"));
    } catch (e) {
      logger.error("Socket", "Auth middleware error:", e);
      return next(new Error("unauthorized"));
    }
  });

  io.on("connection", (socket: Socket) => {
    connectedSockets.add(socket);
    logger.info("Socket", "Client connected:", socket.id);

    socket.on("disconnect", () => {
      connectedSockets.delete(socket);
      logger.info("Socket", "Client disconnected:", socket.id);
    });

    // Join WA session room — requires ownership check
    socket.on("join-session", async (sessionId: string) => {
      if (!sessionId || typeof sessionId !== "string") return;
      if (!await disconnectIfInvalid(socket)) return;

      const data = socket.data as Record<string, unknown>;
      const userId = data.userId as string | undefined;
      const role = data.role as string | undefined;

      try {
        if (!userId || !role) {
          socket.emit("error", { message: "Unauthorized" });
          return;
        }

        // Loading api-auth during process bootstrap initializes Next request storage too early.
        const { canAccessSession } = await import("../lib/api-auth");
        const authorized = await canAccessSession(userId, role, sessionId);
        if (!authorized) {
          logger.warn("Socket", `Rejected join-session ${sessionId} for socket ${socket.id}: not authorized`);
          socket.emit("error", { message: "Forbidden: cannot access session" });
          return;
        }

        if (data.authMethod === "apiKey") {
          const rooms = apiKeySessionRooms(sessionId, (data.apiKeyScopes as string[] | undefined) ?? []);
          if (rooms.length === 0) {
            socket.emit("error", { message: "Forbidden: insufficient socket scope" });
            return;
          }
          for (const room of rooms) await socket.join(room);
          logger.debug("Socket", `Socket ${socket.id} joined scoped session rooms for ${sessionId}`);
        } else {
          await socket.join(sessionId);
          logger.debug("Socket", `Socket ${socket.id} joined session room: ${sessionId}`);
        }
      } catch (e) {
        logger.error("Socket", `Error handling join-session ${sessionId}:`, e);
      }
    });

    // Join user-specific room — only allow own userId
    socket.on("join-user-room", async (userId: string) => {
      if (!userId || typeof userId !== "string") return;
      if (!await disconnectIfInvalid(socket)) return;
      const data = socket.data as Record<string, unknown>;
      const authedUserId = data.userId as string | undefined;

      if (!authedUserId) {
        logger.warn("Socket", `Reject join-user-room ${userId}: unauthenticated`);
        socket.emit("error", { message: "Unauthorized" });
        return;
      }

      if (authedUserId !== userId) {
        logger.warn("Socket", `Rejected join-user-room ${userId}: authed as ${authedUserId}`);
        socket.emit("error", { message: "Forbidden: cannot join other user room" });
        return;
      }

      await socket.join(`user:${userId}`);
      logger.debug("Socket", `Socket ${socket.id} joined user room: user:${userId}`);
    });
  });
}
