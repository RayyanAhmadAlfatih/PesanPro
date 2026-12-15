import { Prisma, type AiConfig, type AiKnowledge, type Role } from "@prisma/client";
import moment from "moment-timezone";
import { z } from "zod";
import { canAccessSession } from "./api-auth";
import { getEffectiveEntitlement, requireEntitlement, resolveTenantId } from "./billing";
import { encrypt } from "./crypto";
import { MessageJobError } from "./message-job-errors";
import { prisma } from "./prisma";

export type AiActor = { id: string; role: Role; ownerId?: string | null };

// Batas unggah CSV per permintaan pemilik Des 2026: 2.000 baris per file.
export const AI_CSV_IMPORT_MAX_ROWS = 2_000;

const id = z.string().trim().min(1).max(191);

export const aiConfigWriteSchema = z.object({
  enabled: z.boolean().default(false),
  provider: z.enum(["openai", "anthropic"]).default("openai"),
  baseUrl: z.string().trim().url().max(500).nullable().optional(),
  model: z.string().trim().min(1).max(120).default("gpt-4o-mini"),
  // undefined = kunci lama dipertahankan; "" = kunci dihapus.
  apiKey: z.string().trim().min(8).max(1000).optional(),
  systemPrompt: z.string().trim().max(4000).nullable().optional(),
  workingHours: z.record(z.string(), z.unknown()).nullable().optional(),
  fallbackText: z.string().trim().max(1000).nullable().optional(),
  maxTokens: z.number().int().min(1).max(4096).default(300),
}).strict().superRefine((input, context) => {
  const hours = input.workingHours;
  if (!hours) return;
  const timezone = hours.timezone;
  if (timezone !== undefined && (typeof timezone !== "string" || !moment.tz.zone(timezone))) {
    context.addIssue({ code: "custom", path: ["workingHours", "timezone"], message: "Timezone must be a valid IANA timezone" });
  }
  const start = hours.activeStartTime;
  const end = hours.activeEndTime;
  const clock = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  if (start !== undefined && (typeof start !== "string" || !clock.test(start))) {
    context.addIssue({ code: "custom", path: ["workingHours", "activeStartTime"], message: "Start time must use HH:mm format" });
  }
  if (end !== undefined && (typeof end !== "string" || !clock.test(end))) {
    context.addIssue({ code: "custom", path: ["workingHours", "activeEndTime"], message: "End time must use HH:mm format" });
  }
  if (Boolean(start) !== Boolean(end)) {
    context.addIssue({ code: "custom", path: ["workingHours"], message: "Both schedule times are required" });
  }
  const days = hours.activeDays;
  if (days !== undefined) {
    if (!Array.isArray(days) || days.some((day) => !Number.isInteger(day) || day < 1 || day > 7) || new Set(days).size !== days.length) {
      context.addIssue({ code: "custom", path: ["workingHours", "activeDays"], message: "Active days must be unique numbers from 1 to 7" });
    }
  }
});

export const aiKnowledgeWriteSchema = z.object({
  category: z.string().trim().max(80).nullable().optional(),
  question: z.string().trim().min(1).max(1000),
  aliases: z.array(z.string().trim().min(1).max(200)).max(50).nullable().optional(),
  answer: z.string().trim().min(1).max(4000),
  sourceUrl: z.string().trim().url().max(500).nullable().optional(),
  priority: z.number().int().min(0).max(10_000).default(100),
  isEnabled: z.boolean().default(true),
}).strict();

export const aiKnowledgeUpdateSchema = aiKnowledgeWriteSchema.partial();

export type AiConfigWriteInput = z.infer<typeof aiConfigWriteSchema>;
export type AiKnowledgeWriteInput = z.infer<typeof aiKnowledgeWriteSchema>;
export type AiKnowledgeUpdateInput = z.infer<typeof aiKnowledgeUpdateSchema>;

export function parseAiConfigBody(value: unknown) {
  const body = typeof value === "object" && value !== null ? value as Record<string, unknown> : {};
  return aiConfigWriteSchema.parse(body);
}

export function parseAiKnowledgeBody(value: unknown) {
  const body = typeof value === "object" && value !== null ? value as Record<string, unknown> : {};
  return aiKnowledgeWriteSchema.parse(body);
}

