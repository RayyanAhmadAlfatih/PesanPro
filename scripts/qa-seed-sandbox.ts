/* QA seed for the sandbox database: one tenant, one plan, one session, one API key. */
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { EntitlementFeature, PrismaClient } from "@prisma/client";
import { buildApiKeyPreview, generateApiKey, hashApiKey } from "../src/lib/api-key";

if (process.env.NODE_ENV === "production" || process.env.PESANPRO_QA_SANDBOX !== "true") {
  throw new Error("QA seed requires PESANPRO_QA_SANDBOX=true and a non-production environment");
}

function requiredEnv(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
}

const tenantEmail = requiredEnv("QA_TENANT_EMAIL");
const adminEmail = requiredEnv("QA_ADMIN_EMAIL");

const prisma = new PrismaClient();

async function main() {

  const existingTenant = await prisma.user.findUnique({ where: { email: tenantEmail } });
  if (existingTenant) {
    console.log("Seed already applied");
    return;
  }

  const planEntitlements: Array<{ feature: EntitlementFeature; enabled: boolean; limitValue: bigint | null }> = [
    { feature: "API_ACCESS", enabled: true, limitValue: null },
    { feature: "API_KEYS", enabled: true, limitValue: BigInt(10) },
    { feature: "DEVICES", enabled: true, limitValue: BigInt(3) },
    { feature: "MESSAGES_MONTHLY", enabled: true, limitValue: BigInt(12000) },
    { feature: "API_REQUESTS_MONTHLY", enabled: true, limitValue: null },
    { feature: "API_REQUESTS_PER_MINUTE", enabled: true, limitValue: BigInt(60) },
    { feature: "SCHEDULED_MESSAGES", enabled: true, limitValue: BigInt(100) },
    { feature: "BROADCASTS_MONTHLY", enabled: true, limitValue: BigInt(20) },
    { feature: "BROADCAST_RECIPIENTS_PER_BATCH", enabled: true, limitValue: BigInt(500) },
    { feature: "BROADCAST_MIN_DELAY_MS", enabled: true, limitValue: BigInt(2000) },
    { feature: "AUTOREPLY_RULES", enabled: true, limitValue: BigInt(10) },
    { feature: "WEBHOOKS", enabled: true, limitValue: BigInt(5) },
    { feature: "MEDIA_STORAGE_BYTES", enabled: true, limitValue: BigInt(5 * 1024 * 1024 * 1024) },
    { feature: "MEDIA_MAX_UPLOAD_BYTES", enabled: true, limitValue: BigInt(75 * 1024 * 1024) },
  ];

  const plan = await prisma.plan.upsert({
    where: { code: "BISNIS" },
    update: {},
    create: {
      code: "BISNIS",
      name: "Bisnis",
      description: "QA plan",
      priceMonthly: "49000",
      priceYearly: "490000",
      currency: "IDR",
      isActive: true,
      isDefault: false,
      entitlements: { create: planEntitlements },
    },
  });

  const entitlementCount = await prisma.entitlement.count({ where: { planId: plan.id } });
  if (entitlementCount === 0) {
    for (const entitlement of planEntitlements) {
      await prisma.entitlement.create({ data: { planId: plan.id, ...entitlement } });
    }
  }

  const tenantPassword = crypto.randomBytes(32).toString("base64url");
  const adminPassword = crypto.randomBytes(32).toString("base64url");
  const tenantPasswordHash = await bcrypt.hash(tenantPassword, 10);
  const tenant = await prisma.user.create({
    data: {
      email: tenantEmail,
      name: "QA Tenant",
      password: tenantPasswordHash,
      role: "USER",
      status: "ACTIVE",
      subscription: {
        create: {
          planId: plan.id,
          status: "ACTIVE",
          startsAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
          endsAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
          graceEndsAt: null,
          trialEndsAt: null,
        },
      },
    },
  });

  await prisma.user.create({
    data: {
      email: adminEmail,
      name: "QA Admin",
      password: await bcrypt.hash(adminPassword, 10),
      role: "SUPERADMIN",
      status: "ACTIVE",
    },
  });

  const session = await prisma.session.create({
    data: {
      userId: tenant.id,
      name: "CS QA Utama",
      sessionId: "cs-qa-1",
      status: "STOPPED",
    },
  });

  const rawApiKey = generateApiKey();
  const scopes = [
    "message:send", "message:read", "media:read", "media:write",
    "schedule:read", "schedule:write", "broadcast:read", "broadcast:write",
    "autoreply:read", "autoreply:write", "webhook:read", "webhook:write",
  ];
  await prisma.apiKey.create({
    data: {
      userId: tenant.id,
      name: "QA full scope",
      keyHash: hashApiKey(rawApiKey),
      preview: buildApiKeyPreview(rawApiKey),
      scopes,
      ipAllowlist: undefined,
    },
  });

  console.log(JSON.stringify({ tenantId: tenant.id, sessionId: session.id, apiKeyPreview: buildApiKeyPreview(rawApiKey) }));
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
