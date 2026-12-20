import { randomUUID } from "node:crypto";
import makeWASocket, {
    DisconnectReason,
    makeCacheableSignalKeyStore,
    WASocket,
    ConnectionState,
    type AnyMessageContent,
    type MiscMessageGenerationOptions,
} from "@whiskeysockets/baileys";
import { prisma } from "@/lib/prisma";
import { browserIdentity } from "@/lib/wa-device-identity";
import { createPrismaAuthState } from "./auth/usePrismaAuthState";
import { Server } from "socket.io";
import { emitSessionEvent } from "@/server/socket-rooms";
import pino from "pino";
import { bindSessionStore } from "./store";
import { syncGroups } from "./store/groups";
import { bindContactSync } from "./store/contacts";
import { bindPpGuard } from "./store/ppguard";
import { antispam } from "./antispam";
import { logger } from "@/lib/logger";
import { notifySessionOwner } from "@/lib/session-alerts";
import { onConnectionUpdate } from "@/lib/webhook";
import { normalizePhoneNumber } from "@/lib/message-recipient";
import { claimTrialNumber, denyTrialForReusedNumber, isTrialClaimAllowed, normalizeTrialNumber } from "@/lib/trial";
import { Prisma, type DeviceStatus } from "@prisma/client";

const MAX_RECONNECT_ATTEMPTS = 3;
// Baileys only reports a dead socket when its own keep-alive notices missing
// traffic. On 2026-10-21 the session stayed CONNECTED for hours while inbound
// messages stopped arriving, so the app needs its own check that does not trust
// the stored status.
const HEALTH_CHECK_INTERVAL_MS = 60_000;
const HEALTH_PROBE_TIMEOUT_MS = 20_000;
const MAX_HEALTH_PROBE_FAILURES = 2;

export type HealthCheckResult = "ok" | "degraded" | "restarted" | "skipped";

export class WhatsAppInstance {
    socket: WASocket | null = null;
    qr: string | null = null;
    rq: string | null = null;
    status: DeviceStatus = "DISCONNECTED";
    sessionId: string;
    userId: string;
    io: Server;
    config: Record<string, unknown> = {};
    startTime: Date | null = null;
    pairingCode: string | null = null;

    isStopped: boolean = false;
    /** Set by the manager when the owner logs out on purpose, so no alert is raised. */
    isLoggingOut: boolean = false;
    private reconnectCount: number = 0;
    private healthTimer: ReturnType<typeof setInterval> | null = null;
    private healthProbeFailures: number = 0;
    private isRestarting: boolean = false;
    private lastInboundAt: number | null = null;
    /** Last status sent to webhook subscribers; QR refreshes must not repeat it. */
    private lastWebhookStatus: DeviceStatus | null = null;
    /** Called when instance auto-stops or logs out — lets manager remove it from Map */
    onRemovedFromManager: (() => void) | null = null;

    constructor(sessionId: string, userId: string, io: Server) {
        this.sessionId = sessionId;
        this.userId = userId;
        this.io = io;
    }

    async init() {
        this.status = "CONNECTING";
        const sessionData = await prisma.session.findUnique({
            where: { sessionId: this.sessionId },
            include: { botConfig: true }
        });
        if (!sessionData) {
            logger.warn("Instance", `Session ${this.sessionId} not found in DB, aborting init`);
            return;
        }
        this.config = typeof sessionData.config === "object" && sessionData.config !== null && !Array.isArray(sessionData.config)
            ? sessionData.config
            : {};
        const botConfig = sessionData.botConfig;

        const { state, saveCreds } = await createPrismaAuthState(this.sessionId);

        // Deliberately no fetchLatestBaileysVersion(): it reads Baileys'
        // master branch at runtime with no timeout, so every session start
        // depended on GitHub being reachable and could pair this pinned
        // library with an untested WhatsApp protocol version. Omitting
        // `version` uses the protocol version bundled and tested with the
        // exact Baileys release in package.json.
        const socket = makeWASocket({
            logger: pino({ level: process.env.BAILEYS_LOG_LEVEL || "error" }),
            printQRInTerminal: false,
            auth: {
                creds: state.creds,
                keys: makeCacheableSignalKeyStore(state.keys, pino({ level: process.env.BAILEYS_LOG_LEVEL || "error" })),
            },
            browser: browserIdentity(this.sessionId),
            markOnlineOnConnect: botConfig?.alwaysOnline ?? true,
            // Full-history sync stays OFF by product policy, not by tuning:
            // the public FAQ promises we never pull old conversation history,
            // and a full-sync request streams the entire chat archive of the
            // linked number through memory on connect. On 2026-10-17 that
            // storm pushed ~1.1M messages through the store handlers in one
            // pass and OOM-looped the launch box three times.
            syncFullHistory: false,
        });
        this.socket = socket;

        // Apply Anti-Spam Wrapper to sendMessage
        const originalSendMessage = socket.sendMessage.bind(socket);
        const sessionId = this.sessionId;
        const sendMessage = async (jid: string, content: AnyMessageContent, options?: MiscMessageGenerationOptions) => {
            await antispam.enqueue(sessionId, jid, content);
            return originalSendMessage(jid, content, options);
        };
        socket.sendMessage = sendMessage;

        // Bind Store for DB Sync
        bindSessionStore(socket, this.sessionId, this.io);

        // Bind Contact Sync
        bindContactSync(socket, this.sessionId);

        // saveCreds now surfaces database failures instead of swallowing
        // them; an event handler must log that failure rather than turn it
        // into an unhandled rejection that can take down every tenant.
        socket.ev.on("creds.update", () => {
            void saveCreds().catch((error) => {
                logger.error("Instance", `Failed to persist WhatsApp credentials for session ${this.sessionId}`, error);
            });
        });

        // Any frame arriving from WhatsApp proves the socket is still live. The
        // health check reports this age when it has to reconnect a silent session.
        const markInboundActivity = () => { this.lastInboundAt = Date.now(); };
        socket.ev.on("messages.upsert", markInboundActivity);
        socket.ev.on("messages.update", markInboundActivity);

        socket.ev.on("connection.update", async (update) => {
            // A socket replaced by a newer init() must not overwrite current state.
            if (socket !== this.socket) return;
            await this.handleConnectionUpdate(update);
        });
    }

