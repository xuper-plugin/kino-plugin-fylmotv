// Vidly. Reversed from FYLMOTV's class n74 (b()).
//   movie:  GET <base>/movie/<tmdb>
//   series: GET <base>/tv/<tmdb>/<s>/<e>
// (headers: UA, Origin=<base>, Referer=<base>/). The HTML holds <link rel="preload" href="X" as="fetch">;
// X (with &amp; -> &, must start with http) is the playlist/stream. It is played with Origin=<base>,
// Referer=<page url>. FYLMOTV probes it (d24.p) before accepting it; we do the same with a GET.
const SITE = "https://vidly.pro";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export const id = "vidly";
export const name = "Vidly";
export const kinds = ["movie", "episode"];

export async function resolve(p) {
  try {
    if (!p || !kinds.includes(p.kind)) return null;
    const page = p.kind === "movie" ? `${SITE}/movie/${p.id}` : `${SITE}/tv/${p.id}/${p.season}/${p.episode}`;
    const res = await kino.fetch(page, { headers: { "User-Agent": UA, Origin: SITE, Referer: SITE + "/" }, timeoutMs: 12000, maxBytes: 524288 });
    if (!res.ok || res.status < 200 || res.status >= 300) return null;
    const m = /<link rel="preload" href="([^"]+)" as="fetch"/.exec(await res.text());
    const url = m && m[1].replace(/&amp;/g, "&");
    if (!url || !url.startsWith("http")) return null;
    const headers = { "User-Agent": UA, Origin: SITE, Referer: page };
    const probe = await kino.fetch(url, { headers, timeoutMs: 12000, maxBytes: 4096 });
    if (!probe.ok) return null;
    return { url, label: name, headers, ...(/m3u8|master/i.test(url) ? { mime: "application/x-mpegURL" } : {}) };
  } catch { return null; }
}
