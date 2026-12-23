/**
 * Label maksud chat dari kamus maksud (29.000 frasa, 23 maksud).
 *
 * Port persis mesin Python teruji: Naive Bayes fitur kata 1-2 gram
 * (bobot x3) + karakter 3-5 gram, normalisasi singkatan/sapaan,
 * alpha 0,1. Akurasi ujian terpisah 93,52% (5.800 frasa).
 *
 * Modul ini hanya memberi label. Ia tidak menulis balasan, tidak
 * mengarang harga, dan tidak memutuskan aturan mana yang jalan.
 * Model dibuat ulang dengan scripts/generate-intent-model.mjs.
 */
import model from "./intent-model.json";

export type IntentLabel = {
  intent: string;
  confidence: number;
  runnerUp: string;
  runnerUpConfidence: number;
};

const SAL = new Set(["kak", "pak", "bang", "mbak", "mas", "bu", "om", "gan", "min", "lur", "rek", "cah", "kang", "sis", "boss"]);
const ABBR: Record<string, string> = {
  brp: "berapa", brapa: "berapa", gk: "tidak", nggak: "tidak", gak: "tidak", ga: "tidak",
  yg: "yang", udh: "sudah", udah: "sudah", blm: "belum", klo: "kalau", klau: "kalau",
  bs: "bisa", bsa: "bisa", dgn: "dengan", utk: "untuk", krn: "karena", trs: "terus",
  aja: "saja", sm: "sama", lg: "lagi", msh: "masih", sdh: "sudah", sy: "saya",
  aku: "saya", ku: "saya", dong: "", ya: "", yah: "", nih: "", tuh: "", sih: "", kok: "", deh: "",
};

function norm(s: string): string[] {
  const out: string[] = [];
  for (let w of s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/)) {
    if (!w) continue;
    w = w.replace(/(.)\1{2,}/g, "$1$1");
    w = ABBR[w] ?? w;
    if (w && !SAL.has(w)) out.push(w);
  }
  return out;
}

function feats(s: string): string[] {
  const w = norm(s);
  const word: string[] = [];
  for (const n of [1, 2]) {
    for (let i = 0; i + n <= w.length; i++) word.push("w" + w.slice(i, i + n).join(" "));
  }
  const t = " " + w.join(" ") + " ";
  const chars: string[] = [];
  for (const n of [3, 4, 5]) {
    for (let i = 0; i + n <= t.length; i++) chars.push("c" + t.slice(i, i + n));
  }
  return [...chars, ...word, ...word, ...word];
}

// Dekode model sekali, malas (lazy): peta fitur -> daftar [indeks maksud, hitungan].
let featureCounts: Map<string, Array<[number, number]>> | null = null;
function loadModel() {
  if (featureCounts) return featureCounts;
  const vocab = model.vocab.split("\n");
  const map = new Map<string, Array<[number, number]>>();
  model.counts.forEach((encoded, classIndex) => {
    const bytes = Buffer.from(encoded, "base64");
    let pos = 0;
    let featureIndex = 0;
    const readVarint = () => {
      let value = 0;
      let shift = 0;
      while (true) {
        const byte = bytes[pos++];
        value |= (byte & 127) << shift;
        if (!(byte & 128)) return value;
        shift += 7;
      }
    };
    while (pos < bytes.length) {
      featureIndex += readVarint();
      const count = readVarint();
      const feature = vocab[featureIndex];
      const list = map.get(feature);
      if (list) list.push([classIndex, count]);
      else map.set(feature, [[classIndex, count]]);
    }
  });
  featureCounts = map;
  return map;
}

export function labelIntent(text: string): IntentLabel | null {
  if (!text.trim()) return null;
  const features = feats(text);
  if (features.length === 0) return null;
  const counts = loadModel();
  const vocabSize = model.vocabSize;
  const scores = model.classes.map((_, i) => Math.log(model.classCounts[i] / model.total));
  const denominators = model.totals.map((total) => total + model.alpha * vocabSize);
  const unseen = denominators.map((den) => Math.log(model.alpha / den));
  for (const feature of features) {
    const hits = counts.get(feature);
    for (let i = 0; i < scores.length; i++) scores[i] += unseen[i];
    if (hits) {
      for (const [classIndex, count] of hits) {
        scores[classIndex] += Math.log((count + model.alpha) / denominators[classIndex]) - unseen[classIndex];
      }
    }
  }
  const max = Math.max(...scores);
  const exps = scores.map((s) => Math.exp(s - max));
  const sum = exps.reduce((a, b) => a + b, 0);
  const ranked = model.classes
    .map((intent, i) => ({ intent, confidence: exps[i] / sum }))
    .sort((a, b) => b.confidence - a.confidence);
  return {
    intent: ranked[0].intent,
    confidence: ranked[0].confidence,
    runnerUp: ranked[1].intent,
    runnerUpConfidence: ranked[1].confidence,
  };
}

/** Mode bayangan hanya menyala bila env diset eksplisit. Bawaan mati. */
export function intentShadowEnabled(env: Record<string, string | undefined> = process.env): boolean {
  const value = env.INTENT_SHADOW_ENABLED?.trim().toLowerCase();
  return value === "1" || value === "true";
}

/**
 * Hitung label bayangan dengan aman: flag mati atau gagal apa pun
 * mengembalikan null dan tidak pernah mengganggu balasan otomatis.
 */
export function shadowLabel(text: string, env: Record<string, string | undefined> = process.env): IntentLabel | null {
  if (!intentShadowEnabled(env)) return null;
  try {
    return labelIntent(text);
  } catch {
    return null;
  }
}
