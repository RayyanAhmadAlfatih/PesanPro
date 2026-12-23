// Buat ulang model label maksud dari kamus baseline.
// Pakai: node scripts/generate-intent-model.mjs [folder-data-jsonl]
// Bawaan folder: ~/workspace/kamus-baseline-final/kamus-maksud-chat-v2/data
// Hasil: src/lib/intent-model.json (kosakata + hitungan fitur terenkode ringkas,
// bukan 29.000 frasa mentah). Logika normalisasi/fitur harus sama persis
// dengan src/lib/intent-label.ts dan mesin Python teruji (akurasi ujian 93,52%).
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const SAL = new Set(["kak","pak","bang","mbak","mas","bu","om","gan","min","lur","rek","cah","kang","sis","boss"]);
const ABBR = { brp:"berapa", brapa:"berapa", gk:"tidak", nggak:"tidak", gak:"tidak", ga:"tidak", yg:"yang", udh:"sudah", udah:"sudah", blm:"belum", klo:"kalau", klau:"kalau", bs:"bisa", bsa:"bisa", dgn:"dengan", utk:"untuk", krn:"karena", trs:"terus", aja:"saja", sm:"sama", lg:"lagi", msh:"masih", sdh:"sudah", sy:"saya", aku:"saya", ku:"saya", dong:"", ya:"", yah:"", nih:"", tuh:"", sih:"", kok:"", deh:"" };

function norm(s) {
  const out = [];
  for (let w of s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/)) {
    if (!w) continue;
    w = w.replace(/(.)\1{2,}/g, "$1$1");
    w = ABBR[w] ?? w;
    if (w && !SAL.has(w)) out.push(w);
  }
  return out;
}
function feats(s) {
  const w = norm(s); const f = [];
  for (const n of [1, 2]) for (let i = 0; i + n <= w.length; i++) f.push("w" + w.slice(i, i + n).join(" "));
  const t = " " + w.join(" ") + " ";
  for (const n of [3, 4, 5]) for (let i = 0; i + n <= t.length; i++) f.push("c" + t.slice(i, i + n));
  return [...f.filter((x) => x[0] === "c"), ...f.filter((x) => x[0] === "w"), ...f.filter((x) => x[0] === "w"), ...f.filter((x) => x[0] === "w")];
}

const dir = process.argv[2] ?? join(homedir(), "workspace/kamus-baseline-final/kamus-maksud-chat-v2/data");
const rows = [];
for (const file of readdirSync(dir).filter((f) => f.endsWith(".jsonl")).sort()) {
  for (const line of readFileSync(join(dir, file), "utf8").split("\n")) {
    if (!line.trim()) continue;
    const r = JSON.parse(line);
    rows.push([r.frasa, r.maksud]);
  }
}
const classes = [...new Set(rows.map((r) => r[1]))].sort();
const classCounts = classes.map((c) => rows.filter((r) => r[1] === c).length);
const fc = classes.map(() => new Map());
const totals = classes.map(() => 0);
const vocabSet = new Set();
for (const [text, label] of rows) {
  const ci = classes.indexOf(label);
  for (const f of feats(text)) {
    fc[ci].set(f, (fc[ci].get(f) ?? 0) + 1);
    totals[ci]++;
    vocabSet.add(f);
  }
}
const vocab = [...vocabSet].sort();
const index = new Map(vocab.map((f, i) => [f, i]));
function varint(n, out) {
  while (true) {
    const b = n & 127; n >>= 7;
    if (n) out.push(b | 128); else { out.push(b); break; }
  }
}
const counts = fc.map((map) => {
  const bytes = []; let prev = 0;
  for (const [f, n] of [...map.entries()].sort((a, b) => index.get(a[0]) - index.get(b[0]))) {
    const i = index.get(f);
    varint(i - prev, bytes); varint(n, bytes); prev = i;
  }
  return Buffer.from(bytes).toString("base64");
});
const model = { version: 1, alpha: 0.1, total: rows.length, vocabSize: vocab.length, classes, classCounts, totals, vocab: vocab.join("\n"), counts };
const out = join(process.cwd(), "src/lib/intent-model.json");
writeFileSync(out, JSON.stringify(model));
console.log(`model: ${rows.length} frasa, ${classes.length} maksud, kosakata ${vocab.length}, file ${JSON.stringify(model).length} byte -> ${out}`);
