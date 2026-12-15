import { describe, expect, it, vi } from "vitest";
import {
  buildSystemPrompt,
  generateAiReply,
  isGroundedAnswer,
  REFUSAL_TEXT,
} from "./ai-reply";

function jsonResponse(payload: unknown, ok = true, status = 200) {
  return {
    ok,
    status,
    json: async () => payload,
  } as Response;
}

describe("OpenAI-compatible path", () => {
  it("sends a Bearer chat/completions request and reads choices[0].message.content", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({
      choices: [{ message: { content: "Halo! Ada yang bisa dibantu?" } }],
      usage: { prompt_tokens: 120, completion_tokens: 18 },
    }));

    const result = await generateAiReply({
      provider: "openai",
      model: "gpt-4o-mini",
      apiKey: "sk-test-key",
      systemPrompt: "SYSTEM",
      userText: "Halo",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    expect(result.ok).toBe(true);
    expect(result.text).toBe("Halo! Ada yang bisa dibantu?");
    expect(result.promptTokens).toBe(120);
    expect(result.completionTokens).toBe(18);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("https://api.openai.com/v1/chat/completions");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer sk-test-key");
    const body = JSON.parse(init.body as string);
    expect(body.messages).toEqual([
      { role: "system", content: "SYSTEM" },
      { role: "user", content: "Halo" },
    ]);
  });

  it("honours a tenant baseUrl override", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ choices: [{ message: { content: "ok" } }] }));

    await generateAiReply({
      provider: "openai",
      baseUrl: "https://openrouter.ai/api/v1/",
      model: "meta/llama-3-70b",
      apiKey: "sk-or-key",
      systemPrompt: "SYSTEM",
      userText: "Halo",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    expect(fetchImpl.mock.calls[0][0]).toBe("https://openrouter.ai/api/v1/chat/completions");
  });
});

describe("Anthropic-compatible path", () => {
  it("sends x-api-key messages request with system separated", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({
      content: [{ type: "text", text: "Siap, Kak!" }],
      usage: { input_tokens: 90, output_tokens: 12 },
    }));

    const result = await generateAiReply({
      provider: "anthropic",
      model: "claude-haiku-4-5",
      apiKey: "sk-ant-key",
      systemPrompt: "SYSTEM",
      userText: "Halo",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    expect(result.ok).toBe(true);
    expect(result.text).toBe("Siap, Kak!");
    expect(result.promptTokens).toBe(90);
    expect(result.completionTokens).toBe(12);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("https://api.anthropic.com/v1/messages");
    const headers = init.headers as Record<string, string>;
    expect(headers["x-api-key"]).toBe("sk-ant-key");
    expect(headers["anthropic-version"]).toBe("2023-06-01");
    const body = JSON.parse(init.body as string);
    expect(body.system).toBe("SYSTEM");
    expect(body.messages).toEqual([{ role: "user", content: "Halo" }]);
  });
});

describe("failure paths", () => {
  it("maps a non-2xx response to a coded failure", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ error: "invalid key" }, false, 401));

    const result = await generateAiReply({
      provider: "openai", model: "gpt-4o-mini", apiKey: "bad", systemPrompt: "S", userText: "hi",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    expect(result).toMatchObject({ ok: false, text: null, errorCode: "AI_HTTP_401" });
  });

  it("maps an empty completion to AI_EMPTY_RESPONSE", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ choices: [{ message: { content: "" } }] }));

    const result = await generateAiReply({
      provider: "openai", model: "gpt-4o-mini", apiKey: "sk", systemPrompt: "S", userText: "hi",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    expect(result).toMatchObject({ ok: false, errorCode: "AI_EMPTY_RESPONSE" });
  });

  it("aborts a hanging request after the timeout", async () => {
    const fetchImpl = vi.fn().mockImplementation((_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
      init.signal?.addEventListener("abort", () => {
        const error = new Error("aborted");
        error.name = "AbortError";
        reject(error);
      });
    }));

    const result = await generateAiReply({
      provider: "openai", model: "gpt-4o-mini", apiKey: "sk", systemPrompt: "S", userText: "hi",
      timeoutMs: 20, fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    expect(result).toMatchObject({ ok: false, errorCode: "AI_TIMEOUT" });
  });

  it("maps a network error to AI_NETWORK_ERROR", async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new TypeError("fetch failed"));

    const result = await generateAiReply({
      provider: "anthropic", model: "claude", apiKey: "sk", systemPrompt: "S", userText: "hi",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    expect(result).toMatchObject({ ok: false, errorCode: "AI_NETWORK_ERROR" });
  });
});

describe("layered system prompt", () => {
  const prompt = buildSystemPrompt({
    businessName: "Toko Roti Sejahtera",
    knowledgeBlocks: "### [Harga] Berapa harganya?\nRp10.000",
    tenantStyle: "Sapa pelanggan dengan Kak",
  });

  it("states the role and the business name", () => {
    expect(prompt).toContain('customer service WhatsApp untuk "Toko Roti Sejahtera"');
  });

  it("locks the knowledge rule and the refusal sentence", () => {
    expect(prompt).toContain("Gunakan HANYA fakta dari");
    expect(prompt).toContain(REFUSAL_TEXT);
    expect(prompt).toContain("Jangan menebak harga, ongkir, stok, atau kebijakan.");
  });

  it("embeds the knowledge blocks", () => {
    expect(prompt).toContain("### [Harga] Berapa harganya?\nRp10.000");
  });

  it("places the tenant style after the knowledge rules with a guard", () => {
    const styleIndex = prompt.indexOf("Sapa pelanggan dengan Kak");
    const knowledgeRuleIndex = prompt.indexOf("Gunakan HANYA fakta");
    expect(styleIndex).toBeGreaterThan(knowledgeRuleIndex);
    expect(prompt).toContain("tidak boleh melanggar aturan di atas");
  });

  it("falls back to a safe name when none is given", () => {
    expect(buildSystemPrompt({ businessName: "  ", knowledgeBlocks: "" })).toContain('"toko Anda"');
  });
});

describe("anti-hallucination guard", () => {
  const supported = buildSystemPrompt({
    businessName: "Toko Roti",
    knowledgeBlocks: "### [Harga] Berapa harganya?\nRp10.000",
    tenantStyle: null,
  });

  it("rejects an invented price", () => {
    expect(isGroundedAnswer("Harganya Rp5.000 saja, Kak.", supported)).toBe(false);
  });

  it("accepts an answer that repeats the knowledge price", () => {
    expect(isGroundedAnswer("Harganya Rp10.000 ya, Kak.", supported)).toBe(true);
  });

  it("accepts the refusal sentence", () => {
    expect(isGroundedAnswer(REFUSAL_TEXT, supported)).toBe(true);
  });

  it("accepts an answer without numbers", () => {
    expect(isGroundedAnswer("Baik, Kak. Nanti admin yang membalas ya.", supported)).toBe(true);
  });

  it("rejects an invented ongkir figure", () => {
    expect(isGroundedAnswer("Ongkirnya Rp15.000.", supported)).toBe(false);
  });
});
