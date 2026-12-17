import { describe, expect, it } from "vitest";
import { canAdvanceMessageStatus, mapBaileysMessageStatus } from "./message-status";

describe("Baileys message status mapping", () => {
    it("maps proto status values without shifting them forward", () => {
        expect(mapBaileysMessageStatus(0)).toBe("FAILED");
        expect(mapBaileysMessageStatus(1)).toBe("PENDING");
        expect(mapBaileysMessageStatus(2)).toBe("SENT");
        expect(mapBaileysMessageStatus(3)).toBe("DELIVERED");
        expect(mapBaileysMessageStatus(4)).toBe("READ");
        expect(mapBaileysMessageStatus(5)).toBe("READ");
    });

    it("ignores updates that carry no status", () => {
        expect(mapBaileysMessageStatus(undefined)).toBeNull();
        expect(mapBaileysMessageStatus(null)).toBeNull();
        expect(mapBaileysMessageStatus(99)).toBeNull();
    });

    it("never moves a delivered/read message backwards", () => {
        expect(canAdvanceMessageStatus("READ", "PENDING")).toBe(false);
        expect(canAdvanceMessageStatus("DELIVERED", "SENT")).toBe(false);
        expect(canAdvanceMessageStatus("READ", "FAILED")).toBe(false);
        expect(canAdvanceMessageStatus("SENT", "DELIVERED")).toBe(true);
        expect(canAdvanceMessageStatus("SENT", "FAILED")).toBe(true);
        expect(canAdvanceMessageStatus("FAILED", "SENT")).toBe(true);
    });
});
