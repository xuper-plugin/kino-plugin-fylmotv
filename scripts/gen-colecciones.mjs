// famili: the "Colecciones" (franchises) of fylmotv, mapped to the MIRROR catalog (megavideo's release), so every title in them plays.
//   node scripts/gen-colecciones.mjs <out colecciones.json.gz> <catalog key file (hex)> <tmdb key file>
// Reads index-v2.json, decrypts each base part and then each chunk (AES-256-GCM, iv per file, the tag is the last 16 bytes, gzip
// inside; a chunk's upserts replace, its removes drop) and keeps tmdb -> catalog title; then each franchise (a TMDB collection, a
// company or a fixed list) keeps the members the catalog has. The TMDB lists go through famili's central base (~/tmdb-db,
// tmdb_list: kept 7 days, each request after the shared rate slot); without it, TMDB is asked directly as before.
// Output: { v:1, at, collections:[{ id, title, titleEn, poster, items:[{ id, ref, title, kind, poster, year }] }] }.
import { readFileSync, writeFileSync } from "node:fs";
import { createDecipheriv } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";
import os from "node:os";
import path from "node:path";

const INDEX = "https://github.com/xuper-plugin/kino-plugin-megavideo/releases/download/catalog/index-v2.json";
const IMG = "https://image.tmdb.org/t/p/w342";

// EDITABLE: the franchises. collection = TMDB collection search (English name); company = TMDB company id; list = fixed TMDB ids.
export const FRANCHISES = [
  { id: "bond", title: "James Bond", collection: "James Bond" },
  { id: "padrino", title: "El Padrino", titleEn: "The Godfather", collection: "The Godfather" },
  { id: "potter", title: "Harry Potter", collection: "Harry Potter" },
  { id: "anillos", title: "El Señor de los Anillos", titleEn: "The Lord of the Rings", collection: "The Lord of the Rings" },
  { id: "hobbit", title: "El Hobbit", titleEn: "The Hobbit", collection: "The Hobbit" },
  { id: "rapidos", title: "Rápidos y Furiosos", titleEn: "Fast & Furious", collection: "Fast and the Furious" },
  { id: "mision", title: "Misión Imposible", titleEn: "Mission: Impossible", collection: "Mission: Impossible" },
  { id: "wick", title: "John Wick", collection: "John Wick" },
  { id: "jurassic", title: "Jurassic Park", collection: "Jurassic Park" },
  { id: "matrix", title: "Matrix", titleEn: "The Matrix", collection: "The Matrix" },
  { id: "toystory", title: "Toy Story", collection: "Toy Story" },
  { id: "rocky", title: "Rocky", collection: "Rocky" },
  { id: "starwars", title: "Star Wars", collection: "Star Wars" },
  { id: "marvel", title: "Marvel", company: 420 },
  { id: "simpson", title: "Los Simpson", titleEn: "The Simpsons", list: [{ kind: "s", tmdb: 456 }, { kind: "m", tmdb: 35 }] },
];

