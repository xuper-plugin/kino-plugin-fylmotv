// The shell's data: the home's rows (VOD from home.json when the release has it, else TMDB trending + popular; TV and Radio by
// category), loaded by the "homeTick" event (a screen is a pure view: it cannot fetch) and kept in memory.
import { homeRows, liveRows } from "./home.js";
import { ensureHomeFeed } from "./homefeed.js";
import { setFeedSections } from "./shell.js";
import { tmdbBrowse, safeId } from "../vod/tmdb.js";

const TTL = 30 * 60 * 1000;
const POP = [["popularMovies", "pop-movies", "Películas populares", "Popular movies", "browse:movies"], ["popularSeries", "pop-series", "Series populares", "Popular series", "browse:series"]];
// feed section id -> shell section id; the rest keep their own id and show up in the nav
const BASE = { inicio: "home", peliculas: "movies", series: "series" };
const EXTRA_ICON = { animacion: "movie", anime: "tv", kzone: "tv", minidramas: "tv", selecciones: "movie", "4k": "hd" };
let cache = null;

/** The loaded data (`{ at, rows }`), even stale; null before the first load. */
export const readData = () => cache;
/** Whether there is nothing loaded, or it is older than the TTL. */
export const isStale = () => !cache || Date.now() - cache.at > TTL;
/** Forgets the data (tests start clean). */
export const clearData = () => { cache = null; setFeedSections([]); };

const card = (it) => ({ id: safeId(it.ref), ref: it.ref, title: it.title, kind: String(it.ref).startsWith("s:") ? "series" : "movie", poster: it.poster, year: it.year });

/** The rows (tagged with their shell section in `sec`) and the extra nav sections of a home.json. */
export function feedRows(feed) {
  const rows = [], extra = [];
  for (const s of feed.sections || []) {
    const sec = BASE[s.id] || s.id;
    const mine = (s.rows || []).map((r) => ({ id: `${sec}:${r.id}`, sec, title: r.title, titleEn: r.titleEn || r.title, items: (r.items || []).filter((i) => i && i.ref).map(card), ...(s.id === "selecciones" ? { tiles: true } : {}) })).filter((r) => r.items.length);
    if (!mine.length) continue;
    rows.push(...mine);
    if (!BASE[s.id]) extra.push({ id: sec, icon: EXTRA_ICON[sec] || "movie", es: s.title || sec, en: s.titleEn || s.title || sec });
  }
  return { rows, extra };
}

/** Loads the rows; throws when nothing came, so the screen shows its Retry banner. */
export async function loadData() {
  const feed = await ensureHomeFeed();
  const fr = feed ? feedRows(feed) : null;
  if (fr && fr.rows.length) {
    const live = await liveRows().catch(() => []);
    const rows = [...fr.rows, ...live.filter((r) => r.items.length)];
    setFeedSections(fr.extra);
    cache = { at: Date.now(), rows };
    return cache;
  }
  const [rows, pops] = await Promise.all([homeRows(), Promise.allSettled(POP.map(([s]) => tmdbBrowse(s)))]);
  const extra = pops.flatMap((r, i) => r.status === "fulfilled" && r.value.items.length
    ? [{ id: POP[i][1], title: POP[i][2], titleEn: POP[i][3], ref: POP[i][4], items: r.value.items.slice(0, 30) }] : []);
  if (!rows.length) throw new Error("no rows");
  setFeedSections([]);
  cache = { at: Date.now(), rows: [...rows, ...extra] };
  return cache;
}