// Preview hanya memotong ujung key ("sk-...abc9"); nilai asli tidak pernah
// keluar dari server setelah disimpan.
function keyPreview(apiKey: string): string {
  if (apiKey.length <= 8) return `${apiKey.slice(0, 2)}...`;
  return `${apiKey.slice(0, 3)}...${apiKey.slice(-4)}`;
}

function serializeConfig(config: AiConfig) {
  return {
    id: config.id,
    sessionId: config.sessionId,
    enabled: config.enabled,
    provider: config.provider,
    baseUrl: config.baseUrl,
    model: config.model,
    apiKeyPreview: config.apiKeyPreview,
    systemPrompt: config.systemPrompt,
    workingHours: config.workingHours,
    fallbackText: config.fallbackText,
    maxTokens: config.maxTokens,
    createdAt: config.createdAt,
    updatedAt: config.updatedAt,
    hasApiKey: Boolean(config.apiKeyEnc),
  };
}

async function getAccessibleSession(actor: AiActor, publicId: string) {
  const [allowed, actorTenantId, session] = await Promise.all([
    canAccessSession(actor.id, actor.role, publicId),
    resolveTenantId(actor.id),
    prisma.session.findUnique({ where: { sessionId: publicId }, select: { id: true, userId: true, sessionId: true } }),
  ]);
  if (!allowed || !session || actorTenantId !== session.userId) {
    throw new MessageJobError("AI_SESSION_NOT_FOUND", "Device was not found or is not accessible", 404, false);
  }
  return session;
}

async function getKnowledgeUsage(tenantId: string) {
  const [entitlement, count] = await Promise.all([
    getEffectiveEntitlement(tenantId, "AI_KNOWLEDGE"),
    prisma.aiKnowledge.count({ where: { session: { userId: tenantId } } }),
  ]);
  return { enabled: entitlement.enabled, limit: entitlement.limit, count };
}

export async function getAiConfig(actor: AiActor, publicSessionId: string) {
  const session = await getAccessibleSession(actor, publicSessionId);
  const [config, usage] = await Promise.all([
    prisma.aiConfig.findUnique({ where: { sessionId: session.id } }),
    getKnowledgeUsage(session.userId),
  ]);
  return { config: config ? serializeConfig(config) : null, knowledge: usage };
}

