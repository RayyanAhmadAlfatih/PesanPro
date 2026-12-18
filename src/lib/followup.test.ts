import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Role } from "@prisma/client";

const mocks = vi.hoisted(() => ({
  resolveTenantId: vi.fn(),
  enqueueMessage: vi.fn(),
  isRecipientSuppressed: vi.fn(),
  settingsFindUnique: vi.fn(),
  settingsFindMany: vi.fn(),
  settingsUpsert: vi.fn(),
  jobCreate: vi.fn(),
  jobFindMany: vi.fn(),
  jobUpdateMany: vi.fn(),
  sessionFindMany: vi.fn(),
  sessionFindFirst: vi.fn(),
  messageGroupBy: vi.fn(),
  messageFindFirst: vi.fn(),
  messageFindMany: vi.fn(),
  contactFindFirst: vi.fn(),
  orderFindMany: vi.fn(),
  orderFindFirst: vi.fn(),
  userFindUnique: vi.fn(),
}));

vi.mock("./billing", () => ({ resolveTenantId: mocks.resolveTenantId }));
vi.mock("./message-job-service", () => ({ enqueueMessage: mocks.enqueueMessage }));
vi.mock("./suppression", () => ({ isRecipientSuppressed: mocks.isRecipientSuppressed }));
vi.mock("./prisma", () => ({
  prisma: {
    followUpSettings: {
      findUnique: mocks.settingsFindUnique,
      findMany: mocks.settingsFindMany,
      upsert: mocks.settingsUpsert,
    },
    followUpJob: {
      create: mocks.jobCreate,
      findMany: mocks.jobFindMany,
      updateMany: mocks.jobUpdateMany,
    },
    session: { findMany: mocks.sessionFindMany, findFirst: mocks.sessionFindFirst },
    message: {
      groupBy: mocks.messageGroupBy,
      findFirst: mocks.messageFindFirst,
      findMany: mocks.messageFindMany,
    },
    contact: { findFirst: mocks.contactFindFirst },
    catalogOrder: { findMany: mocks.orderFindMany, findFirst: mocks.orderFindFirst },
    user: { findUnique: mocks.userFindUnique },
  },
}));

import {
  FOLLOWUP_DEFAULTS,
  getFollowUpSettings,
  renderFollowUpMessage,
  runFollowUpSweep,
  updateFollowUpSettings,
} from "./followup";
import { QuotaExceededError } from "./usage";

const actor = { id: "owner-1", role: "USER" as Role };
const now = new Date("2026-12-19T10:00:00.000Z");
const anchor = new Date("2026-12-18T09:00:00.000Z"); // 25 jam sebelum now

const settingsRow = {
  id: "settings-1",
  tenantId: "tenant-1",
  silentEnabled: true,
  silentDelayHours: 24,
  silentMessage: "Halo kak {nama}, masih mau lanjut?",
  silentSecondEnabled: false,
  silentSecondDelayDays: 3,
  silentSecondMessage: null,
  orderEnabled: true,
  orderReminderMinutesBefore: 60,
  orderMessage: "Halo kak {nama}, order {produk} kode {kode} total {total} belum dibayar.",
  createdAt: now,
  updatedAt: now,
};

const silentJob = {
  id: "job-1",
  tenantId: "tenant-1",
  sessionId: "session-db-1",
  catalogOrderId: null,
  trigger: "SILENT_CUSTOMER",
  step: 1,
  recipientJid: "6281234567890@s.whatsapp.net",
  dedupeKey: "silent:x",
  status: "PENDING",
  anchorAt: anchor,
  dueAt: now,
  messageJobId: null,
  reasonCode: null,
  attempts: 0,
  lockedBy: null,
  leaseExpiresAt: null,
  sentAt: null,
  createdAt: now,
  updatedAt: now,
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.resolveTenantId.mockResolvedValue("tenant-1");
  mocks.isRecipientSuppressed.mockResolvedValue(false);
  mocks.settingsFindUnique.mockResolvedValue(settingsRow);
  mocks.settingsFindMany.mockResolvedValue([]);
  mocks.jobCreate.mockResolvedValue({});
  mocks.jobFindMany.mockResolvedValue([]);
  mocks.jobUpdateMany.mockResolvedValue({ count: 1 });
  mocks.sessionFindMany.mockResolvedValue([]);
  mocks.sessionFindFirst.mockResolvedValue({ id: "session-db-1", sessionId: "session-public-1", status: "CONNECTED" });
  mocks.messageGroupBy.mockResolvedValue([]);
  mocks.messageFindFirst.mockResolvedValue(null);
  mocks.messageFindMany.mockResolvedValue([]);
  mocks.contactFindFirst.mockResolvedValue(null);
  mocks.orderFindMany.mockResolvedValue([]);
  mocks.orderFindFirst.mockResolvedValue(null);
  mocks.userFindUnique.mockResolvedValue({ id: "tenant-1", role: "USER", ownerId: null });
  mocks.enqueueMessage.mockResolvedValue({ job: { id: "message-job-1" }, idempotent: false });
});

