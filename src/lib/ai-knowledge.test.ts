import { describe, expect, it } from "vitest";
import { buildKnowledgeBlocks, matchKnowledge, selectRelevantKnowledge, type KnowledgeEntryLike } from "./ai-knowledge";

function entry(overrides: Partial<KnowledgeEntryLike>): KnowledgeEntryLike {
  return {
    id: "k1",
    category: null,
    question: "",
    aliases: null,
    answer: "",
    priority: 100,
    isEnabled: true,
    ...overrides,
  };
}

const entries: KnowledgeEntryLike[] = [
  entry({ id: "k-harga", category: "Harga", question: "Berapa harganya?", aliases: ["harga", "biaya"], answer: "Rp10.000" }),
  entry({ id: "k-ongkir", category: "Ongkir", question: "Berapa ongkir ke Bandung?", answer: "Ongkir Bandung Rp15.000" }),
  entry({ id: "k-cod", question: "Bisa cod?", answer: "Bisa COD untuk area tertentu", priority: 50 }),
  entry({ id: "k-off", question: "Promo apa?", answer: "Promo 10%", isEnabled: false }),
];

describe("matchKnowledge", () => {
  it("matches the exact question", () => {
    expect(matchKnowledge(entries, "Berapa harganya?")?.entry.id).toBe("k-harga");
  });

  it("matches an alias exactly", () => {
    expect(matchKnowledge(entries, "harga")?.entry.id).toBe("k-harga");
  });

  it("matches by keyword overlap", () => {
    expect(matchKnowledge(entries, "kak, ongkir ke Bandung berapa ya")?.entry.id).toBe("k-ongkir");
  });

  it("ignores disabled entries", () => {
    expect(matchKnowledge(entries, "Promo apa saja?")).toBeNull();
  });

  it("returns null when nothing is relevant", () => {
    expect(matchKnowledge(entries, "besok hujan ga ya")).toBeNull();
  });

  it("prefers the higher score, then the lower priority number", () => {
    const duplicated = [
      entry({ id: "a", question: "Jam buka?", answer: "Jam 8", priority: 200 }),
      entry({ id: "b", question: "Jam buka?", answer: "Jam 9", priority: 10 }),
    ];
    expect(matchKnowledge(duplicated, "Jam buka?")?.entry.id).toBe("b");
  });
});

describe("selectRelevantKnowledge", () => {
  it("returns at most 20 entries with the most relevant first", () => {
    const many = Array.from({ length: 30 }, (_, index) => entry({
      id: `k-${index}`,
      question: `Pertanyaan ${index} tentang ongkir Bandung`,
      answer: `Jawaban ${index}`,
    }));
    const selected = selectRelevantKnowledge(many, "ongkir Bandung berapa");
    expect(selected).toHaveLength(20);
    expect(selected[0].question).toContain("ongkir Bandung");
  });

  it("excludes disabled entries", () => {
    const selected = selectRelevantKnowledge(entries, "Promo apa?");
    expect(selected.map((item) => item.id)).not.toContain("k-off");
  });
});

describe("buildKnowledgeBlocks", () => {
  it("formats entries as category headers with the answer below", () => {
    const blocks = buildKnowledgeBlocks([entries[0], entries[2]]);
    expect(blocks).toBe(
      "### [Harga] Berapa harganya?\nRp10.000\n\n### Bisa cod?\nBisa COD untuk area tertentu",
    );
  });

  it("returns an empty string for an empty list", () => {
    expect(buildKnowledgeBlocks([])).toBe("");
  });
});
