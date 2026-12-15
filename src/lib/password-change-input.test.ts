import { describe, expect, it } from "vitest";
import { passwordChangeSchema } from "./password-change-input";

describe("password change input", () => {
  it("accepts a valid current and new password", () => {
    const parsed = passwordChangeSchema.safeParse({
      currentPassword: "password-lama",
      newPassword: "PasswordBaru2026",
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects a new password shorter than 10 characters", () => {
    const parsed = passwordChangeSchema.safeParse({
      currentPassword: "password-lama",
      newPassword: "Pendek1",
    });
    expect(parsed.success).toBe(false);
  });

  it("rejects a new password without uppercase, lowercase, or a number", () => {
    for (const newPassword of ["passwordbaru2026", "PASSWORDBARU2026", "PasswordBaruSaja"]) {
      const parsed = passwordChangeSchema.safeParse({
        currentPassword: "password-lama",
        newPassword,
      });
      expect(parsed.success).toBe(false);
    }
  });

  it("rejects an empty current password", () => {
    const parsed = passwordChangeSchema.safeParse({
      currentPassword: "",
      newPassword: "PasswordBaru2026",
    });
    expect(parsed.success).toBe(false);
  });

  it("rejects unknown extra fields", () => {
    const parsed = passwordChangeSchema.safeParse({
      currentPassword: "password-lama",
      newPassword: "PasswordBaru2026",
      username: "bukan-bagian-skema",
    });
    expect(parsed.success).toBe(false);
  });
});
