import { describe, expect, it } from "vitest";
import { buildPromoPayload, planReferenceLabel, type PromoPayloadInput } from "./promo-editor";

const base: PromoPayloadInput = {
  name: "Promo uji",
  description: "  ",
  kind: "PERCENT",
  percent: "20",
  code: "",
  enabled: true,
  startsAt: "",
  endsAt: "",
  billingScope: "BOTH",
  usageLimitTotal: "",
  usageLimitPerUser: "",
  voucherMode: "PERCENT",
  planIds: ["plan-a", "plan-b"],
  selectedFixedPrices: { "plan-a": "15000", "plan-b": "25000" },
};

describe("buildPromoPayload", () => {
  it("mengirim persen dan menghapus harga akhir untuk promo persen", () => {
    const payload = buildPromoPayload({ ...base, kind: "PERCENT" });
    expect(payload.percent).toBe("20");
    expect(payload.code).toBeNull();
    expect(payload.plans.every((plan) => plan.fixedPrice === null)).toBe(true);
  });

  it("mengirim harga akhir dan menghapus persen untuk promo harga tetap", () => {
    const payload = buildPromoPayload({ ...base, kind: "FIXED", voucherMode: "FIXED" });
    expect(payload.percent).toBeNull();
    expect(payload.plans.map((plan) => plan.fixedPrice)).toEqual(["15000", "25000"]);
  });

  it("mengirim kode voucher dan persen saja untuk voucher mode persen", () => {
    const payload = buildPromoPayload({ ...base, kind: "VOUCHER", code: "hemat20", voucherMode: "PERCENT" });
    expect(payload.code).toBe("HEMAT20");
    expect(payload.percent).toBe("20");
    expect(payload.plans.every((plan) => plan.fixedPrice === null)).toBe(true);
  });

  it("mengirim kode voucher dan harga akhir saja untuk voucher mode harga tetap", () => {
    const payload = buildPromoPayload({ ...base, kind: "VOUCHER", code: "hemat20", voucherMode: "FIXED" });
    expect(payload.code).toBe("HEMAT20");
    expect(payload.percent).toBeNull();
    expect(payload.plans.map((plan) => plan.fixedPrice)).toEqual(["15000", "25000"]);
  });
});

describe("planReferenceLabel", () => {
  const plan = { priceMonthly: "20000", priceYearly: "200000" };

  it("memakai harga tahunan dan tidak menampilkan /bulan untuk scope YEARLY", () => {
    expect(planReferenceLabel(plan, "YEARLY")).toBe("Rp200.000/tahun");
    expect(planReferenceLabel(plan, "YEARLY")).not.toContain("/bulan");
  });

  it("memakai harga bulanan untuk scope MONTHLY dan BOTH", () => {
    expect(planReferenceLabel(plan, "MONTHLY")).toBe("Rp20.000/bulan");
    expect(planReferenceLabel(plan, "BOTH")).toBe("Rp20.000/bulan");
  });
});
