// Vidout. Ported from FYLMOTV's catalog-runtime (class f72, case 1).
//   GET <base>/movie/<tmdb>  |  <base>/tv/<tmdb>/<s>/<e>   -> JSON { url } (a direct/HLS stream)
const SITE = "https://api.eclq-404.workers.dev";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const HEADERS = { Referer: SITE + "/", "User-Agent": UA };

export const id = "vidout";
export const name = "Vidout";
export const kinds = ["movie", "episode"];

export async function resolve(p) {
  try {
    if (!kinds.includes(p.kind)) return null;
    const path = p.kind === "movie" ? `movie/${p.id}` : `tv/${p.id}/${p.season}/${p.episode}`;
    const r = await kino.fetch(`${SITE}/${path}`, { headers: HEADERS, timeoutMs: 12000, maxBytes: 262144 });
    if (!r.ok) return null;
    const j = r.json();
    const url = j && typeof j.url === "string" ? j.url : "";
    if (!/^http/i.test(url)) return null;
    if (/m3u8|master/i.test(url)) {
      const m = await kino.fetch(url, { headers: HEADERS, timeoutMs: 12000, maxBytes: 65536 });
      if (!m.ok || !m.text().trim().startsWith("#EXTM3U")) return null;
    }
    return { url, label: name, headers: HEADERS };
  } catch { return null; }
}
