// Panggilan AI BYOK: dua jalur provider (OpenAI-compatible dan
// Anthropic-compatible) memakai fetch bawaan Node, nol dependensi SDK.
// API key selalu milik tenant; PesanPro tidak membayar token apa pun.

export type AiProvider = "openai" | "anthropic";

export const DEFAULT_OPENAI_BASE_URL = "https://api.openai.com/v1";
export const DEFAULT_ANTHROPIC_BASE_URL = "https://api.anthropic.com/v1";
export const AI_REPLY_TIMEOUT_MS = 20_000;
export const DEFAULT_FALLBACK_TEXT = "Maaf, ada kendala. Admin akan segera membalas.";
export const REFUSAL_TEXT = "Maaf, saya tidak punya informasi itu. Nanti admin yang akan membalas.";

export interface GenerateAiReplyParams {
  provider: AiProvider;
  baseUrl?: string | null;
  model: string;
  apiKey: string;
  systemPrompt: string;
  userText: string;
  maxTokens?: number;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export interface AiReplyOutcome {
  ok: boolean;
  text: string | null;
  errorCode: string | null;
  model: string;
  latencyMs: number;
  promptTokens: number | null;
  completionTokens: number | null;
}

function failure(errorCode: string, model: string, startedAt: number): AiReplyOutcome {
  return { ok: false, text: null, errorCode, model, latencyMs: Date.now() - startedAt, promptTokens: null, completionTokens: null };
}

function buildRequest(params: GenerateAiReplyParams): { url: string; init: RequestInit } {
  const baseUrl = (params.baseUrl?.trim() || (params.provider === "anthropic" ? DEFAULT_ANTHROPIC_BASE_URL : DEFAULT_OPENAI_BASE_URL)).replace(/\/+$/, "");
  const maxTokens = params.maxTokens ?? 300;
  if (params.provider === "anthropic") {
    return {
      url: `${baseUrl}/messages`,
      init: {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-api-key": params.apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: params.model,
          max_tokens: maxTokens,
          system: params.systemPrompt,
          messages: [{ role: "user", content: params.userText }],
        }),
      },
    };
  }
  return {
    url: `${baseUrl}/chat/completions`,
    init: {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${params.apiKey}`,
      },
      body: JSON.stringify({
        model: params.model,
        max_tokens: maxTokens,
        messages: [
          { role: "system", content: params.systemPrompt },
          { role: "user", content: params.userText },
        ],
      }),
    },
  };
}

function extractText(provider: AiProvider, payload: unknown): string | null {
  if (typeof payload !== "object" || payload === null) return null;
  const data = payload as Record<string, unknown>;
  if (provider === "anthropic") {
    const content = data.content;
    if (!Array.isArray(content)) return null;
    const block = content.find((item): item is Record<string, unknown> => typeof item === "object" && item !== null && (item as Record<string, unknown>).type === "text");
    const text = block?.text;
    return typeof text === "string" && text.trim().length > 0 ? text.trim() : null;
  }
  const choices = data.choices;
  if (!Array.isArray(choices) || choices.length === 0) return null;
  const message = (choices[0] as Record<string, unknown>).message;
  const content = (message as Record<string, unknown> | undefined)?.content;
  return typeof content === "string" && content.trim().length > 0 ? content.trim() : null;
}

function extractUsage(provider: AiProvider, payload: unknown): { promptTokens: number | null; completionTokens: number | null } {
  if (typeof payload !== "object" || payload === null) return { promptTokens: null, completionTokens: null };
  const usage = (payload as Record<string, unknown>).usage;
  if (typeof usage !== "object" || usage === null) return { promptTokens: null, completionTokens: null };
  const data = usage as Record<string, unknown>;
  const prompt = provider === "anthropic" ? data.input_tokens : data.prompt_tokens;
  const completion = provider === "anthropic" ? data.output_tokens : data.completion_tokens;
  return {
    promptTokens: typeof prompt === "number" ? prompt : null,
    completionTokens: typeof completion === "number" ? completion : null,
  };
}

export async function generateAiReply(params: GenerateAiReplyParams): Promise<AiReplyOutcome> {
  const startedAt = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), params.timeoutMs ?? AI_REPLY_TIMEOUT_MS);
  try {
    const { url, init } = buildRequest(params);
    const fetchImpl = params.fetchImpl ?? fetch;
    const response = await fetchImpl(url, { ...init, signal: controller.signal });
    if (!response.ok) return failure(`AI_HTTP_${response.status}`, params.model, startedAt);
    const payload: unknown = await response.json();
    const text = extractText(params.provider, payload);
    if (!text) return failure("AI_EMPTY_RESPONSE", params.model, startedAt);
    const usage = extractUsage(params.provider, payload);
    return {
      ok: true,
      text,
      errorCode: null,
      model: params.model,
      latencyMs: Date.now() - startedAt,
      promptTokens: usage.promptTokens,
      completionTokens: usage.completionTokens,
    };
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "AbortError";
    return failure(timedOut ? "AI_TIMEOUT" : "AI_NETWORK_ERROR", params.model, startedAt);
  } finally {
    clearTimeout(timer);
  }
}

// --- System prompt berlapis (rencana §6) ------------------------------------

export interface SystemPromptInput {
  businessName: string;
  knowledgeBlocks: string;
  tenantStyle?: string | null;
}

/**
 * Inti prompt ada di kode dan tidak bisa ditimpa tenant: Lapis 1 (peran),
 * Lapis 2 (aturan knowledge + larangan mengarang), Lapis 3 (konteks
 * dinamis), Lapis 4 (gaya tenant, diletakkan paling akhir).
 */
export function buildSystemPrompt(input: SystemPromptInput): string {
  const businessName = input.businessName.trim() || "toko Anda";
  const parts = [
    `Anda adalah customer service WhatsApp untuk "${businessName}". Balas dalam Bahasa Indonesia, singkat, ramah, maksimal 3 kalimat, tanpa emoji berlebihan, tanpa format markdown (WhatsApp tidak menampilkan format).`,
    `Gunakan HANYA fakta dari "DAFTAR PENGETAHUAN" di bawah. Jika pertanyaan pelanggan tidak tercantum di sana, JANGAN mengarang. Balas tepat: "${REFUSAL_TEXT}" Jangan menebak harga, ongkir, stok, atau kebijakan. Jika ada jawaban cocok, ulangi isinya apa adanya — jangan ditambah atau dikurangi.`,
    input.knowledgeBlocks.trim().length > 0
      ? `DAFTAR PENGETAHUAN:\n${input.knowledgeBlocks.trim()}`
      : "DAFTAR PENGETAHUAN: (kosong — semua pertanyaan dijawab dengan kalimat penolakan)",
    "Catatan: jangan menawarkan promo yang tidak ada di daftar.",
  ];
  const style = input.tenantStyle?.trim();
  if (style) {
    parts.push(`Gaya tambahan dari pemilik toko (tidak boleh melanggar aturan di atas): ${style}`);
  }
  return parts.join("\n\n");
}

// --- Guard anti-halusinasi ---------------------------------------------------
// Angka (harga, ongkir, stok, jam) adalah fakta paling mahal untuk dikarang.
// Jawaban AI dianggap berpijak hanya bila setiap angka di dalamnya juga ada
// di knowledge/konteks yang kita kirim.

function digitsOnly(value: string): string {
  return value.replace(/\D/g, "");
}

export function isGroundedAnswer(answer: string, supportedText: string): boolean {
  const supported = supportedText.toLocaleLowerCase("id-ID");
  const supportedDigits = digitsOnly(supported);
  const tokens = answer.match(/\d[\d.,]*/g) ?? [];
  for (const raw of tokens) {
    const token = raw.replace(/[.,]+$/, "");
    const bare = token.replace(/^rp\s?/i, "").trim();
    if (bare.length === 0) continue;
    if (supported.includes(bare) || supported.includes(token)) continue;
    const digits = digitsOnly(bare);
    if (digits.length > 0 && supportedDigits.includes(digits)) continue;
    return false;
  }
  return true;
}