    /**
     * Emit a status to the dashboard and to webhook subscribers. Only a real
     * status transition is published; repeated QR frames keep the same status
     * and must not create duplicate connection.update deliveries.
     */
    private emitConnectionUpdate(status: DeviceStatus, qr: string | null = null, pairingCode: string | null = null) {
        emitSessionEvent(this.io, this.sessionId, "connection.update", {
            status,
            qr,
            ...(pairingCode ? { pairingCode } : {}),
        }, "device");
        if (this.lastWebhookStatus === status) return;
        this.lastWebhookStatus = status;
        void onConnectionUpdate(this.sessionId, status);
    }

    async handleConnectionUpdate(update: Partial<ConnectionState>) {
        const { connection, lastDisconnect, qr } = update;

        try {
            if (qr) {
                if (this.isStopped) return;
                // Reset reconnect count on new QR (user is re-scanning)
                this.reconnectCount = 0;
                this.qr = qr;
                this.status = "QR_REQUIRED";

                this.emitConnectionUpdate(this.status, qr);

                await prisma.session.update({
                    where: { sessionId: this.sessionId },
                    data: { qr, status: "QR_REQUIRED" }
                });
            }

            if (connection === "close") {
                this.stopHealthMonitor();
                const disconnectError = lastDisconnect?.error as Error & { output?: { statusCode?: number } };
                const code = disconnectError?.output?.statusCode;
                const isLoggedOut = code === DisconnectReason.loggedOut;

                if (isLoggedOut) {
                    // Logged out: stop permanently, remove from memory
                    this.status = "LOGGED_OUT";
                    this.socket = null;
                    this.config = {};
                    this.emitConnectionUpdate("LOGGED_OUT");

                    logger.info("Instance", `Session ${this.sessionId} logged out. Deleting credentials...`);
                    try {
                        await prisma.$transaction([
                            prisma.session.update({
                                where: { sessionId: this.sessionId },
                                data: { status: "LOGGED_OUT", qr: null }
                            }),
                            prisma.authState.deleteMany({
                                where: { sessionId: this.sessionId }
                            })
                        ]);
                    } catch { /* ignore */ }
                    logger.success("Instance", `Session ${this.sessionId} credentials deleted.`);

                    if (!this.isLoggingOut) {
                        await notifySessionOwner({
                            userId: this.userId,
                            sessionId: this.sessionId,
                            kind: "LOGGED_OUT",
                        });
                    }

                    // Remove from memory manager
                    this.onRemovedFromManager?.();
                    return;
                }

                if (this.isStopped) {
                    // Explicitly stopped: preserve creds for restart
                    this.status = "STOPPED";
                    this.socket = null;
                    this.reconnectCount = 0;
                    this.emitConnectionUpdate("STOPPED");

                    await prisma.session.update({
                        where: { sessionId: this.sessionId },
                        data: { status: "STOPPED", qr: null }
                    }).catch(() => {});
                    logger.warn("Instance", `Session ${this.sessionId} stopped. Credentials preserved.`);

                    // Remove from memory manager
                    this.onRemovedFromManager?.();
                    return;
                }

                // Unexpected disconnect: retry with limit
                this.reconnectCount++;
                const remaining = MAX_RECONNECT_ATTEMPTS - this.reconnectCount + 1;

                if (remaining > 0) {
                    this.status = "RECONNECTING";
                    this.emitConnectionUpdate("RECONNECTING");
                    await prisma.session.update({
                        where: { sessionId: this.sessionId },
                        data: { status: "RECONNECTING", qr: null }
                    }).catch(() => {});

                    logger.warn("Instance",
                        `Session ${this.sessionId} disconnected. Reconnecting (${this.reconnectCount}/${MAX_RECONNECT_ATTEMPTS})...`
                    );
                    setTimeout(() => {
                        if (this.isStopped) return;
                        // Auth-state reads now surface database failures.
                        // A failed reconnect must mark the session FAILED
                        // (so manager reconciliation retries it with
                        // backoff), never escape as an unhandled rejection
                        // that can terminate every tenant's process.
                        void this.init().catch(async (error) => {
                            logger.error("Instance", `Session ${this.sessionId} reconnect failed`, error);
                            try { this.socket?.end(undefined); } catch { /* already closed */ }
                            this.socket = null;
                            this.status = "FAILED";
                            this.emitConnectionUpdate("FAILED");
                            await prisma.session.update({
                                where: { sessionId: this.sessionId },
                                data: { status: "FAILED", qr: null },
                            }).catch(() => undefined);
                            this.onRemovedFromManager?.();
                        });
                    }, 3000);
                } else {
                    // Max retries exceeded — auto-stop
                    this.status = "STOPPED";
                    this.socket = null;
                    this.reconnectCount = 0;
                    this.isStopped = true; // prevent further retries
                    this.emitConnectionUpdate("STOPPED");

                    await prisma.session.update({
                        where: { sessionId: this.sessionId },
                        data: { status: "STOPPED", qr: null }
                    }).catch(() => {});
                    logger.error("Instance",
                        `Session ${this.sessionId} max reconnects (${MAX_RECONNECT_ATTEMPTS}) reached. Auto-stopped.`
                    );

                    await notifySessionOwner({
                        userId: this.userId,
                        sessionId: this.sessionId,
                        kind: "STOPPED",
                    });

                    // Remove from memory manager
                    this.onRemovedFromManager?.();
                }
            }

            if (connection === "open") {
                // Connected — reset reconnect count
                this.reconnectCount = 0;
                this.isStopped = false;
                this.status = "CONNECTED";
                this.qr = null;
                this.startTime = new Date();

                // Nomor device baru diketahui setelah koneksi terbuka. Periksa
                // di sini, sebelum akun dianggap siap dipakai.
                if (!(await this.enforceTrialNumber())) return;

                this.emitConnectionUpdate("CONNECTED");

                try {
                    await syncGroups(this.socket as WASocket, this.sessionId);
                } catch (e) {
                    logger.error("Instance", "Group sync failed:", e);
                }

                bindPpGuard(this.socket as WASocket, this.sessionId);

                await prisma.session.update({
                    where: { sessionId: this.sessionId },
                    data: { status: "CONNECTED", qr: null }
                });

                logger.success("Instance", `Session ${this.sessionId} connected and synced successfully`);

                this.startHealthMonitor();
            }
        } catch (error: unknown) {
            if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
                logger.warn("Instance", `Session ${this.sessionId} record not found during update. Stopping.`);
                this.socket?.end(undefined);
                this.socket = null;
            } else {
                logger.error("Instance", "Error in handleConnectionUpdate:", error);
            }
        }
    }

    /**
     * Satu nomor WhatsApp hanya boleh memakai satu trial. Nomornya baru pasti
     * setelah socket terbuka, jadi pemeriksaannya ada di sini, bukan di
     * formulir pendaftaran yang nomornya belum tentu nomor device.
     */
    private async enforceTrialNumber(): Promise<boolean> {
        const jid = this.socket?.user?.id ?? this.socket?.authState?.creds?.me?.id ?? null;
        const phoneNumber = normalizeTrialNumber(jid);
        if (!phoneNumber) return true;

        const outcome = await claimTrialNumber({ userId: this.userId, phoneNumber });
        if (isTrialClaimAllowed(outcome)) return true;

        await denyTrialForReusedNumber({ userId: this.userId });
        this.isLoggingOut = true;
        this.isStopped = true;
        try {
            await this.socket?.logout();
        } catch {
            this.socket?.end(undefined);
        }
        // Penangan close di atas sudah membersihkan kredensial saat logout. Ini
        // jaring pengaman kalau socket mati sebelum sempat melapor.
        await prisma.$transaction([
            prisma.session.update({ where: { sessionId: this.sessionId }, data: { status: "LOGGED_OUT", qr: null } }),
            prisma.authState.deleteMany({ where: { sessionId: this.sessionId } }),
        ]).catch(() => undefined);
        this.status = "LOGGED_OUT";
        this.emitConnectionUpdate("LOGGED_OUT");
        logger.warn("Instance", `Trial ditolak untuk session ${this.sessionId}: nomor sudah pernah dipakai`);
        return false;
    }

    private startHealthMonitor() {
        this.stopHealthMonitor();
        this.healthProbeFailures = 0;
        const timer = setInterval(() => {
            void this.checkHealth();
        }, HEALTH_CHECK_INTERVAL_MS);
        timer.unref?.();
        this.healthTimer = timer;
    }

    private stopHealthMonitor() {
        if (this.healthTimer) clearInterval(this.healthTimer);
        this.healthTimer = null;
    }

    /**
     * Verify that the WhatsApp socket is still usable, not just that the DB row
     * says CONNECTED. A closed transport is restarted immediately; a socket that
     * stops answering protocol pings is restarted after two consecutive misses.
     */
    async checkHealth(): Promise<HealthCheckResult> {
        if (this.isStopped || this.isRestarting || this.status !== "CONNECTED") return "skipped";

        const socket = this.socket;
        if (!socket || !socket.ws?.isOpen) {
            await this.recoverSilentConnection("socket is not open");
            return "restarted";
        }

        try {
            await socket.query({
                tag: "iq",
                attrs: {
                    id: `health-${randomUUID()}`,
                    to: "@s.whatsapp.net",
                    type: "get",
                    xmlns: "w:p",
                },
                content: [{ tag: "ping", attrs: {} }],
            }, HEALTH_PROBE_TIMEOUT_MS);
            this.healthProbeFailures = 0;
            return "ok";
        } catch (error) {
            this.healthProbeFailures += 1;
            logger.warn("Instance",
                `Session ${this.sessionId} health probe failed (${this.healthProbeFailures}/${MAX_HEALTH_PROBE_FAILURES})`,
                error
            );
            if (this.healthProbeFailures >= MAX_HEALTH_PROBE_FAILURES) {
                await this.recoverSilentConnection("health probe did not answer");
                return "restarted";
            }
            return "degraded";
        }
    }

    private async recoverSilentConnection(reason: string) {
        if (this.isRestarting) return;
        this.isRestarting = true;
        this.stopHealthMonitor();

        const idleMinutes = this.lastInboundAt === null
            ? null
            : Math.round((Date.now() - this.lastInboundAt) / 60_000);
        logger.error("Instance",
            `Session ${this.sessionId} connection unhealthy (${reason}${idleMinutes === null ? "" : `, last inbound ${idleMinutes} min ago`}). Reconnecting.`
        );

        const staleSocket = this.socket;
        this.socket = null;
        this.healthProbeFailures = 0;
        this.status = "RECONNECTING";
        this.emitConnectionUpdate("RECONNECTING");
        await prisma.session.update({
            where: { sessionId: this.sessionId },
            data: { status: "RECONNECTING", qr: null },
        }).catch(() => {});

        try {
            staleSocket?.end(undefined);
        } catch {
            // The transport may already be closed; reconnecting is still correct.
        }

        try {
            await this.init();
        } catch (error) {
            logger.error("Instance", `Session ${this.sessionId} reconnect after health check failed`, error);
            this.status = "FAILED";
            await prisma.session.update({
                where: { sessionId: this.sessionId },
                data: { status: "FAILED", qr: null },
            }).catch(() => {});
            await notifySessionOwner({
                userId: this.userId,
                sessionId: this.sessionId,
                kind: "RECONNECT_FAILED",
            });
        } finally {
            this.isRestarting = false;
        }
    }

    async requestPairingCode(phoneNumber: string) {
        if (!this.socket) {
            throw new Error("Socket not initialized");
        }

        try {
            // Pairing expects the international form without a plus sign.
            // Normalising here also covers numbers typed as 08… in the UI.
            const cleanNumber = normalizePhoneNumber(phoneNumber);

            const code = await this.socket.requestPairingCode(cleanNumber);
            this.pairingCode = code;
            this.status = "PAIRING_REQUIRED";

            await prisma.session.update({
                where: { sessionId: this.sessionId },
                data: { status: "PAIRING_REQUIRED", qr: null },
            });

            this.emitConnectionUpdate(this.status, this.qr, code);

            return code;
        } catch (error) {
            logger.error("Instance", "Pairing code error:", error);
            throw error;
        }
    }

    /** Clean shutdown without triggering reconnect */
    async shutdown() {
        this.isStopped = true;
        this.stopHealthMonitor();
        this.socket?.end(undefined);
        this.socket = null;
        this.reconnectCount = 0;
    }
}