const json = async (url) => { const r = await fetch(url, { signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error(`${r.status} ${url}`); return r.json(); };
const bytes = async (url) => { const r = await fetch(url, { signal: AbortSignal.timeout(120000) }); if (!r.ok) throw new Error(`${r.status} ${url}`); return Buffer.from(await r.arrayBuffer()); };
const TDB_MODULE = path.join(os.homedir(), "tmdb-db", "tmdb-db.mjs");
const LIST_DAYS = 7; // a franchise's TMDB list is asked again after this
/** famili's central TMDB base ({ t, db }), or null when it is not there. */
export async function loadCentral(file) {
  try { const t = await import(TDB_MODULE); return { t, db: t.open(file || t.DB_FILE) }; } catch { return null; }
}
const poster = (p) => (typeof p === "string" && p ? (p.startsWith("/") ? IMG + p : p) : undefined);

/** One base part -> its upsert records (decrypt, then gunzip, then JSON). */
export function openPart(body, keyHex, ivHex) {
  const tag = body.subarray(body.length - 16), ct = body.subarray(0, body.length - 16);
  const d = createDecipheriv("aes-256-gcm", Buffer.from(keyHex, "hex"), Buffer.from(ivHex, "hex"));
  d.setAuthTag(tag);
  return JSON.parse(gunzipSync(Buffer.concat([d.update(ct), d.final()])).toString("utf8"));
}

/** tmdb -> card, per kind ("m" movies, "s" series), from the t:<id> records of the catalog. */
export function cardsByTmdb(records) {
  const by = { m: new Map(), s: new Map() };
  for (const r of records) {
    if (!r || typeof r.id !== "string" || !r.id.startsWith("t:") || !r.data) continue;
    const d = r.data, i = r.id.slice(2), k = d.k === "s" ? "s" : "m";
    const tm = Number(d.tm);
    if (!Number.isFinite(tm) || tm <= 0 || by[k].has(tm)) continue;
    by[k].set(tm, { id: k + i, ref: `${k}:${i}`, title: d.t, kind: k === "s" ? "series" : "movie", poster: poster(d.p), year: typeof d.y === "number" ? d.y : undefined });
  }
  return by;
}

/** The key of a franchise's TMDB list in the base: what TMDB is asked, not the franchise, so another generator may share it. */
export const listKey = (f) => (f.company ? `company-movies:${f.company}` : `collection:${f.collection}`);

async function members(f, tmdb, C) {
  if (f.list) return { poster: undefined, parts: f.list };
  if (!C) return membersFromTmdb(f, tmdb, null);
  return (await C.t.cachedList(C.db, listKey(f), () => membersFromTmdb(f, tmdb, C), { maxAgeDays: LIST_DAYS })).doc;
}

async function membersFromTmdb(f, tmdb, C) {
  const q = async (path, params = {}) => {
    if (C) await C.t.slot(C.db); // one request every 260 ms for every generator on famili
    return json(`https://api.themoviedb.org/3/${path}?${new URLSearchParams({ api_key: tmdb, language: "es-MX", ...params })}`);
  };
  if (f.company) {
    const parts = [];
    for (let page = 1; page <= 5; page++) {
      const d = await q("discover/movie", { with_companies: String(f.company), sort_by: "primary_release_date.asc", page: String(page) });
      parts.push(...(d.results || []).map((m) => ({ kind: "m", tmdb: m.id, date: m.release_date })));
      if (page >= (d.total_pages || 1)) break;
    }
    return { poster: undefined, parts };
  }
  const found = ((await q("search/collection", { query: f.collection, language: "en-US" })).results || [])[0];
  if (!found) return { poster: undefined, parts: [] };
  const c = await q(`collection/${found.id}`);
  return { poster: poster(c.poster_path), parts: (c.parts || []).map((m) => ({ kind: "m", tmdb: m.id, date: m.release_date })).sort((a, b) => String(a.date).localeCompare(String(b.date))) };
}

export async function buildColecciones({ keyHex, tmdb, central = null, log = () => {} }) {
  const ix = await json(INDEX);
  const records = new Map(); // id -> record: the base's in its order, a chunk's upsert in place, a new one at the end
  for (const p of ix.base.parts) {
    const doc = openPart(await bytes(p.url), keyHex, p.iv);
    for (const r of doc.upsert || []) if (r && typeof r.id === "string") records.set(r.id, r);
    log(`part ${p.name}: ${(doc.upsert || []).length} records`);
  }
  // the chunks after the base, as the plugin's sync takes them: to past the seq reached, by from then to (older ones stay listed)
  let seq = Number(ix.base.seq) || 0;
  for (const c of [...(ix.chunks || [])].sort((a, b) => a.from - b.from || a.to - b.to)) {
    if (!(Number(c.to) > seq)) continue;
    seq = Math.max(seq, Number(c.to));
    const doc = openPart(await bytes(c.url), keyHex, c.iv);
    for (const id of doc.remove || []) records.delete(id);
    for (const r of doc.upsert || []) if (r && typeof r.id === "string") records.set(r.id, r);
    log(`chunk ${c.name}: ${(doc.upsert || []).length} upserts, ${(doc.remove || []).length} removes`);
  }
  const by = cardsByTmdb(records.values());
  log(`catalog: ${by.m.size} movies, ${by.s.size} series with a TMDB id`);
  const collections = [];
  for (const f of FRANCHISES) {
    let m;
    try { m = await members(f, tmdb, central); } catch (e) { log(`${f.id}: ${e.message}`); continue; }
    const seen = new Set();
    const items = m.parts.map((p) => by[p.kind].get(p.tmdb)).filter((c) => c && !seen.has(c.ref) && seen.add(c.ref));
    log(`${f.id}: ${items.length} of ${m.parts.length} in the catalog`);
    if (items.length < 2) continue;
    collections.push({ id: f.id, title: f.title, titleEn: f.titleEn || f.title, poster: m.poster || items.find((c) => c.poster)?.poster, items });
  }
  return { v: 1, at: Date.now(), collections };
}

if (process.argv[1] && process.argv[1].endsWith("gen-colecciones.mjs")) {
  const [out, keyFile, tmdbFile] = process.argv.slice(2);
  if (!out || !keyFile || !tmdbFile) { console.error("usage: node scripts/gen-colecciones.mjs <out.json.gz> <catalog key file> <tmdb key file>"); process.exit(2); }
  const central = await loadCentral();
  console.log(central ? "TMDB lists through the central base" : "no central base: TMDB asked directly");
  const doc = await buildColecciones({ keyHex: readFileSync(keyFile, "utf8").trim(), tmdb: readFileSync(tmdbFile, "utf8").trim(), central, log: (s) => console.log(s) });
  writeFileSync(out, gzipSync(JSON.stringify(doc)));
  console.log(`colecciones: ${doc.collections.length} -> ${out}`);
}
