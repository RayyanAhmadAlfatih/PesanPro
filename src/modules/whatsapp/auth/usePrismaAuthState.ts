import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { AuthenticationCreds, AuthenticationState, BufferJSON, initAuthCreds, SignalDataTypeMap } from "@whiskeysockets/baileys";
import { logger } from "@/lib/logger";
import { encrypt, decrypt, isEncryptedRecord } from "@/lib/crypto";

const SIGNAL_DATA_TYPES = [
    "pre-key",
    "session",
    "sender-key",
    "sender-key-memory",
    "app-state-sync-key",
    "app-state-sync-version",
    "lid-mapping",
    "device-list",
    "tctoken",
    "identity-key",
    "message-secret",
] as const satisfies readonly (keyof SignalDataTypeMap)[];

/**
 * Baileys 7.2 stores one `message-secret` record for almost every message and
 * keeps it indefinitely unless the chat/message is deleted. Persisting those
 * records would quietly turn the auth table into an unbounded per-message
 * store and break PesanPro's 30-day retention promise. Baileys already keeps
 * the newest secrets in memory, so this adapter intentionally treats
 * `message-secret` as memory-only: writes are acknowledged without touching
 * the database, reads miss, and deletes still remove any record persisted by
 * another build. Poll votes/edits/reactions therefore keep working while the
 * process is alive, exactly as they did before Baileys added persistence.
 */
const MEMORY_ONLY_SIGNAL_TYPES = new Set<string>(["message-secret"]);

/**
 * Baileys 7.2 uploads 812 pre-keys at once (7.1 uploaded 5). Firing every
 * record at Prisma concurrently would let one pairing/refill monopolise the
 * database pool shared by all tenants, so auth reads/writes run bounded.
 */
const AUTH_STATE_CONCURRENCY = 20;

async function mapWithConcurrency<T>(items: readonly T[], work: (item: T) => Promise<void>): Promise<void> {
    let nextIndex = 0;
    const workers = Array.from({ length: Math.min(AUTH_STATE_CONCURRENCY, items.length) }, async () => {
        while (nextIndex < items.length) {
            const item = items[nextIndex++];
            await work(item);
        }
    });
    await Promise.all(workers);
}

export function authStateIdFromKey(type: string, key: string): string | null {
    const prefix = `${type}-`;
    if (!key.startsWith(prefix)) return null;

    // The legacy `${type}-${id}` encoding is ambiguous for type names that
    // are prefixes of other type names (`sender-key` vs
    // `sender-key-memory`). Enumeration must not hand Baileys ids belonging
    // to the longer type, or a cleanup could delete the wrong records.
    for (const otherType of SIGNAL_DATA_TYPES) {
        if (otherType !== type && otherType.startsWith(prefix) && key.startsWith(`${otherType}-`)) {
            return null;
        }
    }

    const id = key.slice(prefix.length);
    return id.length > 0 ? id : null;
}

export async function migrateLegacyAuthStateRecords(): Promise<number> {
    const legacyRecords = await prisma.authState.findMany({
        where: {
            value: { not: Prisma.DbNull },
            OR: [{ encValue: null }, { iv: null }, { authTag: null }],
        },
        select: { id: true, value: true },
    });

    for (const record of legacyRecords) {
        const serialized = JSON.stringify(
            record.value,
            BufferJSON.replacer as unknown as Parameters<typeof JSON.stringify>[1],
        );
        const encrypted = encrypt(serialized);
        await prisma.authState.update({
            where: { id: record.id },
            data: { ...encrypted, value: Prisma.DbNull },
        });
    }

    if (legacyRecords.length > 0) {
        logger.success("Auth", `Encrypted ${legacyRecords.length} legacy WhatsApp credential records.`);
    }
    return legacyRecords.length;
}

