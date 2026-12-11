import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("eager media download retirement", () => {
  it("keeps the retired Media Manager routes removed", () => {
    expect(existsSync("src/app/api/media/route.ts")).toBe(false);
    expect(existsSync("src/app/api/media/[filename]/route.ts")).toBe(false);
  });

  it("answers the legacy message-media download with 410 Gone", () => {
    const source = readFileSync(
      "src/app/api/messages/[sessionId]/download/[messageId]/media/route.ts",
      "utf8",
    );

    expect(source).toContain("status: 410");
    expect(source).toContain("MEDIA_DOWNLOAD_RETIRED");
  });

  it("no longer writes WhatsApp message media to data/media", () => {
    const source = readFileSync("src/lib/webhook.ts", "utf8");

    expect(source).not.toContain("downloadAndSaveMedia");
    expect(source).not.toContain('"data", "media"');
  });
});