export async function upsertAiConfig(actor: AiActor, publicSessionId: string, rawInput: unknown) {
  const input = aiConfigWriteSchema.parse(rawInput);
  const session = await getAccessibleSession(actor, publicSessionId);

  const existing = await prisma.aiConfig.findUnique({
    where: { sessionId: session.id },
    select: { apiKeyEnc: true },
  });
  const willHaveKey = input.apiKey ? true : input.apiKey === "" ? false : Boolean(existing?.apiKeyEnc);
  if (input.enabled && !willHaveKey) {
    throw new MessageJobError("AI_API_KEY_REQUIRED", "An API key is required before AI replies can be enabled", 422, false);
  }

  const encrypted = input.apiKey && input.apiKey.length > 0
    ? { ...encrypt(input.apiKey), preview: keyPreview(input.apiKey) }
    : null;
  const clearKey = input.apiKey === "";

  const updated = await prisma.$transaction(async (tx) => {
    await requireEntitlement(actor.id, "AI_KNOWLEDGE", tx);
    const data: Prisma.AiConfigUncheckedUpdateInput = {
      enabled: input.enabled,
      provider: input.provider,
      baseUrl: input.baseUrl ?? null,
      model: input.model,
      systemPrompt: input.systemPrompt ?? null,
      workingHours: input.workingHours === undefined ? undefined : input.workingHours === null ? Prisma.JsonNull : input.workingHours,
      fallbackText: input.fallbackText ?? null,
      maxTokens: input.maxTokens,
    };
    if (encrypted) {
      data.apiKeyEnc = encrypted.encValue;
      data.apiKeyIv = encrypted.iv;
      data.apiKeyTag = encrypted.authTag;
      data.apiKeyPreview = encrypted.preview;
    } else if (clearKey) {
      data.apiKeyEnc = null;
      data.apiKeyIv = null;
      data.apiKeyTag = null;
      data.apiKeyPreview = null;
    }
    return tx.aiConfig.upsert({
      where: { sessionId: session.id },
      create: { sessionId: session.id, ...data } as Prisma.AiConfigUncheckedCreateInput,
      update: data,
    });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  return serializeConfig(updated);
}

export async function listAiKnowledge(
  actor: AiActor,
  publicSessionId: string,
  options: { search?: string; category?: string; enabledOnly?: boolean; limit?: number } = {},
) {
  const session = await getAccessibleSession(actor, publicSessionId);
  const search = options.search?.trim();
  const entries = await prisma.aiKnowledge.findMany({
    where: {
      sessionId: session.id,
      ...(options.enabledOnly ? { isEnabled: true } : {}),
      ...(options.category ? { category: options.category } : {}),
      ...(search ? {
        OR: [
          { question: { contains: search } },
          { answer: { contains: search } },
          { category: { contains: search } },
        ],
      } : {}),
    },
    orderBy: [{ priority: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    take: Math.min(2000, Math.max(1, Number.isInteger(options.limit) ? options.limit! : 200)),
  });
  return entries;
}

export async function createAiKnowledge(actor: AiActor, publicSessionId: string, rawInput: unknown) {
  const input = aiKnowledgeWriteSchema.parse(rawInput);
  const session = await getAccessibleSession(actor, publicSessionId);
  return prisma.$transaction(async (tx) => {
    const entitlement = await requireEntitlement(actor.id, "AI_KNOWLEDGE", tx);
    const count = await tx.aiKnowledge.count({ where: { session: { userId: session.userId } } });
    if (entitlement.limit !== null && BigInt(count) >= entitlement.limit) {
      throw new MessageJobError("AI_KNOWLEDGE_LIMIT_REACHED", "Knowledge base entry limit has been reached", 409, false);
    }
    return tx.aiKnowledge.create({
      data: {
        sessionId: session.id,
        category: input.category ?? null,
        question: input.question,
        aliases: input.aliases === undefined ? undefined : input.aliases === null ? Prisma.JsonNull : input.aliases,
        answer: input.answer,
        sourceUrl: input.sourceUrl ?? null,
        priority: input.priority,
        isEnabled: input.isEnabled,
      },
    });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

export async function updateAiKnowledge(actor: AiActor, publicSessionId: string, entryId: string, rawInput: unknown) {
  const input = aiKnowledgeUpdateSchema.parse(rawInput);
  const session = await getAccessibleSession(actor, publicSessionId);
  return prisma.$transaction(async (tx) => {
    await requireEntitlement(actor.id, "AI_KNOWLEDGE", tx);
    const existing = await tx.aiKnowledge.findFirst({ where: { id: entryId, sessionId: session.id }, select: { id: true } });
    if (!existing) throw new MessageJobError("AI_KNOWLEDGE_NOT_FOUND", "Knowledge entry was not found", 404, false);
    return tx.aiKnowledge.update({
      where: { id: existing.id },
      data: {
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.question !== undefined ? { question: input.question } : {}),
        ...(input.aliases !== undefined ? { aliases: input.aliases === null ? Prisma.JsonNull : input.aliases } : {}),
        ...(input.answer !== undefined ? { answer: input.answer } : {}),
        ...(input.sourceUrl !== undefined ? { sourceUrl: input.sourceUrl } : {}),
        ...(input.priority !== undefined ? { priority: input.priority } : {}),
        ...(input.isEnabled !== undefined ? { isEnabled: input.isEnabled } : {}),
      },
    });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

export async function deleteAiKnowledge(actor: AiActor, publicSessionId: string, entryId: string) {
  const session = await getAccessibleSession(actor, publicSessionId);
  const existing = await prisma.aiKnowledge.findFirst({ where: { id: entryId, sessionId: session.id }, select: { id: true } });
  if (!existing) throw new MessageJobError("AI_KNOWLEDGE_NOT_FOUND", "Knowledge entry was not found", 404, false);
  await prisma.aiKnowledge.delete({ where: { id: existing.id } });
  return { id: entryId, deleted: true };
}

// --- CSV ---------------------------------------------------------------------
// Format seragam dua arah: category,question,aliases,answer. Field diapit
// kutip bila mengandung koma/baris baru; alias dipisah titik koma.

function escapeCsvCell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') { cell += '"'; i += 1; } else inQuotes = false;
      } else cell += char;
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      row.push(cell); cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i += 1;
      row.push(cell); cell = "";
      rows.push(row); row = [];
    } else cell += char;
  }
  if (cell.length > 0 || row.length > 0) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim().length > 0));
}

export function knowledgeToCsv(entries: Array<Pick<AiKnowledge, "category" | "question" | "aliases" | "answer">>): string {
  const lines = ["category,question,aliases,answer"];
  for (const entry of entries) {
    const aliases = Array.isArray(entry.aliases) ? entry.aliases.filter((a): a is string => typeof a === "string").join(";") : "";
    lines.push([
      escapeCsvCell(entry.category ?? ""),
      escapeCsvCell(entry.question),
      escapeCsvCell(aliases),
      escapeCsvCell(entry.answer),
    ].join(","));
  }
  return `${lines.join("\n")}\n`;
}

export async function exportAiKnowledgeCsv(actor: AiActor, publicSessionId: string) {
  const session = await getAccessibleSession(actor, publicSessionId);
  const entries = await prisma.aiKnowledge.findMany({
    where: { sessionId: session.id },
    orderBy: [{ priority: "asc" }, { createdAt: "asc" }],
    select: { category: true, question: true, aliases: true, answer: true },
  });
  return knowledgeToCsv(entries);
}

export async function importAiKnowledgeCsv(actor: AiActor, publicSessionId: string, csvText: string) {
  const session = await getAccessibleSession(actor, publicSessionId);
  const rows = parseCsvRows(csvText);
  if (rows.length === 0) {
    throw new MessageJobError("AI_IMPORT_EMPTY", "CSV file is empty", 422, false);
  }
  const header = rows[0].map((cell) => cell.trim().toLowerCase());
  const questionIdx = header.indexOf("question");
  const answerIdx = header.indexOf("answer");
  if (questionIdx < 0 || answerIdx < 0) {
    throw new MessageJobError("AI_IMPORT_HEADER_INVALID", 'CSV header must contain "question" and "answer" columns', 422, false);
  }
  const categoryIdx = header.indexOf("category");
  const aliasesIdx = header.indexOf("aliases");
  const dataRows = rows.slice(1);
  if (dataRows.length > AI_CSV_IMPORT_MAX_ROWS) {
    throw new MessageJobError("AI_IMPORT_TOO_LARGE", `CSV import is limited to ${AI_CSV_IMPORT_MAX_ROWS} rows per upload`, 422, false);
  }

  const valid: AiKnowledgeWriteInput[] = [];
  const errors: Array<{ line: number; message: string }> = [];
  dataRows.forEach((row, index) => {
    const raw = {
      category: categoryIdx >= 0 ? row[categoryIdx]?.trim() || null : null,
      question: row[questionIdx]?.trim(),
      aliases: aliasesIdx >= 0 && row[aliasesIdx]?.trim()
        ? row[aliasesIdx].split(";").map((alias) => alias.trim()).filter(Boolean)
        : null,
      answer: row[answerIdx]?.trim(),
    };
    const parsed = aiKnowledgeWriteSchema.safeParse(raw);
    if (parsed.success) valid.push(parsed.data);
    else errors.push({ line: index + 2, message: parsed.error.issues[0]?.message ?? "Invalid row" });
  });
  if (valid.length === 0) {
    throw new MessageJobError("AI_IMPORT_NO_VALID_ROWS", "CSV file contains no valid rows", 422, false);
  }

  return prisma.$transaction(async (tx) => {
    const entitlement = await requireEntitlement(actor.id, "AI_KNOWLEDGE", tx);
    const count = await tx.aiKnowledge.count({ where: { session: { userId: session.userId } } });
    if (entitlement.limit !== null && BigInt(count + valid.length) > entitlement.limit) {
      throw new MessageJobError("AI_KNOWLEDGE_LIMIT_REACHED", "Knowledge base entry limit has been reached", 409, false);
    }
    await tx.aiKnowledge.createMany({
      data: valid.map((entry) => ({
        sessionId: session.id,
        category: entry.category ?? null,
        question: entry.question,
        aliases: entry.aliases === undefined || entry.aliases === null ? Prisma.JsonNull : entry.aliases,
        answer: entry.answer,
        sourceUrl: entry.sourceUrl ?? null,
        priority: entry.priority,
        isEnabled: entry.isEnabled,
      })),
    });
    return { imported: valid.length, skipped: errors.length, errors };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}
