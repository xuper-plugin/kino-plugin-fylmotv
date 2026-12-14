// live.db -> dist-catalog/: index-v2.json (schema 2) + chunk-<n>.json.gz in Kino's import format (v1 file, gzip, NOT encrypted:
// public lists). Only providers that need no token. Usage: node scripts/build-catalog.mjs <live.db> [outDir]
import { DatabaseSync } from "node:sqlite";
import { gzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const REL = "https://github.com/xuper-plugin/kino-plugin-fylmotv/releases/download/catalog/";
const PART = 5000;
// Searchable tags: kino.catalog.search only matches title words, so kind/category ride in the title ("ESPN kindtv catdeportes").
export const slug = (c) => String(c ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

export async function buildCatalog(dbPath, outDir) {
  const db = new DatabaseSync(dbPath, { readOnly: true });
  let rows;
  try {
    rows = db.prepare(
      `SELECT kind, folded, name, country, category, rank, raw, media_id, provider FROM media
       WHERE (kind='radio' AND provider='base') OR (kind='tv' AND provider IN ('pluto','public8934'))
       ORDER BY rank, media_id`).all();
  } finally { db.close(); }

  // one spelling per category (case/space-insensitive): the first one seen wins
  const cats = new Map();
  const cat = (c) => { const t = String(c ?? "").trim().replace(/\s+/g, " "); return t ? cats.get(t.toLowerCase()) ?? (cats.set(t.toLowerCase(), t), t) : null; };
  const logoOf = (raw) => { try { const l = JSON.parse(raw).logo; return typeof l === "string" && l ? l : null; } catch { return null; } };

  const recs = rows.map((r) => ({
    ref: `${r.kind}:${r.media_id}`, kind: r.kind, name: r.name, folded: r.folded, logo: logoOf(r.raw),
    category: cat(r.category), country: r.country ?? null, provider: r.provider, rank: r.rank,
  }));

  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  const parts = [];
  for (let i = 0, n = 0; i < recs.length; i += PART, n++) {
    const slice = recs.slice(i, i + PART);
    const doc = { v: 1, upsert: slice.map((d) => ({
      id: d.ref, title: `${d.name} kind${d.kind}${d.category ? ` cat${slug(d.category)}` : ""}`, sort: d.rank,
      data: { ref: d.ref, name: d.name, logo: d.logo, category: d.category, country: d.country, provider: d.provider },
    })), remove: [], summary: [] };
    const body = gzipSync(JSON.stringify(doc));
    const name = `chunk-${n}.json.gz`;
    writeFileSync(`${outDir}/${name}`, body);
    parts.push({ name, url: REL + name, sha256: createHash("sha256").update(body).digest("hex"), bytes: body.length, titles: slice.length });
  }
  const index = { schema: 2, cipher: "none", head: 1, base: { id: 1, seq: 1, parts }, chunks: [], oldest: 1, count: recs.length };
  writeFileSync(`${outDir}/index-v2.json`, JSON.stringify(index));
  return { count: recs.length };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(await buildCatalog(process.argv[2], process.argv[3] || "dist-catalog"));
}
