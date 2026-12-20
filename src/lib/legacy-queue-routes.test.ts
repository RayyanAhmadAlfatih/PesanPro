import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { Role } from "@prisma/client";

const mocks = vi.hoisted(() => ({
  getAuthenticatedUser: vi.fn(),
  enqueueMessage: vi.fn(),
  sendMessage: vi.fn(),
}));

vi.mock("@/lib/api-auth", () => ({ getAuthenticatedUser: mocks.getAuthenticatedUser }));
vi.mock("@/lib/message-job-service", () => ({ enqueueMessage: mocks.enqueueMessage }));
vi.mock("@/modules/whatsapp/manager", () => ({
  waManager: { getInstance: () => ({ socket: { sendMessage: mocks.sendMessage } }) },
}));
vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), success: vi.fn(), banner: vi.fn() },
}));

import { POST as contact } from "@/app/api/messages/[sessionId]/[jid]/contact/route";
import { POST as list } from "@/app/api/messages/[sessionId]/[jid]/list/route";
import { POST as location } from "@/app/api/messages/[sessionId]/[jid]/location/route";
import { POST as poll } from "@/app/api/messages/[sessionId]/[jid]/poll/route";

const user = { id: "user-1", role: "USER" as Role, ownerId: null, apiKeyId: undefined };
const params = { params: Promise.resolve({ sessionId: "device-1", jid: "628123456789%40s.whatsapp.net" }) };
const key = "legacy-queue-key-1";

function request(body: unknown, idempotencyKey: string | null = key) {
  const headers = new Headers({ "content-type": "application/json" });
  if (idempotencyKey !== null) headers.set("idempotency-key", idempotencyKey);
  return new NextRequest("http://localhost/api/messages/device-1/628123456789%40s.whatsapp.net", {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

const cases = [
  {
    name: "contact",
    post: contact,
    body: { contacts: [{ displayName: "Budi", vcard: "BEGIN:VCARD\nFN:Budi\nEND:VCARD" }] },
    expected: { operation: "message.contact", type: "CONTACT", contacts: [{ displayName: "Budi", vcard: "BEGIN:VCARD\nFN:Budi\nEND:VCARD" }] },
  },
  {
    name: "list",
    post: list,
    body: { title: "Pilih menu", options: ["Satu", "Dua"], footer: "Terima kasih" },
    expected: { operation: "message.list", type: "TEXT", text: "*Pilih menu*\n\n1. Satu\n2. Dua\n\n_Terima kasih_" },
  },
  {
    name: "location",
    post: location,
    body: { latitude: -6.2, longitude: 106.8, name: "Kantor", address: "Jakarta" },
    expected: { operation: "message.location", type: "LOCATION", location: { degreesLatitude: -6.2, degreesLongitude: 106.8, name: "Kantor", address: "Jakarta" } },
  },
  {
    name: "poll",
    post: poll,
    body: { question: "Pilih hari", options: ["Senin", "Selasa"], selectableCount: 1 },
    expected: { operation: "message.poll", type: "POLL", poll: { name: "Pilih hari", values: ["Senin", "Selasa"], selectableCount: 1 } },
  },
] as const;

describe("legacy message routes use the durable queue", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getAuthenticatedUser.mockResolvedValue(user);
    mocks.enqueueMessage.mockResolvedValue({ job: { id: "job-1", status: "QUEUED" }, idempotent: false });
  });

  it.each(cases)("$name enqueues instead of sending through the socket", async (testCase) => {
    const response = await testCase.post(request(testCase.body), params);

    expect(response.status).toBe(200);
    expect(mocks.enqueueMessage).toHaveBeenCalledWith(expect.objectContaining({
      actor: expect.objectContaining({ id: user.id }),
      idempotencyKey: key,
      sessionPublicId: "device-1",
      recipient: "628123456789@s.whatsapp.net",
      ...testCase.expected,
    }));
    expect(mocks.sendMessage).not.toHaveBeenCalled();
  });

  it.each(cases)("$name rejects a missing idempotency key before enqueue", async (testCase) => {
    const response = await testCase.post(request(testCase.body, null), params);

    expect(response.status).toBe(422);
    expect(mocks.enqueueMessage).not.toHaveBeenCalled();
  });
});
