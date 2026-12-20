import type { AccountStatus, Role } from "@prisma/client";
import { prisma } from "./prisma";
import { hashApiKey } from "./api-key";
import { isIpAllowed, parseApiKeyScopes, type ApiKeyScope } from "./api-key-service";

type ApiKeyUser = {
  id: string;
  email: string;
  name: string | null;
  role: Role;
  status: AccountStatus;
  ownerId: string | null;
  sessionVersion: number;
};

type ApiKeyContext = {
  apiKeyId?: string;
  apiKeyScopes?: ApiKeyScope[];
};

const apiKeyUserSelect = {
  id: true,
  email: true,
  name: true,
  role: true,
  status: true,
  ownerId: true,
  sessionVersion: true,
} as const;

export async function getUserByApiKey(apiKey: string, clientIp?: string): Promise<(ApiKeyUser & ApiKeyContext) | null> {
  const hashedKey = hashApiKey(apiKey);
  const now = new Date();
  const storedKey = await prisma.apiKey.findUnique({
    where: { keyHash: hashedKey },
    include: { user: { select: apiKeyUserSelect } },
  });
  if (
    storedKey &&
    !storedKey.revokedAt &&
    (!storedKey.expiresAt || storedKey.expiresAt > now) &&
    isIpAllowed(storedKey.ipAllowlist, clientIp) &&
    storedKey.user.status === "ACTIVE"
  ) {
    await prisma.apiKey.update({ where: { id: storedKey.id }, data: { lastUsedAt: now } });
    return { ...storedKey.user, apiKeyId: storedKey.id, apiKeyScopes: parseApiKeyScopes(storedKey.scopes) };
  }

  // Legacy User.apiKey credentials are no longer accepted (neither hashed nor
  // plaintext). Only explicitly issued, revocable ApiKey records may authenticate.
  return null;
}

/** Revalidate an existing socket without updating lastUsedAt on every poll. */
export async function getUserByApiKeyId(apiKeyId: string, clientIp?: string): Promise<(ApiKeyUser & ApiKeyContext) | null> {
  const storedKey = await prisma.apiKey.findUnique({
    where: { id: apiKeyId },
    include: { user: { select: apiKeyUserSelect } },
  });
  const now = new Date();
  if (
    storedKey &&
    !storedKey.revokedAt &&
    (!storedKey.expiresAt || storedKey.expiresAt > now) &&
    isIpAllowed(storedKey.ipAllowlist, clientIp) &&
    storedKey.user.status === "ACTIVE"
  ) {
    return { ...storedKey.user, apiKeyId: storedKey.id, apiKeyScopes: parseApiKeyScopes(storedKey.scopes) };
  }
  return null;
}