describe("pengaturan follow-up", () => {
  it("bawaan mati untuk tenant yang belum pernah mengatur", async () => {
    mocks.settingsFindUnique.mockResolvedValue(null);
    const settings = await getFollowUpSettings(actor);
    expect(settings.silentEnabled).toBe(false);
    expect(settings.orderEnabled).toBe(false);
    expect(settings.silentDelayHours).toBe(24);
  });

  it("menolak menyalakan pemicu tanpa isi pesan", async () => {
    await expect(
      updateFollowUpSettings(actor, { ...FOLLOWUP_DEFAULTS, silentEnabled: true, silentMessage: "  " }),
    ).rejects.toThrow();
    expect(mocks.settingsUpsert).not.toHaveBeenCalled();
  });

  it("mematikan pemicu membatalkan job yang belum terkirim milik tenant itu saja", async () => {
    mocks.settingsUpsert.mockResolvedValue({ ...settingsRow, silentEnabled: false });
    await updateFollowUpSettings(actor, { ...FOLLOWUP_DEFAULTS, silentEnabled: false, orderEnabled: true });
    expect(mocks.jobUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ tenantId: "tenant-1", status: "PENDING", trigger: { in: ["SILENT_CUSTOMER"] } }),
      }),
    );
  });

  it("render variabel pesan order", () => {
    expect(
      renderFollowUpMessage("Halo {nama}, {produk} {kode} {total}", {
        nama: "Sari",
        produk: "Parfum Laundry",
        kode: "ORD-1",
        total: "Rp50.000",
      }),
    ).toBe("Halo Sari, Parfum Laundry ORD-1 Rp50.000");
    expect(renderFollowUpMessage("Halo kak {nama}", {})).toBe("Halo kak Kak");
  });
});

describe("sweep pemicu pelanggan diam", () => {
  it("membuat job sekali dengan kunci dedupe, duplikat ditolak database", async () => {
    mocks.settingsFindMany.mockResolvedValue([{ ...settingsRow, orderEnabled: false }]);
    mocks.sessionFindMany.mockResolvedValue([{ id: "session-db-1" }]);
    mocks.messageGroupBy.mockResolvedValue([
      { remoteJid: "6281234567890@s.whatsapp.net", _max: { timestamp: anchor } },
    ]);
    const first = await runFollowUpSweep(now);
    expect(first.created).toBe(1);
    expect(mocks.jobCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          trigger: "SILENT_CUSTOMER",
          dedupeKey: `silent:session-db-1:6281234567890@s.whatsapp.net:${anchor.getTime()}:1`,
        }),
      }),
    );
    // Sweep kedua: kunci dedupe sama, database menolak P2002, tidak ada job baru.
    const { Prisma } = await import("@prisma/client");
    mocks.jobCreate.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("dup", { code: "P2002", clientVersion: "test" }),
    );
    const second = await runFollowUpSweep(now);
    expect(second.created).toBe(0);
  });

  it("mengirim lewat antrean pesan dengan operation followup.execute", async () => {
    mocks.jobFindMany.mockResolvedValue([silentJob]);
    mocks.contactFindFirst.mockResolvedValue({ name: "Sari", notify: null });
    const result = await runFollowUpSweep(now);
    expect(result.outcomes.SENT).toBe(1);
    expect(mocks.enqueueMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        operation: "followup.execute",
        idempotencyKey: "job-1",
        recipient: "6281234567890@s.whatsapp.net",
        text: "Halo kak Sari, masih mau lanjut?",
      }),
    );
  });

  it("batal kalau pelanggan sudah membalas sesudah anchor", async () => {
    mocks.jobFindMany.mockResolvedValue([silentJob]);
    mocks.messageFindFirst.mockResolvedValue({ id: "msg-baru" });
    const result = await runFollowUpSweep(now);
    expect(result.outcomes.CUSTOMER_REPLIED).toBe(1);
    expect(mocks.enqueueMessage).not.toHaveBeenCalled();
  });

  it("batal kalau pemilik sudah membalas manual, tapi balasan otomatis tidak membatalkan", async () => {
    mocks.jobFindMany.mockResolvedValue([silentJob]);
    mocks.messageFindMany.mockResolvedValue([{ senderJid: "628999@s.whatsapp.net", messageJob: null }]);
    let result = await runFollowUpSweep(now);
    expect(result.outcomes.OWNER_REPLIED).toBe(1);
    expect(mocks.enqueueMessage).not.toHaveBeenCalled();

    vi.clearAllMocks();
    mocks.settingsFindMany.mockResolvedValue([]);
    mocks.jobFindMany.mockResolvedValue([silentJob]);
    mocks.jobUpdateMany.mockResolvedValue({ count: 1 });
    mocks.settingsFindUnique.mockResolvedValue(settingsRow);
    mocks.sessionFindFirst.mockResolvedValue({ id: "session-db-1", sessionId: "session-public-1", status: "CONNECTED" });
    mocks.isRecipientSuppressed.mockResolvedValue(false);
    mocks.messageFindFirst.mockResolvedValue(null);
    mocks.messageFindMany.mockResolvedValue([
      { senderJid: "628999@s.whatsapp.net", messageJob: { operation: "autoreply.execute" } },
    ]);
    mocks.contactFindFirst.mockResolvedValue(null);
    mocks.userFindUnique.mockResolvedValue({ id: "tenant-1", role: "USER", ownerId: null });
    mocks.enqueueMessage.mockResolvedValue({ job: { id: "message-job-1" }, idempotent: false });
    result = await runFollowUpSweep(now);
    expect(result.outcomes.SENT).toBe(1);
  });

  it("dilewati kalau nomor opt-out atau kuota habis", async () => {
    mocks.jobFindMany.mockResolvedValue([silentJob]);
    mocks.isRecipientSuppressed.mockResolvedValue(true);
    let result = await runFollowUpSweep(now);
    expect(result.outcomes.OPTED_OUT).toBe(1);
    expect(mocks.enqueueMessage).not.toHaveBeenCalled();

    mocks.isRecipientSuppressed.mockResolvedValue(false);
    mocks.enqueueMessage.mockRejectedValue(new QuotaExceededError("MESSAGES_MONTHLY", BigInt(500)));
    result = await runFollowUpSweep(now);
    expect(result.outcomes.QUOTA_EXCEEDED).toBe(1);
  });

  it("tidak mengirim ke grup atau sesi tenant lain", async () => {
    mocks.jobFindMany.mockResolvedValue([{ ...silentJob, recipientJid: "120363@g.us" }]);
    let result = await runFollowUpSweep(now);
    expect(result.outcomes.RECIPIENT_NOT_PRIVATE).toBe(1);

    // Sesi tidak ditemukan dalam scope tenant job (tenant isolation).
    mocks.jobFindMany.mockResolvedValue([silentJob]);
    mocks.sessionFindFirst.mockResolvedValue(null);
    result = await runFollowUpSweep(now);
    expect(result.outcomes.SESSION_MISSING).toBe(1);
    expect(mocks.sessionFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "session-db-1", userId: "tenant-1" } }),
    );
    expect(mocks.enqueueMessage).not.toHaveBeenCalled();
  });
});

