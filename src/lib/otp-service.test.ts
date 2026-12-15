import { beforeEach, describe, expect, it, vi } from "vitest";
import crypto from "node:crypto";
import { _resetEnvCache } from "./env";

const mocks = vi.hoisted(() => ({
  prisma: {
    user: { findUnique: vi.fn() },
    otpChallenge: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
  },
  checkPersistentRateLimit: vi.fn(),
  recordAudit: vi.fn(),
}));

vi.mock("./prisma", () => ({ prisma: mocks.prisma }));
vi.mock("./rate-limit", () => ({ checkPersistentRateLimit: mocks.checkPersistentRateLimit }));
vi.mock("./audit", () => ({ recordAudit: mocks.recordAudit }));
vi.mock("./otp-email", () => ({
  isLoginOtpEmailConfigured: vi.fn(() => true),
  sendLoginOtpEmail: vi.fn(),
}));
vi.mock("./logger", () => ({ logger: { error: vi.fn() } }));
vi.mock("./email-transport", () => ({ EmailTransportError: class EmailTransportError extends Error {} }));

import { verifyLoginOtp } from "./otp-service";

function hashOf(code: string) {
  return crypto
    .createHmac("sha256", "a".repeat(32))
    .update(`pesanpro-otp-v1:${code}`, "utf8")
    .digest("hex");
}

function challenge(attempts = 0) {
  return {
    id: "challenge-1",
    userId: "user-1",
    email: "user@example.com",
    codeHash: hashOf("123456"),
    attempts,
    expiresAt: new Date(Date.now() + 600_000),
    consumedAt: null,
  };
}

describe("verifyLoginOtp atomic attempt claim", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("DATABASE_URL", "mysql://user:pass@localhost:3306/pesanpro");
    vi.stubEnv("AUTH_SECRET", "a".repeat(32));
    vi.stubEnv("ENCRYPTION_KEY", "b".repeat(64));
    vi.stubEnv("APP_NAME", "PesanPro");
    vi.stubEnv("BASE_URL", "https://pesanpro.example.com");
    vi.stubEnv("TZ", "Asia/Jakarta");
    _resetEnvCache();
    mocks.checkPersistentRateLimit.mockResolvedValue({ success: true });
  });

  it("claims one attempt atomically before comparing a wrong code", async () => {
    mocks.prisma.otpChallenge.findFirst.mockResolvedValue(challenge());
    mocks.prisma.otpChallenge.updateMany.mockResolvedValue({ count: 1 });
    mocks.prisma.otpChallenge.findUnique.mockResolvedValue({ attempts: 1 });

    const result = await verifyLoginOtp({ email: "user@example.com", code: "999999", ip: "1.1.1.1" });

    expect(result).toEqual({ ok: false, reason: "wrong_code", attemptsRemaining: 2 });
    expect(mocks.prisma.otpChallenge.updateMany).toHaveBeenCalledWith({
      where: {
        id: "challenge-1",
        consumedAt: null,
        expiresAt: { gt: expect.any(Date) },
        attempts: { lt: 3 },
      },
      data: { attempts: { increment: 1 } },
    });
    expect(mocks.prisma.otpChallenge.update).not.toHaveBeenCalled();
  });

  it("rejects a parallel guess that fails the atomic claim, even with the right code", async () => {
    mocks.prisma.otpChallenge.findFirst.mockResolvedValue(challenge());
    mocks.prisma.otpChallenge.updateMany.mockResolvedValue({ count: 0 });

    const result = await verifyLoginOtp({ email: "user@example.com", code: "123456", ip: "1.1.1.1" });

    expect(result).toEqual({ ok: false, reason: "attempts_exhausted", attemptsRemaining: 0 });
    expect(mocks.prisma.otpChallenge.updateMany).toHaveBeenCalledTimes(1);
    expect(mocks.prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it("still accepts the correct code on the last claimed attempt", async () => {
    mocks.prisma.otpChallenge.findFirst.mockResolvedValue(challenge(2));
    mocks.prisma.otpChallenge.updateMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 1 });
    mocks.prisma.user.findUnique.mockResolvedValue({
      id: "user-1",
      email: "user@example.com",
      status: "ACTIVE",
    });

    const result = await verifyLoginOtp({ email: "user@example.com", code: "123456", ip: "1.1.1.1" });

    expect(result).toEqual({ ok: true, userId: "user-1" });
  });
});
