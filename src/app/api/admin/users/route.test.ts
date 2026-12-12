import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

/**
 * Fokus tes ini: superadmin membuat akun lengkap dengan paket dan masa
 * berlaku dalam satu transaksi, kredensial dikirim lewat email langsung (bukan
 * outbox supaya kata sandi tidak tersimpan di database), dan kata sandi yang
 * dibuatkan otomatis hanya muncul sekali di respons.
 */
const mocks = vi.hoisted(() => {
  const tx = {
    user: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
    plan: { findUnique: vi.fn() },
    subscription: { findUnique: vi.fn(), upsert: vi.fn() },
    subscriptionHistory: { create: vi.fn() },
  };
  const prisma = { $transaction: vi.fn() };
  return {
    tx,
    prisma,
    getAuthenticatedUser: vi.fn(),
    isAdmin: vi.fn(),
    recordAudit: vi.fn(),
    getClientIp: vi.fn(() => "127.0.0.1"),
    sendSmtpEmail: vi.fn(),
  };
});

vi.mock("@/lib/prisma", () => ({ prisma: mocks.prisma }));
vi.mock("@/lib/api-auth", () => ({
  getAuthenticatedUser: mocks.getAuthenticatedUser,
  isAdmin: mocks.isAdmin,
}));
vi.mock("@/lib/audit", () => ({ recordAudit: mocks.recordAudit }));
vi.mock("@/lib/rate-limit", () => ({ getClientIp: mocks.getClientIp }));
vi.mock("@/lib/email-transport", () => ({ sendSmtpEmail: mocks.sendSmtpEmail }));
vi.mock("@/lib/email-notifications", () => ({
  htmlDocument: vi.fn(() => "<html>ok</html>"),
}));
vi.mock("@/lib/env", () => ({
  getEnv: vi.fn(() => ({ BASE_URL: "https://pesanpro.example.com", APP_NAME: "PesanPro" })),
}));
vi.mock("@/lib/logger", () => ({ logger: { error: vi.fn() } }));
vi.mock("bcryptjs", () => ({ default: { hash: vi.fn(async () => "hashed-password") } }));

import { POST } from "./route";

const admin = { id: "admin-1", email: "admin@example.com", role: "SUPERADMIN" };
const FUTURE = new Date(Date.now() + 30 * 86_400_000).toISOString();

