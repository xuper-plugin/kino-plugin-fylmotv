// FYLMOTV: the "worlds" Home (mundos.json.gz): themed rows, the collections of the day and the newest of each world, all made of
// titles of the MIRROR catalog (schema 3), so every one of them plays.
//   node scripts/gen-mundos.mjs <out mundos.json.gz> <catalog key file (hex)> <tmdb key file>
// TMDB discover lists go through famili's central base like gen-colecciones (kept 7 days, the "new" ones 1 day). A query that fails
// 3 times only drops its row; with fewer than 6 worlds or nothing new the script exits 1 and writes nothing (the last file stays).
// Output: { v:1, at, fresh:[{ world, card, badge? }], worlds:[{ id, title, titleEn, sub?, subEn?, poster?, backdrop, rows }],
//           daily:[{ id, title, titleEn, backdrop, items }] }.
import { readFileSync, writeFileSync, renameSync } from "node:fs";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { openPart, loadCentral } from "./gen-colecciones.mjs";

const HOSTS = ["https://router.xkplugins.site/", "https://raw.githubusercontent.com/xuper-plugin/kino-plugin-megavideo/data/"];
const IMG = "https://image.tmdb.org/t/p/";
const DAY = 86400000;
const MAX_ITEMS = 40, MAX_PAGES = 5, MIN_ROW = 6, MIN_DAILY = 8, MAX_FRESH = 8, MIN_WORLDS = 6;
const SERIES_NEW_DAYS = 30, MOVIE_NEW_DAYS = 120;

// ---- what TMDB is asked ----

const row = (id, title, titleEn, kind, params) => ({ id, title, titleEn, kind, params: { sort_by: "popularity.desc", ...params } });
const tv = (id, title, titleEn, params) => row(id, title, titleEn, "tv", params);
const movie = (id, title, titleEn, params) => row(id, title, titleEn, "movie", params);
const VOTES = { sort_by: "vote_count.desc" };
const KO = { with_original_language: "ko" }, JA = { with_original_language: "ja" };
const years = (a, b) => ({ "primary_release_date.gte": `${a}-01-01`, "primary_release_date.lte": `${b}-12-31` });

