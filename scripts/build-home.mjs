// Builds dist-home/home.json (dynamic home feed) from TMDB + the 4khdhub catalog. Usage: TMDB_API_KEY=... node scripts/build-home.mjs [outDir]
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { catalog4k } from "../src/vod/catalog4k.js";

const PER_ROW = 20;
const IMG = "https://image.tmdb.org/t/p/w342";

const row = (id, title, titleEn, path, params, kind) => ({ id, title, titleEn, path, params, kind });
// shortcut: aprox de minidramas, afinar con keyword si hace falta
const SECTIONS = [
  ["inicio", "Inicio", "Home", [
    row("tendencias", "Tendencias", "Trending", "trending/movie/week", {}, "m"),
    row("tendencias-series", "Tendencias series", "Trending series", "trending/tv/week", {}, "s")]],
  ["peliculas", "Películas", "Movies", [
    row("populares", "Populares", "Popular", "movie/popular", {}, "m"),
    row("mejor-valoradas", "Mejor valoradas", "Top rated", "movie/top_rated", {}, "m"),
    row("accion", "Acción", "Action", "discover/movie", { with_genres: 28 }, "m"),
    row("comedia", "Comedia", "Comedy", "discover/movie", { with_genres: 35 }, "m"),
    row("terror", "Terror", "Horror", "discover/movie", { with_genres: 27 }, "m")]],
  ["series", "Series", "Series", [
    row("populares", "Populares", "Popular", "tv/popular", {}, "s"),
    row("mejor-valoradas", "Mejor valoradas", "Top rated", "tv/top_rated", {}, "s")]],
  ["animacion", "Animación", "Animation", [
    row("animacion", "Animación", "Animation", "discover/movie", { with_genres: 16 }, "m")]],
  ["anime", "Anime", "Anime", [
    row("anime", "Anime", "Anime", "discover/tv", { with_genres: 16, with_original_language: "ja" }, "s")]],
  ["kzone", "K-Zone", "K-Zone", [
    row("kdramas", "K-Dramas", "K-Dramas", "discover/tv", { with_original_language: "ko" }, "s")]],
  ["minidramas", "Minidramas", "Minidramas", [
    row("minidramas", "Minidramas", "Minidramas", "discover/tv", { with_original_language: "zh", sort_by: "popularity.desc" }, "s")]],
];

// EDITABLE curated franchises. FRANCHISES resolve to a TMDB collection (col:<id>); SEARCH_FRANCHISES have no single collection (qf:<query>).
export const FRANCHISES = ["James Bond", "The Godfather", "Harry Potter", "The Lord of the Rings", "Fast & Furious", "Mission: Impossible", "John Wick", "Jurassic Park", "The Matrix", "Toy Story", "Rocky", "Star Wars"];
export const SEARCH_FRANCHISES = ["Marvel", "Los Simpson"];

const year = (r) => Number(String(r.release_date || r.first_air_date || "").slice(0, 4)) || null;
const item = (kind, r) => ({ ref: `${kind}:${r.id}`, title: r.title || r.name, poster: IMG + r.poster_path, year: year(r) });
const usable = (r) => r && r.id && r.poster_path && (r.title || r.name);

// tmdb(path, params) -> parsed JSON; catalog4k() -> [{ title, year }]. Pure: no network of its own.
export async function buildHome({ tmdb, catalog4k: get4k }) {
  const list = async (r) => {
    try { return ((await tmdb(r.path, { language: "es-ES", ...r.params }))?.results || []).filter(usable).slice(0, PER_ROW).map((x) => item(r.kind, x)); }
    catch { return []; }
  };
  const sections = [];
  for (const [id, title, titleEn, rows] of SECTIONS) {
    const out = [];
    for (const r of rows) out.push({ id: r.id, title: r.title, titleEn: r.titleEn, items: await list(r) });
    sections.push({ id, title, titleEn, rows: out.filter((r) => r.items.length) });
  }
  const tiles = [];
  for (const name of [...FRANCHISES, ...SEARCH_FRANCHISES]) {
    try {
      if (FRANCHISES.includes(name)) {
        const c = ((await tmdb("search/collection", { language: "es-ES", query: name }))?.results || [])[0];
        const p = c && (c.poster_path || c.backdrop_path);
        if (p) tiles.push({ ref: `col:${c.id}`, title: name, poster: IMG + p, year: null });
      } else {
        const hit = ((await tmdb("search/movie", { language: "es-ES", query: name }))?.results || []).find(usable);
        if (hit) tiles.push({ ref: "qf:" + encodeURIComponent(name), title: name, poster: IMG + hit.poster_path, year: null });
      }
    } catch { /* skip franchise */ }
  }
  sections.push({ id: "selecciones", title: "Selecciones", titleEn: "Collections", rows: tiles.length ? [{ id: "franquicias", title: "Franquicias", titleEn: "Franchises", items: tiles }] : [] });
  const items4k = [];
  let titles = [];
  try { titles = await get4k(); } catch { /* section stays empty */ }
  for (const t of titles) {
    if (items4k.length >= PER_ROW) break;
    try {
      const res = (await tmdb("search/movie", { language: "es-ES", query: t.title, ...(t.year ? { year: t.year } : {}) }))?.results || [];
      const hit = res.find(usable);
      if (hit && !items4k.some((i) => i.ref === `m:${hit.id}`)) items4k.push(item("m", hit));
    } catch { /* skip title */ }
  }
  sections.push({ id: "4k", title: "4K", titleEn: "4K", rows: items4k.length ? [{ id: "peliculas-4k", title: "Películas 4K", titleEn: "4K Movies", items: items4k }] : [] });
  // Inicio also shows the best rows of the other tabs (4K and categories), like FYLMOTV's home.
  const pick = (sid, rid, title, titleEn) => {
    const r = sections.find((s) => s.id === sid)?.rows.find((x) => x.id === rid);
    return r && { ...r, id: `${sid}-${rid}`, ...(title ? { title, titleEn } : {}) };
  };
  const inicio = sections.find((s) => s.id === "inicio");
  inicio.rows.push(...[
    pick("4k", "peliculas-4k"),
    pick("peliculas", "populares", "Películas populares", "Popular movies"),
    pick("series", "populares", "Series populares", "Popular series"),
    pick("peliculas", "mejor-valoradas"),
    pick("peliculas", "accion"),
    pick("peliculas", "comedia"),
    pick("peliculas", "terror"),
    pick("anime", "anime"),
    pick("kzone", "kdramas"),
  ].filter(Boolean));
  return { v: 1, generatedAt: new Date().toISOString(), sections };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const key = process.env.TMDB_API_KEY;
  if (!key) { console.error("TMDB_API_KEY missing"); process.exit(1); }
  const tmdb = async (path, params) => {
    const u = new URL(`https://api.themoviedb.org/3/${path}`);
    for (const [k, v] of Object.entries({ api_key: key, ...params })) u.searchParams.set(k, String(v));
    const r = await fetch(u);
    if (!r.ok) throw new Error(`TMDB ${r.status} ${path}`);
    return r.json();
  };
  const home = await buildHome({ tmdb, catalog4k: () => catalog4k((u) => fetch(u, { headers: { "User-Agent": "Mozilla/5.0" } })) });
  const dir = process.argv[2] || "dist-home";
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}/home.json`, JSON.stringify(home));
  console.log(home.sections.map((s) => `${s.id}:${s.rows.reduce((n, r) => n + r.items.length, 0)}`).join(" "));
}
