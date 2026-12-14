import { beforeEach, describe, expect, it, vi } from "vitest";
import { EmailTransportError } from "./email-transport";

const mocks = vi.hoisted(() => ({
  prisma: {
    user: { findUnique: vi.fn() },
    systemConfig: { findUnique: vi.fn() },
    otpChallenge: { findFirst: vi.fn(), create: vi.fn(), updateMany: vi.fn(), update: vi.fn() },
    registrationOtp: { findUnique: vi.fn(), upsert: vi.fn(), updateMany: vi.fn(), update: vi.fn() },
    $transaction: vi.fn(),
  },
  logger: { info: vi.fn(), success: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
  checkPersistentRateLimit: vi.fn(),
  recordAudit: vi.fn(),
  sendLoginOtpEmail: vi.fn(),
  sendRegistrationOtpEmail: vi.fn(),
  isLoginOtpEmailConfigured: vi.fn(),
}));

vi.mock("./prisma", () => ({ prisma: mocks.prisma }));
vi.mock("./logger", () => ({ logger: mocks.logger }));
vi.mock("./env", () => ({ getEnv: () => ({ AUTH_SECRET: "a".repeat(32) }) }));
vi.mock("./rate-limit", () => ({ checkPersistentRateLimit: mocks.checkPersistentRateLimit }));
vi.mock("./audit", () => ({ recordAudit: mocks.recordAudit }));
vi.mock("./otp-email", () => ({
  isLoginOtpEmailConfigured: mocks.isLoginOtpEmailConfigured,
  sendLoginOtpEmail: mocks.sendLoginOtpEmail,
  sendRegistrationOtpEmail: mocks.sendRegistrationOtpEmail,
}));

import { requestLoginOtp } from "./otp-service";
import { requestRegistrationOtp } from "./registration-otp";

const actor = { ip: "127.0.0.1", userAgent: "vitest" };

function allRecordedArguments() {
  return JSON.stringify([
    mocks.prisma.otpChallenge.create.mock.calls,
    mocks.prisma.registrationOtp.upsert.mock.calls,
    mocks.recordAudit.mock.calls,
    mocks.logger.error.mock.calls,
    mocks.logger.info.mock.calls,
    mocks.logger.warn.mock.calls,
  ]);
}

describe("OTP tidak bocor lewat log, audit, atau nilai balik (#81)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.checkPersistentRateLimit.mockResolvedValue({ success: true, remaining: 1 });
    mocks.isLoginOtpEmailConfigured.mockReturnValue(true);
    mocks.prisma.$transaction.mockResolvedValue([]);
    mocks.sendLoginOtpEmail.mockResolvedValue(undefined);
    mocks.sendRegistrationOtpEmail.mockResolvedValue(undefined);
    mocks.prisma.otpChallenge.create.mockReturnValue({});
    mocks.prisma.registrationOtp.upsert.mockResolvedValue({});
    mocks.prisma.registrationOtp.findUnique.mockResolvedValue(null);
    mocks.prisma.systemConfig.findUnique.mockResolvedValue({ enableRegistration: true });
  });

  it("OTP login hanya dikirim ke email, disimpan sebagai hash, dan tidak muncul di nilai balik", async () => {
    mocks.prisma.user.findUnique.mockResolvedValue({ id: "user-1", email: "user@example.com", name: "User", status: "ACTIVE" });
    mocks.prisma.otpChallenge.findFirst.mockResolvedValue(null);

    const result = await requestLoginOtp({ ...actor, email: "user@example.com" });

    const sentCode = mocks.sendLoginOtpEmail.mock.calls[0][0].code as string;
    const stored = mocks.prisma.otpChallenge.create.mock.calls[0][0].data as Record<string, unknown>;

    expect(sentCode).toMatch(/^\d{6}$/);
    expect(result).toEqual({ ok: true, resendAfterMs: expect.any(Number) });
    expect(JSON.stringify(result)).not.toContain(sentCode);
    expect(stored).not.toHaveProperty("code");
    expect(String(stored.codeHash)).not.toBe(sentCode);
    expect(allRecordedArguments()).not.toContain(sentCode);
  });

  it("OTP pendaftaran juga hanya ke email dan tidak muncul di audit maupun log", async () => {
    mocks.prisma.user.findUnique.mockResolvedValue(null);

    const result = await requestRegistrationOtp({ ...actor, email: "baru@example.com" });

    const sentCode = mocks.sendRegistrationOtpEmail.mock.calls[0][0].code as string;
    const stored = mocks.prisma.registrationOtp.upsert.mock.calls[0][0].create as Record<string, unknown>;

    expect(result).toEqual({ ok: true, resendAfterMs: expect.any(Number) });
    expect(JSON.stringify(result)).not.toContain(sentCode);
    expect(stored).not.toHaveProperty("code");
    expect(String(stored.codeHash)).not.toBe(sentCode);
    expect(allRecordedArguments()).not.toContain(sentCode);
  });

  it("kegagalan kirim hanya mencatat kode transport, bukan kode OTP", async () => {
    mocks.prisma.user.findUnique.mockResolvedValue({ id: "user-1", email: "user@example.com", name: "User", status: "ACTIVE" });
    mocks.prisma.otpChallenge.findFirst.mockResolvedValue(null);
    mocks.sendLoginOtpEmail.mockRejectedValue(new EmailTransportError("SMTP_DELIVERY_FAILED"));

    const result = await requestLoginOtp({ ...actor, email: "user@example.com" });
    const auditMeta = mocks.recordAudit.mock.calls[0][0].meta as Record<string, unknown>;

    expect(result).toEqual({ ok: false, reason: "email_unavailable" });
    expect(auditMeta).toEqual({ code: "SMTP_DELIVERY_FAILED" });
    expect(JSON.stringify(result)).not.toMatch(/\d{6}/);
  });
});
