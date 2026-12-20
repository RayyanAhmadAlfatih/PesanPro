import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import {
  LEGACY_MESSAGE_BODY_MAX_BYTES,
  assertLegacyMessageLimits,
  readLegacyJsonBody,
} from "./legacy-message-body";

function request(body: string, contentLength?: string) {
  const headers = new Headers({ "content-type": "application/json" });
  if (contentLength) headers.set("content-length", contentLength);
  return new NextRequest("http://localhost/api/messages/device/recipient", {
    method: "POST",
    headers,
    body,
  });
}

describe("legacy message body limits", () => {
  it("rejects a declared oversized body before parsing", async () => {
    const req = request("x".repeat(LEGACY_MESSAGE_BODY_MAX_BYTES + 1), String(LEGACY_MESSAGE_BODY_MAX_BYTES + 1));
    await expect(readLegacyJsonBody(req)).rejects.toMatchObject({ status: 413 });
  });

  it("enforces the stream limit when content-length is absent", async () => {
    const req = request(JSON.stringify({ message: "x".repeat(LEGACY_MESSAGE_BODY_MAX_BYTES) }));
    await expect(readLegacyJsonBody(req)).rejects.toMatchObject({ status: 413 });
  });

  it("accepts normal JSON and rejects invalid JSON safely", async () => {
    await expect(readLegacyJsonBody(request(JSON.stringify({ message: "Halo" })))).resolves.toEqual({ message: "Halo" });
    await expect(readLegacyJsonBody(request("{not-json"))).rejects.toMatchObject({ status: 400 });
  });

  it("enforces text and mentions limits without rejecting a normal message", () => {
    expect(() => assertLegacyMessageLimits("Halo", ["628123456789@s.whatsapp.net"])).not.toThrow();
    expect(() => assertLegacyMessageLimits("x".repeat(4097), [])).toThrow(expect.objectContaining({ status: 413 }));
    expect(() => assertLegacyMessageLimits("Halo", Array.from({ length: 21 }, () => "mention"))).toThrow(expect.objectContaining({ status: 413 }));
    expect(() => assertLegacyMessageLimits("Halo", "not-an-array")).toThrow(expect.objectContaining({ status: 400 }));
  });
});