function request(body: Record<string, unknown>) {
  return new NextRequest("http://localhost/api/admin/users", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function validBody(overrides: Record<string, unknown> = {}) {
  return {
    name: "Bu Sri Toko",
    email: "sri@toko.example",
    planId: "plan-starter",
    endsAt: FUTURE,
    reason: "Aktivasi manual oleh admin",
    ...overrides,
  };
}

describe("POST /api/admin/users", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.isAdmin.mockReturnValue(true);
    mocks.getAuthenticatedUser.mockResolvedValue(admin);
    mocks.recordAudit.mockResolvedValue(undefined);
    mocks.sendSmtpEmail.mockResolvedValue(undefined);
    mocks.prisma.$transaction.mockImplementation(async (fn: (tx: unknown) => unknown) => fn(mocks.tx));
    // Route mengecek duplikat lewat email; helper verifikasi role lewat id.
    mocks.tx.user.findUnique.mockImplementation(async ({ where }: { where: { email?: string; id?: string } }) => {
      if (where.email) return null;
      if (where.id) return { role: "USER" };
      return null;
    });
    mocks.tx.user.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      id: data.id,
      name: data.name,
      email: data.email,
      role: data.role,
      status: data.status,
    }));
    mocks.tx.user.update.mockResolvedValue({ id: "user-1" });
    mocks.tx.plan.findUnique.mockResolvedValue({
      id: "plan-starter",
      name: "Starter",
      isActive: true,
      entitlements: [{ feature: "DEVICES", limitValue: "1" }],
    });
    mocks.tx.subscription.findUnique.mockResolvedValue(null);
    mocks.tx.subscription.upsert.mockImplementation(async ({ update }: { update: Record<string, unknown> }) => ({
      id: "sub-1",
      planId: "plan-starter",
      startsAt: new Date(),
      ...update,
    }));
    mocks.tx.subscriptionHistory.create.mockResolvedValue({ id: "history-1" });
  });

  it("membuat akun, menetapkan paket, dan membuatkan kata sandi sekali pakai", async () => {
    const response = await POST(request(validBody()));

    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body.data.user).toMatchObject({ name: "Bu Sri Toko", email: "sri@toko.example" });
    expect(body.data.subscription).toMatchObject({ planId: "plan-starter" });
    expect(body.data.initialPassword).toMatch(/[a-z]/);
    expect(body.data.initialPassword).toMatch(/[A-Z]/);
    expect(body.data.initialPassword).toMatch(/[0-9]/);
    expect(body.data.initialPassword.length).toBeGreaterThanOrEqual(10);
    expect(body.data.emailSent).toBe(true);

    expect(mocks.tx.user.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        email: "sri@toko.example",
        password: "hashed-password",
        role: "USER",
        status: "ACTIVE",
      }),
    });
    const upsert = mocks.tx.subscription.upsert.mock.calls[0][0].create;
    expect(upsert).toMatchObject({ planId: "plan-starter", status: "ACTIVE", endsAt: new Date(FUTURE) });
    expect(mocks.tx.subscriptionHistory.create).toHaveBeenCalled();
    expect(mocks.sendSmtpEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        toEmail: "sri@toko.example",
        subject: expect.stringContaining("Kredensial"),
        textBody: expect.stringContaining(body.data.initialPassword),
      }),
    );
    expect(mocks.recordAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "user.admin_create" }),
    );
    // Kata sandi tidak boleh masuk audit log.
    const auditMeta = mocks.recordAudit.mock.calls[0][0].meta;
    expect(JSON.stringify(auditMeta)).not.toContain(body.data.initialPassword);
  });

  it("memakai kata sandi dari admin dan tidak mengulanginya di respons", async () => {
    const response = await POST(request(validBody({ password: "Rahasia12345" })));

    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body.data).not.toHaveProperty("initialPassword");
    expect(mocks.sendSmtpEmail).toHaveBeenCalledWith(
      expect.objectContaining({ textBody: expect.stringContaining("Rahasia12345") }),
    );
  });

  it("menolak email yang sudah terdaftar tanpa membuat apa pun", async () => {
    mocks.tx.user.findUnique.mockResolvedValue({ id: "user-lama" });

    const response = await POST(request(validBody()));

    expect(response.status).toBe(409);
    expect((await response.json()).code).toBe("EMAIL_TAKEN");
    expect(mocks.tx.user.create).not.toHaveBeenCalled();
  });

  it("menolak paket yang tidak aktif", async () => {
    mocks.tx.plan.findUnique.mockResolvedValue({ name: "Lama", isActive: false, entitlements: [] });

    const response = await POST(request(validBody()));

    expect(response.status).toBe(404);
    expect((await response.json()).code).toBe("PLAN_NOT_FOUND");
    // Di database nyata transaksi mengembalikan semuanya, jadi cukup pastikan
    // langganan tidak pernah ditulis.
    expect(mocks.tx.subscription.upsert).not.toHaveBeenCalled();
  });

  it("menolak masa berlaku di masa lalu", async () => {
    const response = await POST(request(validBody({ endsAt: new Date(Date.now() - 86_400_000).toISOString() })));

    expect(response.status).toBe(400);
    expect(mocks.tx.user.create).not.toHaveBeenCalled();
  });

  it("tetap berhasil membuat akun walau email kredensial gagal terkirim", async () => {
    mocks.sendSmtpEmail.mockRejectedValue(new Error("smtp down"));

    const response = await POST(request(validBody()));

    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body.data.emailSent).toBe(false);
    expect(body.data.initialPassword).toBeTruthy();
  });

  it("menolak pemanggil yang bukan admin", async () => {
    mocks.getAuthenticatedUser.mockResolvedValue({ id: "user-1", email: "u@example.com", role: "USER" });
    mocks.isAdmin.mockReturnValue(false);

    const response = await POST(request(validBody()));
    expect(response.status).toBe(403);
    expect(mocks.tx.user.create).not.toHaveBeenCalled();
  });

  it("menolak isi formulir yang tidak lengkap", async () => {
    const response = await POST(request({ name: "Bu Sri", email: "sri@toko.example" }));
    expect(response.status).toBe(400);
    expect(mocks.tx.user.create).not.toHaveBeenCalled();
  });
});