describe("sweep pemicu order katalog", () => {
  const orderJob = {
    ...silentJob,
    id: "job-2",
    trigger: "CATALOG_ORDER",
    catalogOrderId: "order-1",
    dedupeKey: "order:order-1",
  };
  const orderRow = {
    id: "order-1",
    tenantId: "tenant-1",
    code: "ORD-ABC",
    productName: "Parfum Laundry",
    total: 50000,
    customerName: "Sari",
    customerPhone: "081234567890",
    status: "PENDING_PAYMENT",
    expiresAt: new Date(now.getTime() + 30 * 60 * 1000),
    createdAt: anchor,
  };

  it("membuat job pengingat untuk order belum dibayar yang mendekati batas", async () => {
    mocks.settingsFindMany.mockResolvedValue([{ ...settingsRow, silentEnabled: false }]);
    mocks.orderFindMany.mockResolvedValue([orderRow]);
    const result = await runFollowUpSweep(now);
    expect(result.created).toBe(1);
    expect(mocks.jobCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          trigger: "CATALOG_ORDER",
          dedupeKey: "order:order-1",
          recipientJid: "6281234567890@s.whatsapp.net",
        }),
      }),
    );
    // Query order selalu ter-scope tenant pengaturan.
    expect(mocks.orderFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ tenantId: "tenant-1", status: "PENDING_PAYMENT" }) }),
    );
  });

  it("mengirim pengingat dengan variabel order terisi", async () => {
    mocks.jobFindMany.mockResolvedValue([orderJob]);
    mocks.orderFindFirst.mockResolvedValue(orderRow);
    const result = await runFollowUpSweep(now);
    expect(result.outcomes.SENT).toBe(1);
    expect(mocks.enqueueMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        text: "Halo kak Sari, order Parfum Laundry kode ORD-ABC total Rp50.000 belum dibayar.",
      }),
    );
    expect(mocks.orderFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "order-1", tenantId: "tenant-1" } }),
    );
  });

  it("batal kalau order sudah dibayar atau lewat batas", async () => {
    mocks.jobFindMany.mockResolvedValue([orderJob]);
    mocks.orderFindFirst.mockResolvedValue({ ...orderRow, status: "CONFIRMED" });
    let result = await runFollowUpSweep(now);
    expect(result.outcomes.ORDER_SETTLED).toBe(1);

    mocks.orderFindFirst.mockResolvedValue({ ...orderRow, expiresAt: new Date(now.getTime() - 1000) });
    result = await runFollowUpSweep(now);
    expect(result.outcomes.ORDER_EXPIRED).toBe(1);
    expect(mocks.enqueueMessage).not.toHaveBeenCalled();
  });
});
