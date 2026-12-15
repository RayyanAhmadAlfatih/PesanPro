import { describe, expect, it } from "vitest";
import { buildUsageView, daysLeftUntil, usagePercent, usageTone } from "./usage-view";

const entitlements = [
  { feature: "MESSAGES_MONTHLY", enabled: true, limit: "500" },
  { feature: "BROADCASTS_MONTHLY", enabled: true, limit: "4" },
  { feature: "DEVICES", enabled: true, limit: "1" },
];

describe("usage view (#76)", () => {
  it("counts consumed + reserved against the plan limit", () => {
    const view = buildUsageView({
      status: "TRIAL",
      planCode: "TRIAL",
      trialEndsAt: "2026-12-28T00:00:00.000Z",
      entitlements,
      usage: [{ feature: "MESSAGES_MONTHLY", consumed: "120", reserved: "5" }],
      now: new Date("2026-12-14T12:00:00.000Z"),
    });
    expect(view.isTrial).toBe(true);
    expect(view.messagesUsed).toBe(125);
    expect(view.messagesLimit).toBe(500);
    expect(view.percent).toBe(25);
    expect(view.daysLeft).toBe(14);
    expect(view.showTrialWarning).toBe(false);
  });

  it("only counts a sent message for the checklist when it left reserved", () => {
    const queued = buildUsageView({
      status: "TRIAL",
      planCode: "TRIAL",
      trialEndsAt: "2026-12-28T00:00:00.000Z",
      entitlements,
      usage: [{ feature: "MESSAGES_MONTHLY", consumed: "0", reserved: "3" }],
      now: new Date("2026-12-14T12:00:00.000Z"),
    });
    expect(queued.messagesUsed).toBe(3);
    expect(queued.messagesSent).toBe(0);

    const sent = buildUsageView({
      status: "TRIAL",
      planCode: "TRIAL",
      trialEndsAt: "2026-12-28T00:00:00.000Z",
      entitlements,
      usage: [{ feature: "MESSAGES_MONTHLY", consumed: "2", reserved: "1" }],
      now: new Date("2026-12-14T12:00:00.000Z"),
    });
    expect(sent.messagesSent).toBe(2);
  });

  it("warns trial users at <=3 days left or >80% used", () => {
    const byDays = buildUsageView({
      status: "TRIAL",
      planCode: "TRIAL",
      trialEndsAt: "2026-12-17T00:00:00.000Z",
      entitlements,
      usage: [],
      now: new Date("2026-12-14T12:00:00.000Z"),
    });
    expect(byDays.showTrialWarning).toBe(true);

    const byUsage = buildUsageView({
      status: "TRIAL",
      planCode: "TRIAL",
      trialEndsAt: "2026-12-28T00:00:00.000Z",
      entitlements,
      usage: [{ feature: "MESSAGES_MONTHLY", consumed: 401, reserved: 0 }],
      now: new Date("2026-12-14T12:00:00.000Z"),
    });
    expect(byUsage.percent).toBe(80);
    expect(byUsage.showTrialWarning).toBe(true);
    expect(byUsage.tone).toBe("warning");

    const over = buildUsageView({
      status: "TRIAL",
      planCode: "TRIAL",
      trialEndsAt: "2026-12-28T00:00:00.000Z",
      entitlements,
      usage: [{ feature: "MESSAGES_MONTHLY", consumed: 420, reserved: 0 }],
      now: new Date("2026-12-14T12:00:00.000Z"),
    });
    expect(over.showTrialWarning).toBe(true);
    expect(over.tone).toBe("warning");
  });

  it("paid users are not trial and get no trial warning", () => {
    const view = buildUsageView({
      status: "ACTIVE",
      planCode: "STARTER",
      endsAt: "2026-12-16T00:00:00.000Z",
      entitlements,
      usage: [{ feature: "MESSAGES_MONTHLY", consumed: 499, reserved: 0 }],
      now: new Date("2026-12-14T12:00:00.000Z"),
    });
    expect(view.isTrial).toBe(false);
    expect(view.showTrialWarning).toBe(false);
    expect(view.tone).toBe("danger");
  });

  it("unlimited or missing limits produce no percent", () => {
    expect(usagePercent(10, null)).toBeNull();
    expect(usagePercent(10, 0)).toBeNull();
    expect(usageTone(null)).toBe("normal");
    expect(daysLeftUntil(null)).toBeNull();
    expect(daysLeftUntil("2026-12-13T00:00:00.000Z", new Date("2026-12-14T00:00:00.000Z"))).toBe(0);
  });
});
