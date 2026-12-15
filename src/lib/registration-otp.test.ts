import { beforeEach, describe, expect, it, vi } from "vitest";
import crypto from "node:crypto";
import { _resetEnvCache } from "./env";

const mocks = vi.hoisted(() => ({
  prisma: {
    user: { findUnique: vi.fn() },
    systemConfig: { findUnique: vi.fn() },
    registrationOtp: {
      findUnique: vi.fn(),
      upsert: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
  },
  checkPersistentRateLimit: vi.fn(),
  recordAudit: vi.fn(),
  isLoginOtpEmailConfigured: vi.fn(),
  sendRegistrationOtpEmail: vi.fn(),
}));

vi.mock("./prisma", () => ({ prisma: mocks.prisma }));
vi.mock("./rate-limit", () => ({ checkPersistentRateLimit: mocks.checkPersistentRateLimit }));
vi.mock("./audit", () => ({ recordAudit: mocks.recordAudit }));
vi.mock("./otp-email", () => ({
  isLoginOtpEmailConfigured: mocks.isLoginOtpEmailConfigured,
  sendRegistrationOtpEmail: mocks.sendRegistrationOtpEmail,
}));
vi.mock("./logger", () => ({ logger: { error: vi.fn() } }));
vi.mock("./email-transport", () => ({ EmailTransportError: class EmailTransportError extends Error {} }));

import {
  consumeVerifiedRegistrationOtp,
  requestRegistrationOtp,
  verifyRegistrationOtp,
} from "./registration-otp";

const NOW = new Date("2026-12-11T00:00:00.000Z");

// Konteks HMAC yang sama dengan otp-policy, supaya hash di tes identik dengan
// hash yang dibuat lib.
const HMAC_CONTEXT = "pesanpro-otp-v1";

function hashOf(code: string) {
  return crypto.createHmac("sha256", "a".repeat(32)).update(`${HMAC_CONTEXT}:${code}`, "utf8").digest("hex");
}

describe("requestRegistrationOtp", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("DATABASE_URL", "mysql://test:test@localhost:3306/test");
    vi.stubEnv("AUTH_SECRET", "a".repeat(32));
    vi.stubEnv("ENCRYPTION_KEY", "b".repeat(64));
    vi.stubEnv("APP_NAME", "PesanPro");
    vi.stubEnv("BASE_URL", "https://pesanpro.example.com");
    vi.stubEnv("TZ", "Asia/Jakarta");
    _resetEnvCache();
    mocks.checkPersistentRateLimit.mockResolvedValue({ success: true });
    mocks.isLoginOtpEmailConfigured.mockReturnValue(true);
    mocks.prisma.user.findUnique.mockResolvedValue(null);
    mocks.prisma.systemConfig.findUnique.mockResolvedValue({ enableRegistration: true });
    mocks.prisma.registrationOtp.findUnique.mockResolvedValue(null);
    mocks.prisma.registrationOtp.upsert.mockResolvedValue({});
    mocks.sendRegistrationOtpEmail.mockResolvedValue(undefined);
  });

  it("mengirim kode dan menyimpan HMAC-nya, bukan kode aslinya", async () => {
    const result = await requestRegistrationOtp({ email: "baru@example.com", ip: "1.1.1.1", now: NOW });

    expect(result).toEqual({ ok: true, resendAfterMs: 60_000 });
    expect(mocks.prisma.registrationOtp.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { email: "baru@example.com" },
        create: expect.objectContaining({ email: "baru@example.com", expiresAt: expect.any(Date) }),
      }),
    );
    const createData = mocks.prisma.registrationOtp.upsert.mock.calls[0][0].create;
    expect(createData.codeHash).not.toBe(expect.any(String));
    expect(createData.codeHash).toHaveLength(64);
    expect(mocks.sendRegistrationOtpEmail).toHaveBeenCalledWith({
      toEmail: "baru@example.com",
      code: expect.stringMatching(/^\d{6}$/),
    });
  });

  it("menolak email yang sudah terdaftar tanpa mengirim apa pun", async () => {
    mocks.prisma.user.findUnique.mockResolvedValue({ id: "user-lama" });

    const result = await requestRegistrationOtp({ email: "lama@example.com", ip: "1.1.1.1", now: NOW });

    expect(result).toEqual({ ok: false, reason: "email_taken" });
    expect(mocks.prisma.registrationOtp.upsert).not.toHaveBeenCalled();
    expect(mocks.sendRegistrationOtpEmail).not.toHaveBeenCalled();
  });

  it("menahan kirim ulang selama masa cooldown", async () => {
    mocks.prisma.registrationOtp.findUnique.mockResolvedValue({
      lastSentAt: new Date(NOW.getTime() - 30_000),
    });

    const result = await requestRegistrationOtp({ email: "baru@example.com", ip: "1.1.1.1", now: NOW });

    expect(result).toEqual({ ok: false, reason: "cooldown", retryAfterMs: 30_000 });
  });

  it("menolak saat pendaftaran ditutup", async () => {
    mocks.prisma.systemConfig.findUnique.mockResolvedValue({ enableRegistration: false });

    const result = await requestRegistrationOtp({ email: "baru@example.com", ip: "1.1.1.1", now: NOW });

    expect(result).toEqual({ ok: false, reason: "registration_disabled" });
  });

  it("menolak saat SMTP belum dikonfigurasi", async () => {
    mocks.isLoginOtpEmailConfigured.mockReturnValue(false);

    const result = await requestRegistrationOtp({ email: "baru@example.com", ip: "1.1.1.1", now: NOW });

    expect(result).toEqual({ ok: false, reason: "email_unavailable" });
  });
});

