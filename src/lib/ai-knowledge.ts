import { normalizeAutoReplyText } from "./autoreply-policy";

// Knowledge base dicocokkan SEBELUM AI dipanggil: pertanyaan yang sudah ada
// jawabannya di daftar memakai jawaban tetap, tanpa memanggil API tenant.

export type KnowledgeEntryLike = {
  id: string;
  category: string | null;
  question: string;
  aliases: unknown;
  answer: string;
  priority: number;
  isEnabled: boolean;
};

export const KNOWLEDGE_PROMPT_TOP_N = 20;

function aliasList(aliases: unknown): string[] {
  if (!Array.isArray(aliases)) return [];
  return aliases.filter((alias): alias is string => typeof alias === "string" && alias.trim().length > 0);
}

function tokenize(value: string): string[] {
  return normalizeAutoReplyText(value)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((token) => token.length >= 3);
}

function scoreEntry(entry: KnowledgeEntryLike, incoming: string, incomingTokens: Set<string>): number {
  const question = normalizeAutoReplyText(entry.question);
  if (question.length > 0 && incoming === question) return 100;
  for (const alias of aliasList(entry.aliases)) {
    if (normalizeAutoReplyText(alias) === incoming) return 95;
  }
  if (question.length >= 8 && incoming.includes(question)) return 80;

  let overlap = 0;
  const candidates = [entry.question, ...aliasList(entry.aliases)];
  for (const candidate of candidates) {
    for (const token of tokenize(candidate)) {
      if (incomingTokens.has(token)) overlap += 1;
    }
  }
  return overlap;
}

/** Cocokkan satu entri knowledge dengan pesan masuk. Tidak ada → null. */
export function matchKnowledge(entries: KnowledgeEntryLike[], text: string) {
  const incoming = normalizeAutoReplyText(text);
  const incomingTokens = new Set(tokenize(text));
  let best: { entry: KnowledgeEntryLike; score: number } | null = null;
  for (const entry of entries) {
    if (!entry.isEnabled) continue;
    const score = scoreEntry(entry, incoming, incomingTokens);
    if (score <= 0) continue;
    if (!best || score > best.score || (score === best.score && entry.priority < best.entry.priority)) {
      best = { entry, score };
    }
  }
  return best;
}

/**
 * Top-N entri paling relevan untuk disertakan di prompt (Lapis 3).
 * Dipilih lokal supaya hanya 20 entri yang dikirim ke API tenant, bukan
 * seluruh knowledge base.
 */
export function selectRelevantKnowledge(entries: KnowledgeEntryLike[], text: string, limit = KNOWLEDGE_PROMPT_TOP_N): KnowledgeEntryLike[] {
  const incoming = normalizeAutoReplyText(text);
  const incomingTokens = new Set(tokenize(text));
  return entries
    .filter((entry) => entry.isEnabled)
    .map((entry) => ({ entry, score: scoreEntry(entry, incoming, incomingTokens) }))
    .sort((a, b) => b.score - a.score || a.entry.priority - b.entry.priority || a.entry.id.localeCompare(b.entry.id))
    .slice(0, limit)
    .map(({ entry }) => entry);
}

/** Blok prompt per entri: "### [kategori] pertanyaan" diikuti jawaban. */
export function buildKnowledgeBlocks(entries: KnowledgeEntryLike[]): string {
  return entries
    .map((entry) => {
      const header = entry.category ? `[${entry.category}] ${entry.question}` : entry.question;
      return `### ${header}\n${entry.answer}`;
    })
    .join("\n\n");
}