export const WORLDS = [
  { id: "kdramas", title: "K-dramas", titleEn: "K-dramas", sub: "Romance · Fantasía · Misterio", subEn: "Romance · Fantasy · Mystery", cover: ["tv", 94796], rows: [
    tv("populares", "Populares", "Popular", { ...KO, with_genres: "18" }),
    tv("romance", "Romance", "Romance", { ...KO, with_genres: "18,35" }),
    tv("fantasia", "Fantasía", "Fantasy", { ...KO, with_genres: "10765" }),
    tv("misterio", "Crimen y misterio", "Crime and mystery", { ...KO, with_genres: "80|9648" }),
  ] },
  { id: "anime", title: "Anime", titleEn: "Anime", sub: "Acción · Isekai · Películas", subEn: "Action · Isekai · Movies", cover: ["tv", 85937], rows: [
    tv("accion", "Acción", "Action", { ...JA, with_genres: "16,10759", ...VOTES }),
    tv("isekai", "Isekai", "Isekai", { with_keywords: "237451" }),
    tv("romance", "Comedia romántica", "Romantic comedy", { ...JA, with_genres: "16,35", with_keywords: "9840" }),
    movie("peliculas", "Películas", "Movies", { ...JA, with_genres: "16" }),
  ] },
  { id: "ghibli", title: "Studio Ghibli", titleEn: "Studio Ghibli", cover: ["movie", 8392], rows: [movie("peliculas", "Películas", "Movies", { with_companies: "10342" })] },
  { id: "marvel", title: "Marvel", titleEn: "Marvel", cover: ["movie", 299536], rows: [
    movie("peliculas", "Películas", "Movies", { with_companies: "420" }),
    tv("series", "Series", "Series", { with_keywords: "180547" }),
  ] },
  { id: "dc", title: "DC", titleEn: "DC", cover: ["movie", 475557], rows: [movie("peliculas", "Películas", "Movies", { with_companies: "9993|128064|184898" })] },
  { id: "pixar", title: "Pixar", titleEn: "Pixar", cover: ["movie", 354912], rows: [
    movie("pixar", "Pixar", "Pixar", { with_companies: "3" }),
    movie("dreamworks", "DreamWorks", "DreamWorks", { with_companies: "521" }),
    movie("disney", "Disney", "Disney", { with_companies: "6125" }),
  ] },
  { id: "hbo", title: "Series de HBO", titleEn: "HBO series", cover: ["tv", 100088], rows: [
    tv("hbo", "Series de HBO", "HBO series", { with_networks: "49" }),
    tv("netflix", "Series de Netflix", "Netflix series", { with_networks: "213" }),
    tv("apple", "Series de Apple TV+", "Apple TV+ series", { with_networks: "2552" }),
  ] },
  { id: "navidad", title: "Navidad", titleEn: "Christmas", cover: ["movie", 771], season: true, rows: [movie("peliculas", "Películas de Navidad", "Christmas movies", { with_keywords: "207317" })] },
  { id: "terror", title: "Terror", titleEn: "Horror", cover: ["movie", 138843], offSeason: true, rows: [
    movie("terror", "Terror", "Horror", { with_genres: "27", ...VOTES }),
    movie("zombis", "Zombis", "Zombies", { with_keywords: "12377" }),
  ] },
  { id: "corea", title: "Cine coreano", titleEn: "Korean movies", cover: ["movie", 496243], rows: [movie("peliculas", "Películas", "Movies", { ...KO, ...VOTES })] },
  { id: "clasicos", title: "Clásicos", titleEn: "Classics", cover: ["movie", 329], rows: [
    movie("90", "Los 90", "The 90s", years(1990, 1999)),
    movie("80", "Los 80", "The 80s", years(1980, 1989)),
  ] },
  { id: "novelas", title: "Novelas", titleEn: "Telenovelas", cover: ["tv", 16286], rows: [
    tv("colombia", "Novelas colombianas", "Colombian telenovelas", { with_origin_country: "CO" }),
    tv("mexico", "Novelas mexicanas", "Mexican telenovelas", { with_origin_country: "MX", with_genres: "10766|18" }),
  ] },
];

export const DAILY = [
  movie("viajes", "Viajes en el tiempo", "Time travel", { with_keywords: "4379", ...VOTES }),
  movie("reales", "Basadas en hechos reales", "Based on true stories", { with_keywords: "9672", ...VOTES }),
  movie("marciales", "Artes marciales", "Martial arts", { with_keywords: "779", ...VOTES }),
  movie("zombis", "Zombis", "Zombies", { with_keywords: "12377", ...VOTES }),
  movie("a24", "Lo mejor de A24", "The best of A24", { with_companies: "41077", ...VOTES }),
  movie("calificadas", "Las mejor calificadas", "Top rated", { "vote_count.gte": "5000", sort_by: "vote_average.desc" }),
  movie("mexicano", "Cine mexicano", "Mexican cinema", { with_origin_country: "MX", ...VOTES }),
  tv("superheroes", "Superhéroes en serie", "Superhero series", { with_keywords: "9715", ...VOTES }),
];