describe("verifyRegistrationOtp", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("DATABASE_URL", "mysql://test:test@localhost:3306/test");
    vi.stubEnv("AUTH_SECRET", "a".repeat(32));
    vi.stubEnv("ENCRYPTION_KEY", "b".repeat(64));
    vi.stubEnv("APP_NAME", "PesanPro");
    vi.stubEnv("BASE_URL", "https://pesanpro.example.com");
    vi.stubEnv("TZ", "Asia/Jakarta");
    _resetEnvCache();
    mocks.checkPersistentRateLimit.mockResolvedValue({ success: true });
  });

  it("menandai kode yang sesuai sebagai terverifikasi", async () => {
    mocks.prisma.registrationOtp.findUnique.mockResolvedValue({
      codeHash: hashOf("123456"),
      attempts: 0,
      expiresAt: new Date(NOW.getTime() + 600_000),
      verifiedAt: null,
      consumedAt: null,
    });
    mocks.prisma.registrationOtp.updateMany.mockResolvedValue({ count: 1 });

    const result = await verifyRegistrationOtp({ email: "baru@example.com", code: "123456", ip: "1.1.1.1", now: NOW });

    expect(result).toEqual({ ok: true });
    // Kesempatan diklaim atomik dulu, baru kode ditandai terverifikasi.
    expect(mocks.prisma.registrationOtp.updateMany).toHaveBeenNthCalledWith(1, {
      where: {
        email: "baru@example.com",
        verifiedAt: null,
        consumedAt: null,
        expiresAt: { gt: NOW },
        attempts: { lt: 3 },
      },
      data: { attempts: { increment: 1 } },
    });
    expect(mocks.prisma.registrationOtp.updateMany).toHaveBeenNthCalledWith(2, {
      where: { email: "baru@example.com", verifiedAt: null, consumedAt: null, expiresAt: { gt: NOW } },
      data: { verifiedAt: NOW },
    });
  });

  it("menghitung kesempatan tersisa saat kode salah", async () => {
    mocks.prisma.registrationOtp.findUnique
      .mockResolvedValueOnce({
        codeHash: hashOf("123456"),
        attempts: 0,
        expiresAt: new Date(NOW.getTime() + 600_000),
        verifiedAt: null,
        consumedAt: null,
      })
      .mockResolvedValueOnce({ attempts: 1 });
    mocks.prisma.registrationOtp.updateMany.mockResolvedValue({ count: 1 });

    const result = await verifyRegistrationOtp({ email: "baru@example.com", code: "999999", ip: "1.1.1.1", now: NOW });

    expect(result).toEqual({ ok: false, reason: "wrong_code", attemptsRemaining: 2 });
    expect(mocks.prisma.registrationOtp.update).not.toHaveBeenCalled();
  });

  it("menolak tebakan paralel yang gagal mengklaim kesempatan", async () => {
    // Bacaan awal masih attempts 0, tetapi klaim atomik gagal karena tebakan
    // paralel lain sudah menghabiskan kesempatan: kode benar pun ditolak
    // sebelum dibandingkan.
    mocks.prisma.registrationOtp.findUnique.mockResolvedValue({
      codeHash: hashOf("123456"),
      attempts: 0,
      expiresAt: new Date(NOW.getTime() + 600_000),
      verifiedAt: null,
      consumedAt: null,
    });
    mocks.prisma.registrationOtp.updateMany.mockResolvedValue({ count: 0 });

    const result = await verifyRegistrationOtp({ email: "baru@example.com", code: "123456", ip: "1.1.1.1", now: NOW });

    expect(result).toEqual({ ok: false, reason: "attempts_exhausted", attemptsRemaining: 0 });
    expect(mocks.prisma.registrationOtp.updateMany).toHaveBeenCalledTimes(1);
  });

  it("menolak kode yang sudah kedaluwarsa", async () => {
    mocks.prisma.registrationOtp.findUnique.mockResolvedValue({
      codeHash: hashOf("123456"),
      attempts: 0,
      expiresAt: new Date(NOW.getTime() - 1),
      verifiedAt: null,
      consumedAt: null,
    });

    const result = await verifyRegistrationOtp({ email: "baru@example.com", code: "123456", ip: "1.1.1.1", now: NOW });

    expect(result).toEqual({ ok: false, reason: "expired" });
  });

  it("menjawab ok lagi untuk kode yang sudah terverifikasi", async () => {
    mocks.prisma.registrationOtp.findUnique.mockResolvedValue({
      codeHash: hashOf("123456"),
      attempts: 0,
      expiresAt: new Date(NOW.getTime() + 600_000),
      verifiedAt: NOW,
      consumedAt: null,
    });

    const result = await verifyRegistrationOtp({ email: "baru@example.com", code: "123456", ip: "1.1.1.1", now: NOW });

    expect(result).toEqual({ ok: true });
    expect(mocks.prisma.registrationOtp.updateMany).not.toHaveBeenCalled();
  });

  it("menolak kode yang sudah dipakai membuat akun", async () => {
    mocks.prisma.registrationOtp.findUnique.mockResolvedValue({
      codeHash: hashOf("123456"),
      attempts: 0,
      expiresAt: new Date(NOW.getTime() + 600_000),
      verifiedAt: NOW,
      consumedAt: NOW,
    });

    const result = await verifyRegistrationOtp({ email: "baru@example.com", code: "123456", ip: "1.1.1.1", now: NOW });

    expect(result).toEqual({ ok: false, reason: "no_challenge" });
  });
});

