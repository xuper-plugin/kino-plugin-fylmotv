// Dexter. Reversed from FYLMOTV's classes yj0 (dispatcher), xj0 (per-server) and zj0 (server list).
//   GET <base>/api/s/<n>/movie/<tmdb>?v=3  |  /api/s/<n>/tv/<tmdb>/<s>/<e>?v=3   for n in 21,1,2,3,4,5
// A server answers 2xx with a body containing "#EXTM3U" (the master playlist itself, served at that URL).
// First server (list order) with a master wins; best RESOLUTION=WxH (w>=3800 -> 2160; w>=1900 -> max(1080,h))
// must be >=1080 and the URL must probe OK (d24.p) with Referer/Origin/UA.
const SITE = "https://dexter.pw";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const HEADERS = { Referer: SITE + "/", Origin: SITE, "User-Agent": UA };
const SERVERS = [21, 1, 2, 3, 4, 5];

export const id = "dexter";
export const name = "Dexter";
export const kinds = ["movie", "episode"];

const quality = (m3u8) => {
  let best = null;
  for (const m of m3u8.matchAll(/RESOLUTION=(\d+)x(\d+)/g)) {
    const w = +m[1];
    const q = w >= 3800 ? 2160 : w >= 1900 ? Math.max(1080, +m[2]) : +m[2];
    if (best === null || q > best) best = q;
  }
  return best;
};

async function server(n, p) {
  const tail = p.kind === "movie" ? `movie/${p.id}` : `tv/${p.id}/${p.season}/${p.episode}`;
  const url = `${SITE}/api/s/${n}/${tail}?v=3`;
  try {
    const r = await kino.fetch(url, { headers: HEADERS, timeoutMs: 12000, maxBytes: 65536 });
    if (!r.ok || r.status < 200 || r.status >= 300) return null;
    const text = await r.text();
    return text.includes("#EXTM3U") ? { url, text } : null;
  } catch { return null; }
}

export async function resolve(p) {
  try {
    if (!p || !kinds.includes(p.kind)) return null;
    const found = (await Promise.all(SERVERS.map((n) => server(n, p)))).find(Boolean);
    if (!found) return null;
    const q = quality(found.text);
    if (q === null || q < 1080) return null;
    const probe = await kino.fetch(found.url, { headers: HEADERS, timeoutMs: 12000, maxBytes: 4096 });
    if (!probe.ok) return null;
    return { url: found.url, mime: "application/x-mpegURL", label: `${name} ${q}p`, headers: HEADERS };
  } catch { return null; }
}
