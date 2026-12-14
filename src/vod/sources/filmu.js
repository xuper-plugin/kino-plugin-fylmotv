// Filmu. Ported from FYLMOTV's catalog-runtime (class f72, case 0).
//   movie:  GET <base>/api/singularity-movie?id=<tmdb>
//   series: GET <base>/api/singularity-tv?tmdb=<tmdb>&s=<s>&e=<e>
// JSON: { _base, sources:[{url,quality}] } or a single url / multilingual_url / m3u8_path. Relative urls are
// joined to _base, hosts rousav.tech / movy.lol are dropped, up to 3 distinct streams (first one wins).
const SITE = "https://embed.filmu.in";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const BLOCKED = ["rousav.tech", "movy.lol"];

export const id = "filmu";
export const name = "Filmu";
export const kinds = ["movie", "episode"];

const join = (base, u) => (/^http/i.test(u) || !base) ? u : base.replace(/\/+$/, "") + "/" + u.replace(/^\/+/, "");
const isHls = (u) => /m3u8|master/i.test(u);

async function playable(url, headers) {
  if (!isHls(url)) return true;
  try {
    const r = await kino.fetch(url, { headers, timeoutMs: 12000, maxBytes: 65536 });
    return !!r.ok && r.text().trim().startsWith("#EXTM3U");
  } catch { return false; }
}

export async function resolve(p) {
  try {
    if (!kinds.includes(p.kind)) return null;
    const movie = p.kind === "movie";
    const headers = { Referer: movie ? `${SITE}/movie/${p.id}` : `${SITE}/tv/${p.id}/${p.season}/${p.episode}`, "User-Agent": UA };
    const api = movie ? `${SITE}/api/singularity-movie?id=${p.id}` : `${SITE}/api/singularity-tv?tmdb=${p.id}&s=${p.season}&e=${p.episode}`;
    const r = await kino.fetch(api, { headers, timeoutMs: 12000, maxBytes: 262144 });
    if (!r.ok) return null;
    const j = r.json();
    if (!j || typeof j !== "object") return null;
    const base = typeof j._base === "string" ? j._base : "";
    const urls = [];
    for (const s of Array.isArray(j.sources) ? j.sources : []) {
      const u = join(base, (s && typeof s.url === "string") ? s.url : "");
      if (/^http/i.test(u)) urls.push(u);
    }
    if (!urls.length) {
      let u = typeof j.url === "string" ? j.url : "";
      if (!u && j.multilingual) u = typeof j.multilingual_url === "string" ? j.multilingual_url : "";
      if (!/^http/i.test(u)) u = typeof j.m3u8_path === "string" && j.m3u8_path ? join(base, j.m3u8_path) : "";
      if (/^http/i.test(u)) urls.push(u);
    }
    const uniq = [...new Set(urls.filter((u) => !BLOCKED.some((b) => u.includes(b))))].slice(0, 3);
    const ok = [];
    for (const u of uniq) if (await playable(u, headers)) ok.push(u);
    if (!ok.length) return null;
    const s = { url: ok[0], label: name, headers };
    if (ok.length > 1) s.alternatives = ok.slice(1).map((url) => ({ url, headers }));
    return s;
  } catch { return null; }
}
