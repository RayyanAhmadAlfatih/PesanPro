import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  prisma: {
    systemConfig: {
      findUnique: vi.fn(),
    },
  },
  getAuthenticatedUser: vi.fn(),
  recordAudit: vi.fn(),
  getClientIp: vi.fn(() => "127.0.0.1"),
}));

vi.mock("@/lib/prisma", () => ({ prisma: mocks.prisma }));
vi.mock("@/lib/api-auth", () => ({ getAuthenticatedUser: mocks.getAuthenticatedUser }));
vi.mock("@/lib/audit", () => ({ recordAudit: mocks.recordAudit }));
vi.mock("@/lib/rate-limit", () => ({ getClientIp: mocks.getClientIp }));

import { GET } from "./route";

const fullConfig = {
  id: "default",
  appName: "PesanPro",
  logoUrl: null,
  faviconUrl: "/favicon.ico",
  timezone: "Asia/Jakarta",
  enableRegistration: true,
  bankName: "BCA",
  bankAccountNumber: "1234567890",
  bankAccountHolder: "Pemilik",
  paymentNote: "Transfer tepat",
  manualTransferEnabled: true,
  midtransEnabled: false,
  supportWhatsapp: "6281234567890",
  vpsMonthlyCostIdr: 90000,
  capacityLimits: { maxDevices: 10 },
  updatedAt: new Date(),
};

function request() {
  return new NextRequest("http://localhost/api/settings/system");
}

describe("GET /api/settings/system", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("menolak pengunjung tanpa sesi", async () => {
    mocks.getAuthenticatedUser.mockResolvedValue(null);

    const response = await GET(request());

    expect(response.status).toBe(403);
    expect(mocks.prisma.systemConfig.findUnique).not.toHaveBeenCalled();
  });

  it("hanya mengirim appName dan timezone ke user biasa", async () => {
    mocks.getAuthenticatedUser.mockResolvedValue({ id: "user-1", email: "user@example.com", role: "USER" });
    mocks.prisma.systemConfig.findUnique.mockResolvedValue({ appName: "PesanPro", timezone: "Asia/Jakarta" });

    const response = await GET(request());
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data).toEqual({ appName: "PesanPro", timezone: "Asia/Jakarta" });
    expect(mocks.prisma.systemConfig.findUnique).toHaveBeenCalledWith({
      where: { id: "default" },
      select: { appName: true, timezone: true },
    });
  });

  it("tidak membocorkan biaya VPS, batas kapasitas, atau rekening ke user biasa", async () => {
    mocks.getAuthenticatedUser.mockResolvedValue({ id: "user-1", email: "user@example.com", role: "USER" });
    mocks.prisma.systemConfig.findUnique.mockResolvedValue({ appName: "PesanPro", timezone: "Asia/Jakarta" });

    const response = await GET(request());
    const payload = JSON.stringify(await response.json());

    expect(payload).not.toContain("vpsMonthlyCostIdr");
    expect(payload).not.toContain("capacityLimits");
    expect(payload).not.toContain("bankAccountNumber");
  });

  it("memberi superadmin konfigurasi lengkap", async () => {
    mocks.getAuthenticatedUser.mockResolvedValue({ id: "admin-1", email: "admin@example.com", role: "SUPERADMIN" });
    mocks.prisma.systemConfig.findUnique.mockResolvedValue(fullConfig);

    const response = await GET(request());
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.vpsMonthlyCostIdr).toBe(90000);
    expect(body.data.capacityLimits).toEqual({ maxDevices: 10 });
    expect(mocks.prisma.systemConfig.findUnique).toHaveBeenCalledWith({ where: { id: "default" } });
  });
});
