// VOD metadata from TMDB through kino.tmdb (Kino's own key and cache, es-MX); any failure answers empty, never throws.
import { parseRef } from "../ref.js";

const IMG = "https://image.tmdb.org/t/p/";

async function get(path, params) {
  try { return (await kino.tmdb(path, { language: "es-MX", ...params })) || null; } catch { return null; }
}

const img = (p, size) => (p ? IMG + size + p : undefined);
const year = (d) => (d ? Number(String(d).slice(0, 4)) || undefined : undefined);

export const safeId = (s) => String(s).replace(/[^A-Za-z0-9._~-]/g, "-").slice(0, 128);

function card(x, kind) {
  const k = kind || (x.media_type === "tv" ? "s" : "m");
  const ref = `${k}:${x.id}`;
  return { id: safeId(ref), kind: k === "s" ? "series" : "movie", ref, ids: { tmdb: x.id }, title: x.title || x.name || "", poster: img(x.poster_path, "w342"), year: year(x.release_date || x.first_air_date) };
}

const cards = (j, kind) => ((j && j.results) || []).filter((x) => kind || x.media_type === "movie" || x.media_type === "tv").map((x) => card(x, kind));

export async function tmdbSearch(query) {
  const q = String((query && query.q) || "").trim();
  if (!q) return [];
  const t = query.type;
  const [path, kind] = t === "movie" ? ["/search/movie", "m"] : t === "series" ? ["/search/tv", "s"] : ["/search/multi"];
  return cards(await get(path, { query: q }), kind);
}

const SECTIONS = { movies: ["/trending/movie/week", "m"], series: ["/trending/tv/week", "s"], popularMovies: ["/movie/popular", "m"], popularSeries: ["/tv/popular", "s"] };

export async function tmdbBrowse(section, cursor) {
  const [path, kind] = SECTIONS[section] || SECTIONS.movies;
  const page = Math.max(1, parseInt(cursor || "1", 10) || 1);
  const j = await get(path, { page });
  if (!j) return { items: [], next: null };
  return { items: cards(j, kind), next: page < (j.total_pages || 0) ? String(page + 1) : null };
}

/** A franchise: `col:<id>` -> the collection's parts by date; `qf:<query>` -> a movie search. Never throws. */
export async function tmdbFranchise(kind, id) {
  if (kind === "qf") return { items: cards(await get("/search/movie", { query: id }), "m"), next: null };
  const j = await get("/collection/" + encodeURIComponent(id));
  const parts = ((j && j.parts) || []).slice().sort((a, b) => String(a.release_date || "9").localeCompare(String(b.release_date || "9")));
  return { items: parts.map((x) => card(x, "m")), next: null };
}

const tmdbRef = (ref) => { const r = parseRef(ref); return r && (r.kind === "m" || r.kind === "s") && /^\d+$/.test(r.id) ? r : null; };
const IMDB = /^tt\d{5,10}$/;

function info(j, kind) {
  const imdb = (j.external_ids && j.external_ids.imdb_id) || j.imdb_id || undefined;
  return {
    ids: { tmdb: j.id, ...(IMDB.test(imdb) ? { imdb } : {}) },
    title: j.title || j.name || "",
    originalTitle: j.original_title || j.original_name || undefined,
    overview: j.overview || undefined,
    poster: img(j.poster_path, "w500"),
    backdrop: img(j.backdrop_path, "w1280"),
    genres: (j.genres || []).map((g) => g.name),
    year: year(j.release_date || j.first_air_date),
    imdb_id: imdb,
    ref: `${kind}:${j.id}`,
  };
}

export async function tmdbDetails(ref) {
  const r = tmdbRef(ref);
  if (!r) return {};
  const j = await get(`/${r.kind === "m" ? "movie" : "tv"}/${r.id}`, { append_to_response: "external_ids" });
  return j ? info(j, r.kind) : {};
}

export async function tmdbEpisodes(ref) {
  const r = tmdbRef(ref);
  if (!r || r.kind !== "s") return { series: {}, episodes: [] };
  const tv = await get(`/tv/${r.id}`, { append_to_response: "external_ids" });
  if (!tv) return { series: {}, episodes: [] };
  const nums = (tv.seasons || []).map((s) => s.season_number).filter(Boolean); // season 0 = specials
  const seasons = new Array(nums.length);
  let next = 0;
  const worker = async () => { for (let i; (i = next++) < nums.length;) seasons[i] = await get(`/tv/${r.id}/season/${nums[i]}`); };
  await Promise.all(Array.from({ length: Math.min(6, nums.length) }, worker));
  const episodes = [];
  for (const [k, j] of seasons.entries()) {
    const sn = nums[k];
    for (const e of (j && j.episodes) || []) episodes.push({ season: sn, number: e.episode_number, ref: `e:${r.id}:${sn}:${e.episode_number}`, title: e.name || undefined, still: img(e.still_path, "w300") });
  }
  episodes.sort((a, b) => a.season - b.season || a.number - b.number);
  return { series: info(tv, "s"), episodes };
}
