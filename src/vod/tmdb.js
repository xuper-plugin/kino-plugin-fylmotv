// VOD metadata from TMDB (direct API, es-MX). The key is the sealed secret "tmdbKey"; any failure answers empty, never throws.
const API = "https://api.themoviedb.org/3";
const IMG = "https://image.tmdb.org/t/p/";

async function get(path, params = "") {
  try {
    const r = await kino.fetch(`${API}${path}?api_key=${kino.secret("tmdbKey")}&language=es-MX${params}`);
    return r.ok ? r.json() : null;
  } catch { return null; }
}

const img = (p, size) => (p ? IMG + size + p : undefined);
const year = (d) => (d ? Number(String(d).slice(0, 4)) || undefined : undefined);

export const safeId = (s) => String(s).replace(/[^A-Za-z0-9._~-]/g, "-").slice(0, 128);

function card(x, kind) {
  const k = kind || (x.media_type === "tv" ? "s" : "m");
  const ref = `${k}:${x.id}`;
  return { id: safeId(ref), kind: k === "s" ? "series" : "movie", ref, title: x.title || x.name || "", poster: img(x.poster_path, "w342"), year: year(x.release_date || x.first_air_date) };
}

const cards = (j, kind) => ((j && j.results) || []).filter((x) => kind || x.media_type === "movie" || x.media_type === "tv").map((x) => card(x, kind));

export async function tmdbSearch(query) {
  const q = String((query && query.q) || "").trim();
  if (!q) return [];
  const t = query.type;
  const [path, kind] = t === "movie" ? ["/search/movie", "m"] : t === "series" ? ["/search/tv", "s"] : ["/search/multi"];
  return cards(await get(path, `&query=${encodeURIComponent(q)}`), kind);
}

const SECTIONS = { movies: ["/trending/movie/week", "m"], series: ["/trending/tv/week", "s"], popularMovies: ["/movie/popular", "m"], popularSeries: ["/tv/popular", "s"] };

export async function tmdbBrowse(section, cursor) {
  const [path, kind] = SECTIONS[section] || SECTIONS.movies;
  const page = Math.max(1, parseInt(cursor || "1", 10) || 1);
  const j = await get(path, `&page=${page}`);
  if (!j) return { items: [], next: null };
  return { items: cards(j, kind), next: page < (j.total_pages || 0) ? String(page + 1) : null };
}

const parseRef = (ref) => { const m = /^([ms]):(\d+)$/.exec(String(ref || "")); return m ? { kind: m[1], id: m[2] } : null; };

function info(j, kind) {
  return {
    title: j.title || j.name || "",
    originalTitle: j.original_title || j.original_name || undefined,
    overview: j.overview || undefined,
    poster: img(j.poster_path, "w500"),
    backdrop: img(j.backdrop_path, "w1280"),
    genres: (j.genres || []).map((g) => g.name),
    year: year(j.release_date || j.first_air_date),
    imdb_id: (j.external_ids && j.external_ids.imdb_id) || j.imdb_id || undefined,
    ref: `${kind}:${j.id}`,
  };
}

export async function tmdbDetails(ref) {
  const r = parseRef(ref);
  if (!r) return {};
  const j = await get(`/${r.kind === "m" ? "movie" : "tv"}/${r.id}`, "&append_to_response=external_ids");
  return j ? info(j, r.kind) : {};
}

export async function tmdbEpisodes(ref) {
  const r = parseRef(ref);
  if (!r || r.kind !== "s") return { series: {}, episodes: [] };
  const tv = await get(`/tv/${r.id}`, "&append_to_response=external_ids");
  if (!tv) return { series: {}, episodes: [] };
  const episodes = [];
  for (const s of tv.seasons || []) {
    if (!s.season_number) continue; // season 0 = specials
    const j = await get(`/tv/${r.id}/season/${s.season_number}`);
    for (const e of (j && j.episodes) || []) episodes.push({ season: s.season_number, number: e.episode_number, ref: `e:${r.id}:${s.season_number}:${e.episode_number}`, title: e.name || undefined, still: img(e.still_path, "w300") });
  }
  episodes.sort((a, b) => a.season - b.season || a.number - b.number);
  return { series: info(tv, "s"), episodes };
}