describe("consumeVerifiedRegistrationOtp", () => {
  const tx = {
    registrationOtp: {
      findUnique: vi.fn(),
      updateMany: vi.fn(),
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("DATABASE_URL", "mysql://test:test@localhost:3306/test");
    vi.stubEnv("AUTH_SECRET", "a".repeat(32));
    vi.stubEnv("ENCRYPTION_KEY", "b".repeat(64));
    vi.stubEnv("APP_NAME", "PesanPro");
    vi.stubEnv("BASE_URL", "https://pesanpro.example.com");
    vi.stubEnv("TZ", "Asia/Jakarta");
    _resetEnvCache();
  });

  it("membakar kode yang sudah terverifikasi", async () => {
    tx.registrationOtp.findUnique.mockResolvedValue({
      codeHash: hashOf("123456"),
      expiresAt: new Date(NOW.getTime() + 600_000),
      verifiedAt: NOW,
      consumedAt: null,
    });
    tx.registrationOtp.updateMany.mockResolvedValue({ count: 1 });

    const ok = await consumeVerifiedRegistrationOtp(tx as never, { email: "baru@example.com", code: "123456", now: NOW });

    expect(ok).toBe(true);
    expect(tx.registrationOtp.updateMany).toHaveBeenCalledWith({
      where: { email: "baru@example.com", verifiedAt: { not: null }, consumedAt: null },
      data: { consumedAt: NOW },
    });
  });

  it("menolak kode yang belum pernah diverifikasi", async () => {
    tx.registrationOtp.findUnique.mockResolvedValue({
      codeHash: hashOf("123456"),
      expiresAt: new Date(NOW.getTime() + 600_000),
      verifiedAt: null,
      consumedAt: null,
    });

    const ok = await consumeVerifiedRegistrationOtp(tx as never, { email: "baru@example.com", code: "123456", now: NOW });

    expect(ok).toBe(false);
    expect(tx.registrationOtp.updateMany).not.toHaveBeenCalled();
  });

  it("menolak kode yang salah", async () => {
    tx.registrationOtp.findUnique.mockResolvedValue({
      codeHash: hashOf("123456"),
      expiresAt: new Date(NOW.getTime() + 600_000),
      verifiedAt: NOW,
      consumedAt: null,
    });

    const ok = await consumeVerifiedRegistrationOtp(tx as never, { email: "baru@example.com", code: "999999", now: NOW });

    expect(ok).toBe(false);
  });

  it("menolak pemakaian kedua", async () => {
    tx.registrationOtp.findUnique.mockResolvedValue({
      codeHash: hashOf("123456"),
      expiresAt: new Date(NOW.getTime() + 600_000),
      verifiedAt: NOW,
      consumedAt: NOW,
    });

    const ok = await consumeVerifiedRegistrationOtp(tx as never, { email: "baru@example.com", code: "123456", now: NOW });

    expect(ok).toBe(false);
  });
});
