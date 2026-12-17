import type { MessageStatus } from "@prisma/client";

/**
 * Baileys `messages.update` status uses proto.WebMessageInfo.Status:
 * ERROR=0, PENDING=1, SERVER_ACK=2, DELIVERY_ACK=3, READ=4, PLAYED=5.
 * Many 7.2 updates (poll votes, stars, media retry, ...) carry no status at
 * all; those must return null so callers leave the stored status untouched
 * instead of resetting a READ message back to PENDING.
 */
export function mapBaileysMessageStatus(status: unknown): MessageStatus | null {
    switch (status) {
        case 0:
            return "FAILED";
        case 1:
            return "PENDING";
        case 2:
            return "SENT";
        case 3:
            return "DELIVERED";
        case 4:
        case 5:
            return "READ";
        default:
            return null;
    }
}

const STATUS_RANK: Record<MessageStatus, number> = {
    PENDING: 0,
    SENT: 1,
    DELIVERED: 2,
    READ: 3,
    FAILED: -1,
};

/** Delivery status only moves forward; a late ERROR ack must not erase READ. */
export function canAdvanceMessageStatus(current: MessageStatus, next: MessageStatus): boolean {
    if (current === next) return true;
    if (next === "FAILED") return current === "PENDING" || current === "SENT";
    if (current === "FAILED") return next !== "PENDING";
    return STATUS_RANK[next] > STATUS_RANK[current];
}
