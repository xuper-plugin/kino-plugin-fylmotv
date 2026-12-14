// PressPlay (vidora). Ported from FYLMOTV's ev2/fv2 (no crypto: the key is just the x-player-key header).
//   GET <api>/movie/<tmdb>?source=<s>  |  <api>/tv/<tmdb>/<s>/<e>?source=<s>   (header x-player-key + Referer)
// JSON: { sources:[{url}] } -> sources[0].url per provider; up to 3 providers, HTTP 429 stops the loop.
const API = "https://cdn.vidspark.to/api/vidora/v1";
const REFERER = "https://cdn.vidspark.to/";
const KEY = "f3b72e73c80c9a996574379798703796a1936efa3516a7105cb0e43048b46b5a";
const PROVIDERS = ["quasar", "scrapify", "fsonic", "lookmovie"];

export const id = "pressplay";
export const name = "PressPlay";
export const kinds = ["movie", "episode"];

export async function resolve(p) {
  try {
    if (!kinds.includes(p.kind)) return null;
    const path = p.kind === "movie" ? `movie/${p.id}` : `tv/${p.id}/${p.season}/${p.episode}`;
    const headers = { Referer: REFERER, "x-player-key": KEY };
    const urls = [];
    for (const src of PROVIDERS) {
      if (urls.length >= 3) break;
      const r = await kino.fetch(`${API}/${path}?source=${src}`, { headers, timeoutMs: 8000, maxBytes: 262144 });
      if (r.status === 429) break;
      if (!r.ok) continue;
      let u;
      try { u = r.json()?.sources?.[0]?.url; } catch { continue; }
      if (typeof u === "string" && /^http/i.test(u) && !urls.includes(u)) urls.push(u);
    }
    if (!urls.length) return null;
    const s = { url: urls[0], label: name, headers: { Referer: REFERER } };
    if (urls.length > 1) s.alternatives = urls.slice(1).map((url) => ({ url, headers: s.headers }));
    return s;
  } catch { return null; }
}
