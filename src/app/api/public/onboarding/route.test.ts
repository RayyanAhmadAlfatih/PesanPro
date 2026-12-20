import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  systemConfigFindUnique: vi.fn(),
  planFindMany: vi.fn(),
  paymentAccountFindMany: vi.fn(),
  getPaymentMethodsSnapshot: vi.fn(),
  serializePaymentMethodsForPublic: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    systemConfig: { findUnique: mocks.systemConfigFindUnique },
    plan: { findMany: mocks.planFindMany },
    paymentAccount: { findMany: mocks.paymentAccountFindMany },
  },
}));
vi.mock("@/lib/payment-methods", () => ({
  getPaymentMethodsSnapshot: mocks.getPaymentMethodsSnapshot,
  serializePaymentMethodsForPublic: mocks.serializePaymentMethodsForPublic,
}));

import { GET } from "./route";

describe("public onboarding payment payload", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.systemConfigFindUnique.mockResolvedValue({
      paymentNote: "Transfer manual", enableRegistration: true, supportWhatsapp: "",
    });
    mocks.planFindMany.mockResolvedValue([]);
    mocks.getPaymentMethodsSnapshot.mockResolvedValue({ anyReady: true });
    mocks.serializePaymentMethodsForPublic.mockReturnValue({ anyReady: true });
  });

  it("keeps public readiness but never queries or returns bank account details", async () => {
    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.payment.ready).toBe(true);
    expect(body.data.payment.accounts).toEqual([]);
    expect(JSON.stringify(body)).not.toContain("accountNumber");
    expect(JSON.stringify(body)).not.toContain("accountHolder");
    expect(mocks.paymentAccountFindMany).not.toHaveBeenCalled();
  });
});
