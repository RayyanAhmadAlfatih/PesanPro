import { beforeEach, describe, expect, it, vi } from "vitest";

// In-memory ledger/counter fake so quota tests prove the counter actually
// moves, not just that a mock was called.
const fake = vi.hoisted(() => {
  const state = {
    counter: { id: "counter-1", consumed: BigInt(0), reserved: BigInt(0) },
    ledgers: [] as Array<Record<string, unknown>>,
    seq: 0,
  };
  const tx = {
    subscription: { findUnique: async () => null },
    usageCounter: {
      upsert: async () => state.counter,
      findUnique: async () => state.counter,
      update: async ({ data }: { data: Record<string, { increment?: bigint; decrement?: bigint }> }) => {
        for (const field of ["consumed", "reserved"] as const) {
          const change = data[field];
          if (!change) continue;
          if (change.increment) state.counter[field] += change.increment;
          if (change.decrement) state.counter[field] -= change.decrement;
        }
        return state.counter;
      },
    },
    usageLedger: {
      findMany: async ({ where }: { where: { idempotencyKey: string; operation: { in: string[] } } }) =>
        state.ledgers.filter(
          (row) => row.idempotencyKey === where.idempotencyKey && where.operation.in.includes(row.operation as string),
        ),
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const row = { id: `ledger-${++state.seq}`, apiKeyId: null, ...data };
        state.ledgers.push(row);
        return row;
      },
    },
  };
  return { state, tx };
});

vi.mock("./prisma", () => ({
  prisma: { $transaction: async (operation: (tx: unknown) => unknown) => operation(fake.tx) },
}));
vi.mock("./billing", () => ({
  resolveTenantId: async () => "tenant-1",
  requireEntitlement: async () => ({ limit: BigInt(100) }),
}));

import {
  commitReservedUsage,
  getUsagePeriod,
  releaseReservedUsage,
  reserveUsage,
} from "./usage";

describe("subscription-aligned usage periods", () => {
  it("aligns monthly periods to the subscription start day", () => {
    const period = getUsagePeriod(
      new Date("2026-01-15T08:30:00.000Z"),
      new Date("2026-08-29T00:00:00.000Z"),
    );
    expect(period.start.toISOString()).toBe("2026-08-15T08:30:00.000Z");
    expect(period.end.toISOString()).toBe("2026-09-15T08:30:00.000Z");
  });

  it("uses the previous anniversary before the current month's billing day", () => {
    const period = getUsagePeriod(
      new Date("2026-01-20T00:00:00.000Z"),
      new Date("2026-08-10T00:00:00.000Z"),
    );
    expect(period.start.toISOString()).toBe("2026-07-20T00:00:00.000Z");
    expect(period.end.toISOString()).toBe("2026-08-20T00:00:00.000Z");
  });

  it("clamps month-end subscriptions without drifting", () => {
    const february = getUsagePeriod(
      new Date("2026-01-31T00:00:00.000Z"),
      new Date("2026-02-28T12:00:00.000Z"),
    );
    expect(february.start.toISOString()).toBe("2026-02-28T00:00:00.000Z");
    expect(february.end.toISOString()).toBe("2026-03-31T00:00:00.000Z");
  });
});

describe("quota reservation attempt chain", () => {
  const base = { userId: "user-1", feature: "MESSAGES_MONTHLY" as const, idempotencyKey: "broadcast-messages:key-1" };

  beforeEach(() => {
    fake.state.counter = { id: "counter-1", consumed: BigInt(0), reserved: BigInt(0) };
    fake.state.ledgers = [];
    fake.state.seq = 0;
  });

  it("retry after release reserves again and commit actually charges the counter", async () => {
    const first = await reserveUsage({ ...base, amount: BigInt(2) });
    expect(first.idempotent).toBe(false);
    expect(fake.state.counter.reserved).toBe(BigInt(2));

    await releaseReservedUsage(base);
    expect(fake.state.counter.reserved).toBe(BigInt(0));
    expect(fake.state.counter.consumed).toBe(BigInt(0));

    // The blocking bug: this retry used to return the released reservation
    // idempotently and the commit below charged nothing.
    const retry = await reserveUsage({ ...base, amount: BigInt(2) });
    expect(retry.idempotent).toBe(false);
    expect(retry.effectiveIdempotencyKey).not.toBe(base.idempotencyKey);
    expect(fake.state.counter.reserved).toBe(BigInt(2));

    await commitReservedUsage(base);
    expect(fake.state.counter.reserved).toBe(BigInt(0));
    expect(fake.state.counter.consumed).toBe(BigInt(2));
  });

  it("commit after a concurrent attempt released still charges exactly once", async () => {
    await reserveUsage({ ...base, amount: BigInt(3) });
    await releaseReservedUsage(base);

    await commitReservedUsage(base);
    expect(fake.state.counter.consumed).toBe(BigInt(3));
    expect(fake.state.counter.reserved).toBe(BigInt(0));

    const again = await commitReservedUsage(base);
    expect(again.idempotent).toBe(true);
    expect(fake.state.counter.consumed).toBe(BigInt(3));
  });

  it("shared reservation is idempotent and release after commit never refunds", async () => {
    await reserveUsage({ ...base, amount: BigInt(2) });
    const shared = await reserveUsage({ ...base, amount: BigInt(2) });
    expect(shared.idempotent).toBe(true);
    expect(fake.state.counter.reserved).toBe(BigInt(2));

    await commitReservedUsage(base);
    const lateRelease = await releaseReservedUsage(base);
    expect(lateRelease.idempotent).toBe(true);
    expect(fake.state.counter.consumed).toBe(BigInt(2));
    expect(fake.state.counter.reserved).toBe(BigInt(0));

    const afterCommit = await reserveUsage({ ...base, amount: BigInt(2) });
    expect(afterCommit.idempotent).toBe(true);
    expect(fake.state.counter.reserved).toBe(BigInt(0));
  });

  it("commit with an amount fallback charges when no reservation exists", async () => {
    await commitReservedUsage({ ...base, amount: BigInt(5) });
    expect(fake.state.counter.consumed).toBe(BigInt(5));
    expect(fake.state.counter.reserved).toBe(BigInt(0));
  });
});
