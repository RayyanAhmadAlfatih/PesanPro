import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Keputusan pemilik 19 Des 2026: trial 30 aturan balasan otomatis, paket
// berbayar tidak boleh lebih sempit dari trial. Tes ini mengunci angka di
// migrasi penyesuaian dan tulisan aktif yang menyebut angka trial, supaya
// perubahan berikutnya sadar kalau menggeser keputusan ini.
const migration = readFileSync(
  "prisma/migrations/20261219010000_plan_limits_trial_30/migration.sql",
  "utf8",
);

function entitlementLimit(planId: string, feature: string): number | null {
  const statement = migration
    .split(";")
    .find(
      (part) =>
        part.includes(`WHERE \`planId\` = '${planId}'`) &&
        part.includes(`\`feature\` = '${feature}'`),
    );
  const match = statement?.match(/`limitValue` = (NULL|\d+)/);
  if (!match) throw new Error(`Entitlement ${planId}/${feature} tidak ada di migrasi`);
  return match[1] === "NULL" ? null : Number(match[1]);
}

describe("plan limits policy", () => {
  it("mengunci batasan trial dan paket berbayar", () => {
    expect(entitlementLimit("plan_trial", "AUTOREPLY_RULES")).toBe(30);
    expect(entitlementLimit("plan_trial", "API_KEYS")).toBe(2);

    expect(entitlementLimit("plan_starter", "AUTOREPLY_RULES")).toBe(100);
    expect(entitlementLimit("plan_starter", "SCHEDULED_MESSAGES")).toBe(100);
    expect(entitlementLimit("plan_starter", "WEBHOOKS")).toBe(5);
    expect(entitlementLimit("plan_starter", "API_KEYS")).toBe(5);

    expect(entitlementLimit("plan_bisnis", "AUTOREPLY_RULES")).toBe(300);
    expect(entitlementLimit("plan_bisnis", "SCHEDULED_MESSAGES")).toBe(500);
    expect(entitlementLimit("plan_bisnis", "WEBHOOKS")).toBe(15);
    expect(entitlementLimit("plan_bisnis", "API_KEYS")).toBe(10);

    expect(entitlementLimit("plan_pro", "AUTOREPLY_RULES")).toBeNull();
    expect(entitlementLimit("plan_pro", "SCHEDULED_MESSAGES")).toBeNull();
    expect(entitlementLimit("plan_pro", "WEBHOOKS")).toBe(50);
    expect(entitlementLimit("plan_pro", "API_KEYS")).toBe(25);
  });

  it("tulisan aktif menyebut trial 30 aturan, bukan 10", () => {
    const landing = readFileSync("src/app/page.tsx", "utf8");
    const panduan = readFileSync("docs/panduan/01-memulai-umkm.md", "utf8");
    expect(landing).toContain("30 aturan balasan otomatis");
    expect(landing).not.toContain("10 aturan balasan otomatis");
    expect(panduan).toContain("| Balasan Otomatis | 30 aturan |");
  });
});
