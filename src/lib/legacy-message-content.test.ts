import { describe, expect, it } from "vitest";
import { legacyContentFromPayload } from "./legacy-message-content";

describe("legacy durable message content", () => {
  it("builds a contact card from the durable payload", () => {
    const contacts = [{ displayName: "Budi", vcard: "BEGIN:VCARD\nFN:Budi\nEND:VCARD" }];
    expect(legacyContentFromPayload("CONTACT", { contacts })).toEqual({
      contacts: { displayName: "Budi", contacts },
    });
  });

  it("builds location content without losing coordinates", () => {
    expect(legacyContentFromPayload("LOCATION", {
      location: { degreesLatitude: -6.2, degreesLongitude: 106.8, name: "Kantor" },
    })).toEqual({
      location: { degreesLatitude: -6.2, degreesLongitude: 106.8, name: "Kantor" },
    });
  });

  it("builds poll content with its selectable count", () => {
    expect(legacyContentFromPayload("POLL", {
      poll: { name: "Hari", values: ["Senin", "Selasa"], selectableCount: 1 },
    })).toEqual({
      poll: { name: "Hari", values: ["Senin", "Selasa"], selectableCount: 1 },
    });
  });

  it("rejects malformed durable payloads instead of sending invalid content", () => {
    expect(() => legacyContentFromPayload("LOCATION", {
      location: { degreesLatitude: 999, degreesLongitude: 106.8 },
    })).toThrowError(expect.objectContaining({ code: "INVALID_MESSAGE_PAYLOAD" }));
  });
});
