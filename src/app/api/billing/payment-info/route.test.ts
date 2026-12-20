import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  systemConfigFindUnique: vi.fn(),
  paymentAccountFindMany: vi.fn(),
  getPaymentMethodsSnapshot: vi.fn(),
  serializePaymentMethodsForPublic: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({ auth: mocks.auth }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    systemConfig: { findUnique: mocks.systemConfigFindUnique },
    paymentAccount: { findMany: mocks.paymentAccountFindMany },
  },
}));
vi.mock("@/lib/payment-methods", () => ({
  getPaymentMethodsSnapshot: mocks.getPaymentMethodsSnapshot,
  serializePaymentMethodsForPublic: mocks.serializePaymentMethodsForPublic,
}));

import { GET } from "./route";

describe("authenticated billing payment info", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.systemConfigFindUnique.mockResolvedValue({ paymentNote: "Transfer", supportWhatsapp: "" });
    mocks.getPaymentMethodsSnapshot.mockResolvedValue({ anyReady: true });
    mocks.serializePaymentMethodsForPublic.mockReturnValue({ anyReady: true });
    mocks.paymentAccountFindMany.mockResolvedValue([{
      id: "account-1", bankName: "Test Bank", accountNumber: "123456", accountHolder: "Test Holder", isDefault: true,
    }]);
  });

  it("rejects a request without an active session", async () => {
    mocks.auth.mockResolvedValue(null);

    const response = await GET();

    expect(response.status).toBe(401);
    expect(mocks.paymentAccountFindMany).not.toHaveBeenCalled();
  });

  it("returns bank accounts to an authenticated user", async () => {
    mocks.auth.mockResolvedValue({ user: { id: "user-1", accountActive: true } });

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.payment.accounts[0]).toMatchObject({
      accountNumber: "123456", accountHolder: "Test Holder",
    });
    expect(mocks.paymentAccountFindMany).toHaveBeenCalledTimes(1);
  });
});
