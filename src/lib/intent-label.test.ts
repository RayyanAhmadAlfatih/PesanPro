import { describe, expect, it } from "vitest";
import { intentShadowEnabled, labelIntent, shadowLabel } from "./intent-label";

describe("labelIntent", () => {
  it("membaca contoh kunci dari kamus", () => {
    expect(labelIntent("berapa kak")?.intent).toBe("tanya_harga");
    expect(labelIntent("harganya berapa kak")?.intent).toBe("tanya_harga");
    expect(labelIntent("harga miring bisa kak")?.intent).toBe("nego");
    expect(labelIntent("lcd ready gak")?.intent).toBe("tanya_stok");
    expect(labelIntent("minta resi kak")?.intent).toBe("minta_resi");
  });

  it("teks kosong mengembalikan null", () => {
    expect(labelIntent("")).toBeNull();
    expect(labelIntent("   ")).toBeNull();
  });

  it("keyakinan dan runner-up masuk akal", () => {
    const result = labelIntent("berapa kak");
    expect(result).not.toBeNull();
    expect(result!.confidence).toBeGreaterThan(0.5);
    expect(result!.confidence).toBeLessThanOrEqual(1);
    expect(result!.runnerUp).not.toBe(result!.intent);
    expect(result!.runnerUpConfidence).toBeLessThan(result!.confidence);
  });
});

describe("mode bayangan", () => {
  it("bawaan mati tanpa env eksplisit", () => {
    expect(intentShadowEnabled({})).toBe(false);
    expect(intentShadowEnabled({ INTENT_SHADOW_ENABLED: "0" })).toBe(false);
    expect(intentShadowEnabled({ INTENT_SHADOW_ENABLED: "ya" })).toBe(false);
    expect(shadowLabel("berapa kak", {})).toBeNull();
  });

  it("menyala hanya dengan env eksplisit", () => {
    expect(intentShadowEnabled({ INTENT_SHADOW_ENABLED: "1" })).toBe(true);
    expect(intentShadowEnabled({ INTENT_SHADOW_ENABLED: "true" })).toBe(true);
    expect(shadowLabel("berapa kak", { INTENT_SHADOW_ENABLED: "1" })?.intent).toBe("tanya_harga");
  });
});
