// Turns a kino-plugin-latino HTTP scraper (its `list(title, { req })`) into a fylmotv VOD source. The scraper finds
// hoster embeds for a title; each embed goes through the shared resolver (../door.js). TMDB gives the names/year the
// scrapers search by. Never throws: any failure is "no stream" (null).
import { makeRequester } from "./util/http.js";
import { viaResolver } from "../door.js";
import { tmdbDetails } from "../tmdb.js";

// Per-scraper request allowance for one resolve (same ballpark as latino's resolver.js).
const BUDGET = 12;
const DEADLINE_MS = 8000;
const CONCURRENCY = 4;
// Most embeds we hand to the resolver per resolve: the first that plays is the pick, the rest are alternatives.
const MAX_EMBEDS = 6;

/** TMDB details for a parsed ref -> the `title` latino scrapers expect, or null when TMDB knows nothing to search by. */
async function titleFor(parsed) {
  const tv = parsed.kind === "episode";
  const d = await tmdbDetails((tv ? "s:" : "m:") + parsed.id);
  const esMX = d.title || d.originalTitle || "";
  const original = d.originalTitle || esMX;
  if (!esMX && !d.imdb_id) return null;
  return {
    kind: tv ? "tv" : "movie", // the scrapers test `kind === "tv"`, so an episode is "tv" here
    year: d.year || null,
    lastYear: null,
    imdbId: d.imdb_id || null,
    titles: { esMX, esES: esMX, en: original, original },
    season: tv ? parsed.season : null,
    episode: tv ? parsed.episode : null,
  };
}

/** A latino scraper module -> a fylmotv VOD source. */
export function scraperSource(mod) {
  return {
    id: mod.id,
    name: mod.name,
    kinds: ["movie", "episode"],
    async resolve(parsed) {
      if (!parsed || (parsed.kind !== "movie" && parsed.kind !== "episode")) return null;
      try {
        const title = await titleFor(parsed);
        if (!title) return null;
        const req = makeRequester(kino, { budget: BUDGET, deadline: Date.now() + DEADLINE_MS, concurrency: CONCURRENCY, maxMs: mod.REQUEST_MS || 8000 });
        const embeds = await mod.list(title, { kino, req });
        const referer = mod.ORIGIN ? String(mod.ORIGIN).replace(/\/+$/, "") + "/" : undefined;
        const streams = [];
        const seen = new Set();
        for (const e of Array.isArray(embeds) ? embeds : []) {
          const url = e && e.embedUrl;
          if (typeof url !== "string" || seen.has(url)) continue;
          seen.add(url);
          if (seen.size > MAX_EMBEDS) break;
          const s = await viaResolver(url, { referer, label: mod.name });
          if (s && s.url) streams.push(s);
        }
        if (!streams.length) return null;
        const [best, ...rest] = streams;
        const alternatives = rest.map((s) => ({ url: s.url, ...(s.headers ? { headers: s.headers } : {}) }));
        return { ...best, ...(alternatives.length ? { alternatives } : {}) };
      } catch {
        return null;
      }
    },
  };
}
