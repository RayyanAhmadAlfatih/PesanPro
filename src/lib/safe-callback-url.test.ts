import { describe, expect, it } from "vitest";
import { safeCallbackUrl } from "./safe-callback-url";

describe("safeCallbackUrl (#31)", () => {
  it("mengizinkan path internal, termasuk query dan hash", () => {
    expect(safeCallbackUrl("/dashboard")).toBe("/dashboard");
    expect(safeCallbackUrl("/dashboard/billing?plan=starter#bayar")).toBe(
      "/dashboard/billing?plan=starter#bayar",
    );
  });

  it("menolak tujuan eksternal dan protocol-relative", () => {
    expect(safeCallbackUrl("https://situs-jahat.example")).toBe("/dashboard");
    expect(safeCallbackUrl("//situs-jahat.example")).toBe("/dashboard");
    expect(safeCallbackUrl("/\\situs-jahat.example")).toBe("/dashboard");
    expect(safeCallbackUrl("javascript:alert(1)")).toBe("/dashboard");
  });

  it("kosong atau relatif jatuh ke fallback", () => {
    expect(safeCallbackUrl(null)).toBe("/dashboard");
    expect(safeCallbackUrl("")).toBe("/dashboard");
    expect(safeCallbackUrl("dashboard")).toBe("/dashboard");
  });
});