export const createPrismaAuthState = async (sessionId: string): Promise<{ state: AuthenticationState, saveCreds: () => Promise<void> }> => {

    // Helper to read JSON with Buffer handling — supports encrypted (Gate 0) and legacy plaintext.
    // Database/decrypt failures must propagate: returning null here looks
    // exactly like "no credentials yet", so a transient outage could make
    // Baileys initialise fresh creds and overwrite a healthy session.
    const readData = async (type: string, id: string) => {
        const key = `${type}-${id}`;
        const data = await prisma.authState.findUnique({
            where: { sessionId_key: { sessionId, key } }
        });
        if (!data) return null;

        // Prefer encrypted fields (Gate 0)
        if (isEncryptedRecord(data as unknown as { encValue?: string | null; iv?: string | null; authTag?: string | null })) {
            try {
                const rec = data as unknown as { encValue: string; iv: string; authTag: string };
                const plaintext = decrypt(rec.encValue, rec.iv, rec.authTag);
                return JSON.parse(plaintext, BufferJSON.reviver);
            } catch (e) {
                logger.error("Auth", `Failed to decrypt auth state ${key}:`, e);
                // Fall back to legacy value if decrypt fails (e.g. key rotation issue)
                if (data.value) {
                    return JSON.parse(JSON.stringify(data.value), BufferJSON.reviver);
                }
                throw e;
            }
        }

        if (data.value) {
            return JSON.parse(JSON.stringify(data.value), BufferJSON.reviver);
        }
        return null;
    };

    // Helper to write data — always encrypted (Gate 0). Errors propagate so
    // Baileys' cache/transaction layer never treats an uncommitted write as
    // durable and can retry instead of silently losing Signal state.
    const writeData = async (type: string, id: string, data: unknown) => {
        const key = `${type}-${id}`;
        const serialized = JSON.stringify(data, BufferJSON.replacer as unknown as Parameters<typeof JSON.stringify>[1]);
        const { encValue, iv, authTag } = encrypt(serialized);

        await prisma.authState.upsert({
            where: { sessionId_key: { sessionId, key } },
            create: { sessionId, key, encValue, iv, authTag, value: Prisma.DbNull },
            update: { encValue, iv, authTag, value: Prisma.DbNull },
        });
    };

    const removeData = async (type: string, id: string) => {
        const key = `${type}-${id}`;
        await prisma.authState.deleteMany({
            where: { sessionId, key }
        });
    }


    const creds: AuthenticationCreds = (await readData('creds', 'me')) || initAuthCreds();

    // Baileys <7.2.2 could persist a poisoned LID->phone mapping from a
    // forged call stanza (GHSA-gr39-hf76-ppfv). Upgrading stops new
    // poisoning but does not clean rows already stored, and a restart only
    // clears the in-memory cache. Purge stored mappings once per session;
    // Baileys re-resolves them from WhatsApp on demand. Signal sessions are
    // keyed separately and are not touched.
    const lidPurgeMarker = await readData('security', 'lid-mapping-purged-baileys-7.2.3');
    if (!lidPurgeMarker) {
        const purged = await prisma.authState.deleteMany({
            where: { sessionId, key: { startsWith: 'lid-mapping-' } },
        });
        await writeData('security', 'lid-mapping-purged-baileys-7.2.3', { purgedAt: Date.now() });
        if (purged.count > 0) {
            logger.info("Auth", `Purged ${purged.count} pre-7.2.2 LID mapping records for session ${sessionId}.`);
        }
    }

    // creds.update can fire several times in quick succession (pairing set
    // + rollback, pre-key counters). Serialise writes so a slow older
    // snapshot can never land after and overwrite a newer one.
    let saveCredsChain: Promise<void> = Promise.resolve();
    const saveCreds = (): Promise<void> => {
        const run = saveCredsChain.then(() => writeData('creds', 'me', creds));
        saveCredsChain = run.catch(() => undefined);
        return run;
    };

    return {
        state: {
            creds,
            keys: {
                get: async (type, ids) => {
                    if (MEMORY_ONLY_SIGNAL_TYPES.has(type)) return {};
                    const data: { [key: string]: SignalDataTypeMap[typeof type] } = {};
                    await mapWithConcurrency(ids, async id => {
                        let value = await readData(type, id);
                        if (type === 'app-state-sync-key' && value) {
                            value = BufferJSON.reviver(null, value);
                        }
                        if (value) {
                            data[id] = value;
                        }
                    });
                    return data;
                },
                set: async (data) => {
                    const tasks: Array<() => Promise<void>> = [];
                    for (const category in data) {
                        const categoryData = data[category as keyof typeof data];
                        if (!categoryData) continue;

                        for (const id in categoryData) {
                            const value = categoryData[id];
                            if (MEMORY_ONLY_SIGNAL_TYPES.has(category) && value) {
                                // See MEMORY_ONLY_SIGNAL_TYPES above.
                                continue;
                            }
                            tasks.push(value
                                ? () => writeData(category, id, value)
                                : () => removeData(category, id));
                        }
                    }
                    await mapWithConcurrency(tasks, (task) => task());
                },
                // Baileys 7.2 needs enumeration to delete records belonging
                // to a cleared/deleted chat and to migrate auth state.
                // Page by primary key so a session with thousands of
                // pre-keys/sessions never loads the whole table at once.
                listIds: async function* (type) {
                    if (MEMORY_ONLY_SIGNAL_TYPES.has(type)) return;
                    const prefix = `${type}-`;
                    let cursor: string | undefined;
                    for (;;) {
                        const rows = await prisma.authState.findMany({
                            where: { sessionId, key: { startsWith: prefix } },
                            select: { id: true, key: true },
                            orderBy: { id: "asc" },
                            take: 500,
                            ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
                        });
                        if (rows.length === 0) return;
                        for (const row of rows) {
                            const id = authStateIdFromKey(type, row.key);
                            if (id) yield id;
                        }
                        if (rows.length < 500) return;
                        cursor = rows[rows.length - 1].id;
                    }
                }
            }
        },
        saveCreds
    }
}
