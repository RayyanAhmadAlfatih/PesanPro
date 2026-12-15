import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  prisma: {
    user: { findUnique: vi.fn() },
    passwordResetToken: { deleteMany: vi.fn(), create: vi.fn(), findUnique: vi.fn() },
    $transaction: vi.fn(),
  },
  sendSmtpEmail: vi.fn(),
  loggerError: vi.fn(),
}));

vi.mock("./prisma", () => ({ prisma: mocks.prisma }));
vi.mock("./logger", () => ({ logger: { error: mocks.loggerError, warn: vi.fn(), info: vi.fn() } }));
vi.mock("./email-transport", () => ({ sendSmtpEmail: mocks.sendSmtpEmail }));

import bcrypt from "bcryptjs";
import { checkPasswordResetToken, consumePasswordReset, requestPasswordReset } from "./password-reset";

const activeUser = { id: "user-1", email: "user@example.com", status: "ACTIVE" };

function stubTransportEnv(input: { smtp?: boolean; resend?: boolean }) {
  vi.stubEnv("SMTP_HOST", input.smtp ? "smtp.example.com" : "");
  vi.stubEnv("SMTP_FROM", input.smtp ? "PesanPro <no-reply@example.com>" : "");
  vi.stubEnv("RESEND_API_KEY", input.resend ? "re_test_key" : "");
  vi.stubEnv("PASSWORD_RESET_FROM", input.resend ? "PesanPro <no-reply@example.com>" : "");
}

describe("password reset delivery", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("BASE_URL", "https://pesanpro.example.com");
    mocks.prisma.user.findUnique.mockResolvedValue(activeUser);
    mocks.prisma.$transaction.mockResolvedValue([]);
    mocks.sendSmtpEmail.mockResolvedValue(undefined);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true }));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("delivers over SMTP when only SMTP is configured", async () => {
    stubTransportEnv({ smtp: true });

    await expect(requestPasswordReset("user@example.com")).resolves.toEqual({ accepted: true });

    expect(mocks.sendSmtpEmail).toHaveBeenCalledTimes(1);
    expect(fetch).not.toHaveBeenCalled();
    expect(mocks.loggerError).not.toHaveBeenCalled();
  });

  it("sends the reset link in the SMTP plain-text and HTML bodies", async () => {
    stubTransportEnv({ smtp: true });

    await requestPasswordReset("user@example.com");

    const message = mocks.sendSmtpEmail.mock.calls[0][0];
    expect(message.textBody.length).toBeGreaterThan(100);
    expect(message.textBody).toContain("https://pesanpro.example.com/auth/reset-password?token=");
    expect(message.htmlBody).toContain("https://pesanpro.example.com/auth/reset-password?token=");
  });

  it("delivers over Resend when only Resend is configured", async () => {
    stubTransportEnv({ resend: true });

    await expect(requestPasswordReset("user@example.com")).resolves.toEqual({ accepted: true });

    expect(fetch).toHaveBeenCalledWith(
      "https://api.resend.com/emails",
      expect.objectContaining({ method: "POST" }),
    );
    expect(mocks.sendSmtpEmail).not.toHaveBeenCalled();
    expect(mocks.loggerError).not.toHaveBeenCalled();

    const payload = JSON.parse((fetch as ReturnType<typeof vi.fn>).mock.calls[0][1].body);
    expect(payload.text).toContain("https://pesanpro.example.com/auth/reset-password?token=");
    expect(payload.html).toContain("https://pesanpro.example.com/auth/reset-password?token=");
  });

  it("prefers SMTP when both transports are configured", async () => {
    stubTransportEnv({ smtp: true, resend: true });

    await requestPasswordReset("user@example.com");

    expect(mocks.sendSmtpEmail).toHaveBeenCalledTimes(1);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("keeps the response enumeration-safe and logs when no transport exists", async () => {
    stubTransportEnv({});

    await expect(requestPasswordReset("user@example.com")).resolves.toEqual({ accepted: true });

    expect(mocks.sendSmtpEmail).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
    expect(mocks.loggerError).toHaveBeenCalledWith(
      "Auth",
      expect.stringContaining("no email transport is configured"),
    );
  });
});

describe("password reset token precheck dan reuse (#35, #36)", () => {
  const secret = "a".repeat(48);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("token aktif lolos precheck, token bekas/kedaluwarsa tidak", async () => {
    mocks.prisma.passwordResetToken.findUnique.mockResolvedValue({
      usedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
    });
    await expect(checkPasswordResetToken(secret)).resolves.toBe(true);

    mocks.prisma.passwordResetToken.findUnique.mockResolvedValue({
      usedAt: new Date(),
      expiresAt: new Date(Date.now() + 60_000),
    });
    await expect(checkPasswordResetToken(secret)).resolves.toBe(false);
    await expect(checkPasswordResetToken("pendek")).resolves.toBe(false);
  });

  it("password baru yang sama dengan yang sekarang ditolak tanpa consume token", async () => {
    const currentHash = await bcrypt.hash("PasswordLama123", 4);
    mocks.prisma.passwordResetToken.findUnique.mockResolvedValue({
      usedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      userId: "user-1",
    });
    mocks.prisma.user.findUnique.mockResolvedValue({ password: currentHash });

    await expect(consumePasswordReset(secret, "PasswordLama123")).resolves.toEqual({
      success: false,
      reason: "password_reuse",
    });
    expect(mocks.prisma.$transaction).not.toHaveBeenCalled();
  });
});
