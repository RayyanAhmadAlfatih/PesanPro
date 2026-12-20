import type { AnyMessageContent } from "@whiskeysockets/baileys";
import { MessageJobError } from "./message-job-errors";

export type LegacyMessageType = "CONTACT" | "LOCATION" | "POLL";
export type ContactEntry = { displayName: string; vcard: string };
export type LocationContent = {
  degreesLatitude: number;
  degreesLongitude: number;
  name?: string;
  address?: string;
};
export type PollContent = { name: string; values: string[]; selectableCount: number };

function invalid(message: string): never {
  throw new MessageJobError("INVALID_MESSAGE_PAYLOAD", message, 422, false);
}

function objectValue(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return invalid(`${label} must be an object`);
  }
  return value as Record<string, unknown>;
}

export function parseContacts(value: unknown): ContactEntry[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > 10) {
    return invalid("Provide between 1 and 10 contacts");
  }
  return value.map((entry) => {
    const contact = objectValue(entry, "Contact");
    if (
      typeof contact.displayName !== "string" || !contact.displayName.trim() || contact.displayName.length > 100 ||
      typeof contact.vcard !== "string" || !contact.vcard.trim() || contact.vcard.length > 2048
    ) {
      return invalid("Each contact needs a valid displayName and vcard");
    }
    return { displayName: contact.displayName, vcard: contact.vcard };
  });
}

export function parseLocation(value: unknown): LocationContent {
  const location = objectValue(value, "Location");
  const latitude = location.degreesLatitude;
  const longitude = location.degreesLongitude;
  if (
    typeof latitude !== "number" || !Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
    typeof longitude !== "number" || !Number.isFinite(longitude) || longitude < -180 || longitude > 180
  ) {
    return invalid("Location coordinates are invalid");
  }
  if (location.name !== undefined && typeof location.name !== "string") {
    return invalid("Location name must be a string");
  }
  if (location.address !== undefined && typeof location.address !== "string") {
    return invalid("Location address must be a string");
  }
  return {
    degreesLatitude: latitude,
    degreesLongitude: longitude,
    ...(typeof location.name === "string" && location.name ? { name: location.name } : {}),
    ...(typeof location.address === "string" && location.address ? { address: location.address } : {}),
  };
}

export function parsePoll(value: unknown): PollContent {
  const poll = objectValue(value, "Poll");
  if (typeof poll.name !== "string" || !poll.name.trim() || poll.name.length > 300) {
    return invalid("Poll question must be a non-empty string of at most 300 characters");
  }
  if (!Array.isArray(poll.values) || poll.values.length < 2 || poll.values.length > 12) {
    return invalid("Poll must have between 2 and 12 options");
  }
  if (!poll.values.every((option) => typeof option === "string" && option.trim().length > 0 && option.length <= 100)) {
    return invalid("Each poll option must be a non-empty string of at most 100 characters");
  }
  const selectableCount = poll.selectableCount;
  if (
    typeof selectableCount !== "number" || !Number.isInteger(selectableCount) ||
    selectableCount < 1 || selectableCount > poll.values.length
  ) {
    return invalid("selectableCount must be between 1 and number of options");
  }
  return { name: poll.name, values: [...poll.values] as string[], selectableCount };
}

/** Build Baileys content from the durable payload of a legacy message job. */
export function legacyContentFromPayload(type: LegacyMessageType, payload: unknown): AnyMessageContent {
  const data = objectValue(payload, "Message payload");
  if (type === "CONTACT") {
    const contacts = parseContacts(data.contacts);
    return {
      contacts: {
        displayName: contacts.length > 1 ? "Contacts" : contacts[0].displayName,
        contacts,
      },
    };
  }
  if (type === "LOCATION") return { location: parseLocation(data.location) };
  return { poll: parsePoll(data.poll) };
}