/** Christmas season: 15 November to 10 January. */
export function isChristmas(now) {
  const d = new Date(now), md = (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
  return md >= 1115 || md <= 110;
}

// ---- the catalog ----

const image = (p, size) => {
  if (typeof p !== "string" || !p) return undefined;
  if (p.startsWith("/")) return IMG + size + p;
  return p.startsWith(IMG) ? IMG + size + p.slice(p.indexOf("/", IMG.length)) : p;
};

/** "T2 · E5": the latest episode among keys "S.E,S.E", or undefined. */
function badgeOf(keys) {
  let best;
  for (const k of keys.split(",")) {
    const [s, e] = k.split(".").map(Number);
    if (Number.isFinite(s) && Number.isFinite(e) && (!best || s > best[0] || (s === best[0] && e > best[1]))) best = [s, e];
  }
  return best && `T${best[0]} · E${best[1]}`;
}

/** The catalog's t: records (id -> record) -> tmdb -> Card per kind ("m", "s"), and a series' badge by ref. Only with a poster. */
export function cardMap(records) {
  const by = { m: new Map(), s: new Map(), badges: new Map() };
  for (const r of records.values()) {
    const d = r.data, m = /^t:([^:]+)$/.exec(r.id);
    if (!m || !d || !d.t) continue;
    const i = m[1], k = d.k === "s" ? "s" : "m", tm = Number(d.tm), poster = image(d.p, "w342");
    if (!(tm > 0) || !poster || by[k].has(tm)) continue;
    const y = Math.trunc(Number(d.y)), backdrop = image(d.b, "w780");
    const card = { id: k + i, ref: `${k}:${i}`, title: d.t, kind: k === "s" ? "series" : "movie",
      ...(y >= 1900 && { year: String(y) }), poster, ...(backdrop && { backdrop }),
      ids: { tmdb: tm, ...(/^tt\d{5,10}$/.test(String(d.im || "")) && { imdb: d.im }) } };
    by[k].set(tm, card);
    if (k !== "s") continue;
    // a long series keeps its episode keys in pages t:<i>:k<j>
    let keys = typeof d.e === "string" ? d.e : "";
    for (let j = 0; j < Number(d.n || 0); j++) keys += "," + (records.get(`t:${i}:k${j}`)?.data?.e || "");
    const badge = badgeOf(keys);
    if (badge) by.badges.set(card.ref, badge);
  }
  return by;
}

/** A file of the catalog from the first host that has it. */
async function download(fetch, name, check, timeout) {
  let last;
  for (const host of HOSTS) {
    try {
      const r = await fetch(host + name, { signal: AbortSignal.timeout(timeout) });
      if (!r.ok) throw new Error(`${r.status} ${name}`);
      return check(Buffer.from(await r.arrayBuffer()));
    } catch (e) { last = e; }
  }
  throw last;
}

/** index-v3.json, its base parts and the chunks after them -> the t: records (a chunk's upsert replaces, its remove drops). */
export async function loadCatalog({ keyHex, fetch = globalThis.fetch, log = () => {} }) {
  const ix = await download(fetch, "index-v3.json", (b) => {
    const d = JSON.parse(b.toString("utf8"));
    if (d.schema !== 3 || !d.base || !Array.isArray(d.base.parts)) throw new Error("not a schema 3 index");
    return d;
  }, 30000);
  const records = new Map();
  const apply = async (file) => {
    const body = await download(fetch, file.name, (b) => {
      if (createHash("sha256").update(b).digest("hex") !== file.sha256) throw new Error(`bad hash ${file.name}`);
      return b;
    }, 120000);
    const doc = openPart(body, keyHex, file.iv);
    for (const id of doc.remove || []) records.delete(id);
    for (const r of doc.upsert || []) if (typeof r?.id === "string" && r.id.startsWith("t:")) records.set(r.id, r);
    log(`${file.name}: ${(doc.upsert || []).length} upserts, ${(doc.remove || []).length} removes`);
  };
  for (const p of ix.base.parts) await apply(p);
  let seq = Number(ix.base.seq) || 0;
  for (const c of [...(ix.chunks || [])].sort((a, b) => a.from - b.from || a.to - b.to)) {
    if (!(Number(c.to) > seq)) continue;
    seq = Number(c.to);
    await apply(c);
  }
  return records;
}

// ---- TMDB ----

/** discover(kind, params, page, days) -> { parts: [tmdb ids], pages }, 3 tries. The error never carries the address (it has the key). */
export function makeDiscover({ tmdb, central = null, fetch = globalThis.fetch, wait = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  const get = async (what, query) => {
    let status = "";
    for (let i = 1; i <= 3; i++) {
      try {
        if (central) await central.t.slot(central.db); // one request every 260 ms for every generator on famili
        const r = await fetch(`https://api.themoviedb.org/3/${what}?${new URLSearchParams({ api_key: tmdb, ...query })}`, { signal: AbortSignal.timeout(30000) });
        if (!r.ok) throw new Error(String(r.status));
        return await r.json();
      } catch (e) { status = /^\d+$/.test(e.message) ? e.message : e.name; }
      if (i < 3) await wait(1000 * i);
    }
    throw new Error(`TMDB ${what}: ${status}`);
  };
  const ask = async (kind, query) => {
    const d = await get(`discover/${kind}`, query);
    return { parts: (d.results || []).map((x) => x.id), pages: d.total_pages || 1 };
  };
  /** A title's best backdrop with no words on it (TMDB's own path), or "" when it has none. */
  const cleanBackdrop = async (kind, id) => {
    const best = async () => {
      const d = await get(`${kind}/${id}/images`, { include_image_language: "null" });
      return { path: ((d.backdrops || []).sort((a, b) => b.vote_average - a.vote_average || b.vote_count - a.vote_count)[0] || {}).file_path || "" };
    };
    return (central ? (await central.t.cachedList(central.db, `clean-backdrop:${kind}/${id}`, best, { maxAgeDays: 30 })).doc : await best()).path;
  };
  return Object.assign(async (kind, params, page, days = 7) => {
    const query = { language: "es-MX", ...params, page: String(page) };
    if (!central) return ask(kind, query);
    const key = `discover:${kind}?${new URLSearchParams(Object.entries(query).sort())}`;
    return (await central.t.cachedList(central.db, key, () => ask(kind, query), { maxAgeDays: days })).doc;
  }, { cleanBackdrop });
}

/** The picture of a world or a day collection: the first of [cards] whose title no other uses, clean when TMDB has one. */
async function pictureOf(cards, used, discover, log) {
  const c = cards.find((x) => x && x.backdrop && !used.has(x.ref));
  if (!c) return undefined;
  used.add(c.ref);
  try {
    const path = discover.cleanBackdrop && await discover.cleanBackdrop(c.kind === "series" ? "tv" : "movie", c.ids.tmdb);
    if (path) return IMG + "w780" + path;
  } catch (e) { log(`picture of ${c.ref}: ${e.message}`); }
  return c.backdrop;
}

// ---- the pieces ----

/** The catalog's cards of one query, in TMDB's order: up to MAX_ITEMS from up to MAX_PAGES pages; [] when a page fails. */
async function collect(q, by, discover, log, label) {
  const out = new Map();
  try {
    for (let page = 1; page <= MAX_PAGES && out.size < MAX_ITEMS; page++) {
      const d = await discover(q.kind, q.params, page);
      for (const id of d.parts) {
        const c = by[q.kind === "tv" ? "s" : "m"].get(id);
        if (c && out.size < MAX_ITEMS) out.set(c.ref, c);
      }
      if (page >= d.pages) break;
    }
  } catch (e) { log(`${label} skipped: ${e.message}`); return []; }
  log(`${label}: ${out.size}`);
  return [...out.values()];
}

export async function buildWorlds({ by, discover, now = Date.now(), log = () => {}, used = new Set() }) {
  const xmas = isChristmas(now), worlds = [];
  for (const w of WORLDS) {
    if ((w.season && !xmas) || (w.offSeason && xmas)) continue;
    const rows = [];
    for (const q of w.rows) {
      const items = await collect(q, by, discover, log, `${w.id}/${q.id}`);
      if (items.length >= MIN_ROW) rows.push({ id: q.id, title: q.title, titleEn: q.titleEn, items });
      else if (q === w.rows[0]) break; // without its first row the world is out
    }
    if (rows[0]?.id !== w.rows[0].id) continue;
    const cover = w.cover && by[w.cover[0] === "tv" ? "s" : "m"].get(w.cover[1]);
    const all = rows.flatMap((r) => r.items);
    const backdrop = await pictureOf([cover, ...all], used, discover, log);
    if (!backdrop) { log(`${w.id} skipped: no backdrop`); continue; }
    worlds.push({ id: w.id, title: w.title, titleEn: w.titleEn, ...(w.sub && { sub: w.sub, subEn: w.subEn }), poster: cover?.poster || all[0].poster, backdrop, rows });
  }
  return worlds;
}

export async function buildDaily({ by, discover, log = () => {}, used = new Set() }) {
  const daily = [];
  for (const q of DAILY) {
    const items = await collect(q, by, discover, log, `day/${q.id}`);
    const backdrop = items.length >= MIN_DAILY && await pictureOf(items, used, discover, log);
    if (backdrop) daily.push({ id: q.id, title: q.title, titleEn: q.titleEn, backdrop, items });
  }
  return daily;
}

/** The most popular new title of each world (its first row's filters plus the recent dates), in the worlds' order, no repeats. */
export async function buildFresh({ worlds, by, discover, now = Date.now(), log = () => {} }) {
  const day = (ago) => new Date(now - ago * DAY).toISOString().slice(0, 10);
  const fresh = [], used = new Set();
  for (const world of worlds) {
    if (fresh.length >= MAX_FRESH) break;
    const q = WORLDS.find((w) => w.id === world.id).rows[0];
    const series = q.kind === "tv", field = series ? "air_date" : "primary_release_date";
    // the row's own range (the classics' decade) and "new" both hold
    let gte = day(series ? SERIES_NEW_DAYS : MOVIE_NEW_DAYS), lte = day(0);
    if (q.params[`${field}.gte`] > gte) gte = q.params[`${field}.gte`];
    if (q.params[`${field}.lte`] < lte) lte = q.params[`${field}.lte`];
    if (gte > lte) continue;
    const params = { ...q.params, sort_by: "popularity.desc", [`${field}.gte`]: gte, [`${field}.lte`]: lte };
    try {
      for (let page = 1; page <= MAX_PAGES; page++) {
        const d = await discover(q.kind, params, page, 1);
        const card = d.parts.map((id) => by[series ? "s" : "m"].get(id)).find((c) => c && !used.has(c.ref));
        if (card) {
          used.add(card.ref);
          const badge = by.badges.get(card.ref);
          fresh.push({ world: world.id, card, ...(badge && { badge }) });
          break;
        }
        if (page >= d.pages) break;
      }
    } catch (e) { log(`fresh/${world.id} skipped: ${e.message}`); }
  }
  return fresh;
}

/** Builds and writes `out`; false (nothing written) when there are too few worlds or nothing new. */
export async function run({ out, keyHex, tmdb, central = null, fetch = globalThis.fetch, wait, now = Date.now(), log = () => {} }) {
  const by = cardMap(await loadCatalog({ keyHex, fetch, log }));
  log(`catalog: ${by.m.size} movies, ${by.s.size} series with a TMDB id and a poster`);
  const discover = makeDiscover({ tmdb, central, fetch, wait });
  const used = new Set();
  const worlds = await buildWorlds({ by, discover, now, log, used });
  const fresh = await buildFresh({ worlds, by, discover, now, log });
  if (worlds.length < MIN_WORLDS || !fresh.length) { log(`not written: ${worlds.length} worlds, ${fresh.length} fresh`); return false; }
  const daily = await buildDaily({ by, discover, log, used });
  writeFileSync(out + ".tmp", gzipSync(JSON.stringify({ v: 1, at: now, fresh, worlds, daily })));
  renameSync(out + ".tmp", out);
  log(`mundos: ${worlds.length} worlds, ${fresh.length} fresh, ${daily.length} daily -> ${out}`);
  return true;
}

if (process.argv[1] && process.argv[1].endsWith("gen-mundos.mjs")) {
  const [out, keyFile, tmdbFile] = process.argv.slice(2);
  if (!out || !keyFile || !tmdbFile) { console.error("usage: node scripts/gen-mundos.mjs <out.json.gz> <catalog key file> <tmdb key file>"); process.exit(2); }
  const central = await loadCentral();
  console.log(central ? "TMDB lists through the central base" : "no central base: TMDB asked directly");
  const ok = await run({ out, keyHex: readFileSync(keyFile, "utf8").trim(), tmdb: readFileSync(tmdbFile, "utf8").trim(), central, log: (s) => console.log(s) });
  process.exitCode = ok ? 0 : 1;
}
