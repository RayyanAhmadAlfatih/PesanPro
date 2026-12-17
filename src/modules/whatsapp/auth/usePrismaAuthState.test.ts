import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    findUnique: vi.fn(),
    findMany: vi.fn(),
    upsert: vi.fn(),
    deleteMany: vi.fn(),
    decrypt: vi.fn((value: string) => value),
}));

vi.mock("@/lib/prisma", () => ({
    prisma: {
        authState: {
            findUnique: mocks.findUnique,
            findMany: mocks.findMany,
            upsert: mocks.upsert,
            deleteMany: mocks.deleteMany,
        },
    },
}));

vi.mock("@/lib/crypto", () => ({
    encrypt: (value: string) => ({ encValue: value, iv: "iv", authTag: "tag" }),
    decrypt: mocks.decrypt,
    isEncryptedRecord: (record: { encValue?: string | null; iv?: string | null; authTag?: string | null }) =>
        Boolean(record.encValue && record.iv && record.authTag),
}));

vi.mock("@/lib/logger", () => ({
    logger: { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));

import { authStateIdFromKey, createPrismaAuthState } from "./usePrismaAuthState";

describe("Prisma Baileys auth state", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.findUnique.mockResolvedValue(null);
        mocks.findMany.mockResolvedValue([]);
        mocks.upsert.mockResolvedValue({});
        mocks.deleteMany.mockResolvedValue({ count: 1 });
        mocks.decrypt.mockImplementation((value: string) => value);
    });

    it("does not persist Baileys 7.2 message secrets", async () => {
        const { state } = await createPrismaAuthState("session-1");
        vi.clearAllMocks();

        await state.keys.set({
            "message-secret": {
                "chat_sender_message": { secret: Buffer.alloc(32), timestampS: 123 },
            },
        });
        const loaded = await state.keys.get("message-secret", ["chat_sender_message"]);

        expect(loaded).toEqual({});
        expect(mocks.upsert).not.toHaveBeenCalled();
        expect(mocks.findUnique).not.toHaveBeenCalled();
    });

    it("still deletes a message secret persisted by another build", async () => {
        const { state } = await createPrismaAuthState("session-1");
        vi.clearAllMocks();

        await state.keys.set({ "message-secret": { old: null } });

        expect(mocks.deleteMany).toHaveBeenCalledWith({
            where: { sessionId: "session-1", key: "message-secret-old" },
        });
    });

    it("lists ids without mixing sender-key and sender-key-memory records", async () => {
        mocks.findMany.mockResolvedValue([
            { id: "1", key: "sender-key-628123@g.us" },
            { id: "2", key: "sender-key-memory-628123@g.us" },
        ]);
        const { state } = await createPrismaAuthState("session-1");

        const ids: string[] = [];
        for await (const id of state.keys.listIds!("sender-key")) ids.push(id);

        expect(ids).toEqual(["628123@g.us"]);
        expect(authStateIdFromKey("sender-key", "sender-key-memory-628123@g.us")).toBeNull();
        expect(authStateIdFromKey("sender-key-memory", "sender-key-memory-628123@g.us")).toBe("628123@g.us");
    });

    it("bounds concurrent writes when Baileys uploads a full pre-key batch", async () => {
        const { state } = await createPrismaAuthState("session-1");
        vi.clearAllMocks();
        let active = 0;
        let maxActive = 0;
        mocks.upsert.mockImplementation(async () => {
            active++;
            maxActive = Math.max(maxActive, active);
            await new Promise((resolve) => setTimeout(resolve, 1));
            active--;
            return {};
        });
        const preKeys = Object.fromEntries(
            Array.from({ length: 100 }, (_, index) => [String(index), { public: Buffer.alloc(32), private: Buffer.alloc(32) }]),
        );

        await state.keys.set({ "pre-key": preKeys });

        expect(mocks.upsert).toHaveBeenCalledTimes(100);
        expect(maxActive).toBeLessThanOrEqual(20);
    });

    it("propagates database write failures instead of pretending state is durable", async () => {
        const { state } = await createPrismaAuthState("session-1");
        mocks.upsert.mockRejectedValueOnce(new Error("database unavailable"));

        await expect(state.keys.set({ session: { abc: Buffer.from([1, 2, 3]) } }))
            .rejects.toThrow("database unavailable");
    });

    it("propagates credential read failures instead of initialising fresh creds", async () => {
        mocks.findUnique.mockRejectedValueOnce(new Error("database unavailable"));

        await expect(createPrismaAuthState("session-1")).rejects.toThrow("database unavailable");
    });

    it("purges pre-7.2.2 LID mappings once per session", async () => {
        await createPrismaAuthState("session-1");

        expect(mocks.deleteMany).toHaveBeenCalledWith({
            where: { sessionId: "session-1", key: { startsWith: "lid-mapping-" } },
        });
        expect(mocks.upsert).toHaveBeenCalledWith(expect.objectContaining({
            where: { sessionId_key: { sessionId: "session-1", key: "security-lid-mapping-purged-baileys-7.2.3" } },
        }));
    });

    it("does not purge LID mappings again after the marker exists", async () => {
        mocks.findUnique.mockImplementation(async ({ where }: { where: { sessionId_key: { key: string } } }) =>
            where.sessionId_key.key.startsWith("security-")
                ? { encValue: JSON.stringify({ purgedAt: 1 }), iv: "iv", authTag: "tag", value: null }
                : null);

        await createPrismaAuthState("session-1");

        expect(mocks.deleteMany).not.toHaveBeenCalled();
    });

    it("serialises credential writes so an older snapshot cannot overwrite a newer one", async () => {
        const { saveCreds } = await createPrismaAuthState("session-1");
        vi.clearAllMocks();
        let releaseFirst!: () => void;
        mocks.upsert
            .mockImplementationOnce(() => new Promise((resolve) => { releaseFirst = () => resolve({}); }))
            .mockResolvedValue({});

        const first = saveCreds();
        const second = saveCreds();
        await new Promise((resolve) => setTimeout(resolve, 5));
        expect(mocks.upsert).toHaveBeenCalledTimes(1);

        releaseFirst();
        await Promise.all([first, second]);
        expect(mocks.upsert).toHaveBeenCalledTimes(2);
    });

    it("propagates decrypt failures when no legacy plaintext exists", async () => {
        mocks.findUnique.mockResolvedValueOnce({
            encValue: "ciphertext",
            iv: "iv",
            authTag: "tag",
            value: null,
        });
        mocks.decrypt.mockImplementationOnce(() => {
            throw new Error("bad auth tag");
        });

        await expect(createPrismaAuthState("session-1")).rejects.toThrow("bad auth tag");
    });
});
