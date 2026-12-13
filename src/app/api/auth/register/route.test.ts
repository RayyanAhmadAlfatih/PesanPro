import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * Fokus tes ini: langkah terakhir pendaftaran membakar kode OTP di transaksi
 * yang sama dengan pembuatan akun, dan akun baru langsung duduk di paket
 * trial. Semua yang lambat (bcrypt, rate limit persisten) dimock.
 */
const mocks = vi.hoisted(() => {
  const tx = {
    user: { findUnique: vi.fn(), create: vi.fn() },
  };
  return {
    prisma: {
      systemConfig: { findUnique: vi.fn() },
      $transaction: vi.fn(),
    },
    tx,
    checkPersistentRateLimit: vi.fn(),
    getClientIp: vi.fn(() => "127.0.0.1"),
    rateLimitHeaders: vi.fn(() => ({})),
    recordAudit: vi.fn(),
    provisionDefaultSubscriptionInTransaction: vi.fn(),
    consumeVerifiedRegistrationOtp: vi.fn(),
  };
});

vi.mock("@/lib/prisma", () => ({ prisma: mocks.prisma }));
vi.mock("@/lib/rate-limit", () => ({
  checkPersistentRateLimit: mocks.checkPersistentRateLimit,
  getClientIp: mocks.getClientIp,
  rateLimitHeaders: mocks.rateLimitHeaders,
}));
vi.mock("@/lib/audit", () => ({ recordAudit: mocks.recordAudit }));
vi.mock("@/lib/billing", () => ({
  provisionDefaultSubscriptionInTransaction: mocks.provisionDefaultSubscriptionInTransaction,
}));
vi.mock("@/lib/registration-otp", () => ({
  consumeVerifiedRegistrationOtp: mocks.consumeVerifiedRegistrationOtp,
}));
vi.mock("bcryptjs", () => ({ default: { hash: vi.fn(async () => "hashed-password") } }));

import { POST } from "./route";

const BODY = {
  name: "Raka Pratama",
  email: "raka@example.com",
  code: "123456",
  password: "Rahasia12345",
  whatsappNumber: "081234567890",
};

function registerRequest(body: unknown = BODY) {
  return new NextRequest("http://localhost/api/auth/register", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });
}

const TRIAL_ENDS_AT = new Date("2026-12-25T00:00:00.000Z");

describe("POST /api/auth/register (alur trial)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.checkPersistentRateLimit.mockResolvedValue({ success: true });
    mocks.prisma.systemConfig.findUnique.mockResolvedValue({ enableRegistration: true });
    mocks.consumeVerifiedRegistrationOtp.mockResolvedValue(true);
    mocks.tx.user.findUnique.mockResolvedValue(null);
    mocks.tx.user.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      id: data.id,
      name: data.name,
      email: data.email,
    }));
    mocks.provisionDefaultSubscriptionInTransaction.mockResolvedValue({ trialEndsAt: TRIAL_ENDS_AT });
    mocks.prisma.$transaction.mockImplementation(async (fn: (tx: unknown) => unknown) => fn(mocks.tx));
  });

  it("membuat akun dengan trial dan membakar kode di transaksi yang sama", async () => {
    const response = await POST(registerRequest());
    expect(response.status).toBe(200);

    const body = await response.json();
    expect(body).toMatchObject({ success: true, trialEndsAt: TRIAL_ENDS_AT.toISOString() });

    expect(mocks.consumeVerifiedRegistrationOtp).toHaveBeenCalledWith(
      mocks.tx,
      expect.objectContaining({ email: "raka@example.com", code: "123456" }),
    );
    expect(mocks.tx.user.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        name: "Raka Pratama",
        email: "raka@example.com",
        whatsappNumber: "6281234567890",
      }),
    });
    expect(mocks.provisionDefaultSubscriptionInTransaction).toHaveBeenCalledWith(mocks.tx, expect.any(String));
    expect(mocks.recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "user.register", meta: { flow: "trial" } }),
    );
  });

  it("menolak kode yang tidak sesuai tanpa membuat akun", async () => {
    mocks.consumeVerifiedRegistrationOtp.mockResolvedValue(false);

    const response = await POST(registerRequest());
    expect(response.status).toBe(400);

    const body = await response.json();
    expect(body.code).toBe("OTP_INVALID");
    expect(mocks.tx.user.create).not.toHaveBeenCalled();
    expect(mocks.provisionDefaultSubscriptionInTransaction).not.toHaveBeenCalled();
  });

  it("menolak email yang ternyata sudah terdaftar", async () => {
    mocks.tx.user.findUnique.mockResolvedValue({ id: "user-lama" });

    const response = await POST(registerRequest());
    expect(response.status).toBe(409);

    const body = await response.json();
    expect(body.code).toBe("EMAIL_TAKEN");
    expect(mocks.tx.user.create).not.toHaveBeenCalled();
  });

  it("menjawab 409 saat keunikan email dilanggar di level database", async () => {
    const { Prisma } = await import("@prisma/client");
    mocks.tx.user.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
        code: "P2002",
        clientVersion: "5.22.0",
      }),
    );

    const response = await POST(registerRequest());
    expect(response.status).toBe(409);
    expect((await response.json()).code).toBe("EMAIL_TAKEN");
  });

  it("menolak saat pendaftaran ditutup admin", async () => {
    mocks.prisma.systemConfig.findUnique.mockResolvedValue({ enableRegistration: false });

    const response = await POST(registerRequest());
    expect(response.status).toBe(403);
    expect(mocks.consumeVerifiedRegistrationOtp).not.toHaveBeenCalled();
  });

  it("membatasi percobaan per IP", async () => {
    mocks.checkPersistentRateLimit.mockResolvedValue({ success: false, retryAfterMs: 60_000 });

    const response = await POST(registerRequest());
    expect(response.status).toBe(429);
    expect(mocks.consumeVerifiedRegistrationOtp).not.toHaveBeenCalled();
  });

  it("menolak isi formulir yang tidak lengkap", async () => {
    const response = await POST(registerRequest({ name: "R", email: "raka@example.com", code: "123456", password: "Rahasia12345" }));
    expect(response.status).toBe(400);
    expect(mocks.consumeVerifiedRegistrationOtp).not.toHaveBeenCalled();
  });

  it("menolak pendaftaran tanpa nomor WhatsApp", async () => {
    const response = await POST(registerRequest({ ...BODY, whatsappNumber: "" }));

    expect(response.status).toBe(400);
    expect((await response.json()).code).toBe("WHATSAPP_INVALID");
    expect(mocks.tx.user.create).not.toHaveBeenCalled();
  });

  it("menolak nomor WhatsApp yang tidak valid", async () => {
    const response = await POST(registerRequest({ ...BODY, whatsappNumber: "123" }));

    expect(response.status).toBe(400);
    expect((await response.json()).code).toBe("WHATSAPP_INVALID");
    expect(mocks.tx.user.create).not.toHaveBeenCalled();
  });
});
