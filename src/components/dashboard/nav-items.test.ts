import { describe, expect, it } from "vitest";
import { helpNavItem, navGroups } from "./nav-items";

describe("dashboard nav (#83)", () => {
  it("Integrasi and Antrian Pesan live in the sidebar groups", () => {
    const hrefs = navGroups.flatMap((group) => group.items.map((item) => item.href));
    expect(hrefs).toContain("/dashboard/integrations");
    expect(hrefs).toContain("/dashboard/message-queue");
  });

  it("Bantuan is pinned separately and not duplicated in a group", () => {
    const hrefs = navGroups.flatMap((group) => group.items.map((item) => item.href));
    expect(helpNavItem.href).toBe("/dashboard/support");
    expect(hrefs).not.toContain("/dashboard/support");
  });

  it("no menu href is duplicated", () => {
    const hrefs = [
      ...navGroups.flatMap((group) => group.items.map((item) => item.href)),
      helpNavItem.href,
    ];
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });
});
