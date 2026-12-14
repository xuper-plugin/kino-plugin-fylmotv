// 4KHDHub. Ported from FYLMOTV's catalog-runtime (class b31, worker a31, helper models y21). Flow: TMDB title (en-US)
// -> <site>/?s=<title> (movie-card list; same type + exact normalized title, year +-1) -> post page: "Download HubCloud"
// items (movie: after "Download Links"; episode: the one whose title has SxxExx) -> keep non-zip, prefer 2160p else 1080p,
// non-DV first then smallest GB, top 3 -> each link is a redirect page (s('o',..) = base64 twice, rot13, base64 JSON "o",
// base64) that yields the hubcloud URL -> resolver. The hubcloud extractor (b31.f) lives in the resolver, not here.
// Skipped: the device-specific DTS/TrueHD audio filter (b31.l).
import { viaResolver } from "../door.js";

const SITE = "https://4khdhub.one";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const HEADERS = { "User-Agent": UA, "Accept-Language": "en-US,en;q=0.9" };
const MAX_LINKS = 3;

export const id = "fourk";
export const name = "4KHDHub";
export const kinds = ["movie", "episode"];

const decode = (s) => String(s).replace(/&amp;/g, "&").replace(/&#039;/g, "'").replace(/&#39;/g, "'").replace(/&quot;/g, '"');
const norm = (s) => decode(s).normalize("NFD").replace(/\p{M}+/gu, "").toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, " ").trim();
// No Buffer in Kino's QuickJS: atob + TextDecoder (both provided) decode base64 to UTF-8.
const b64 = (s) => new TextDecoder().decode(Uint8Array.from(atob(String(s).trim()), (c) => c.charCodeAt(0)));
const rot13 = (s) => s.replace(/[a-z]/gi, (c) => { const b = c <= "Z" ? 65 : 97; return String.fromCharCode(((c.charCodeAt(0) - b + 13) % 26) + b); });

async function getText(url) {
  try {
    const r = await kino.fetch(url, { headers: HEADERS, timeoutMs: 12000, maxBytes: 1500000 });
    return r && r.ok ? await r.text() : null;
  } catch { return null; }
}

async function titleOf(p) {
  try {
    const j = await kino.tmdb(`${p.kind === "movie" ? "movie" : "tv"}/${p.id}`, { language: "en-US" });
    const title = j && (j.title || j.name);
    if (!title) return null;
    return { title, year: Number(String(j.release_date || j.first_air_date || "").slice(0, 4)) || null };
  } catch { return null; }
}

async function findPost(p, title, year) {
  const html = await getText(`${SITE}/?s=${encodeURIComponent(title)}`);
  if (!html) return null;
  const want = norm(title);
  const type = p.kind === "movie" ? "movie" : "series";
  const re = /<a href="(\/[^"]+-(movie|series)-\d+\/)"[^>]*class="movie-card".*?movie-card-title">(.*?)<\/h3>\s*<p class="movie-card-meta">\s*(\d{4})?/gis;
  for (const m of html.matchAll(re)) {
    if (m[2] !== type || norm(m[3]) !== want) continue;
    const y = m[4] ? Number(m[4]) : null;
    if (!year || y === null || Math.abs(y - year) <= 1) return m[1];
  }
  return null;
}

// -> [{ title, url, gb }]
function items(p, html) {
  const out = [];
  if (p.kind === "movie") {
    const i = html.indexOf("Download Links");
    for (const chunk of html.slice(Math.max(i, 0)).split("download-item").slice(1)) {
      const t = /file-title">\s*(.*?)\s*<\/div>/is.exec(chunk);
      const h = /href="(https?:\/\/[^"]+)"[^>]*>\s*<span[^>]*>\s*Download HubCloud/is.exec(chunk);
      if (!t || !h) continue;
      const g = /([\d.]+)\s*GB/.exec(chunk);
      out.push({ title: t[1].trim(), url: h[1], gb: g && Number.isFinite(Number(g[1])) ? Number(g[1]) : 99 });
    }
    return out;
  }
  const se = new RegExp(`S0*${Number(p.season)}\\s*E0*${Number(p.episode)}\\b`, "i");
  const re = /episode-file-title">\s*(.*?)\s*<\/div>.*?badge-size">([\d.]+)\s*GB.*?href="(https?:\/\/[^"]+)"[^>]*>\s*(?:<span[^>]*>\s*)?Download HubCloud/gis;
  for (const m of html.matchAll(re)) {
    const t = m[1].trim();
    if (se.test(t.replace(/\./g, " "))) out.push({ title: t, url: m[3], gb: Number(m[2]) || 99 });
  }
  return out;
}

function pick(list) {
  const ok = list.filter((x) => !/\.zip/i.test(x.title));
  const has = (q) => ok.filter((x) => x.title.toLowerCase().includes(q));
  const best = has("2160p").length ? has("2160p") : has("1080p");
  const dv = (x) => /\.DV\.| DV |DOVI/i.test(x.title.toUpperCase()) ? 1 : 0;
  return best.sort((a, b) => dv(a) - dv(b) || a.gb - b.gb).slice(0, MAX_LINKS);
}

// Redirect page -> hubcloud URL (b31.k).
async function unwrap(url) {
  const html = await getText(url);
  const m = html && /s\('o','([^']+)'/.exec(html);
  if (!m) return null;
  const o = JSON.parse(b64(rot13(b64(b64(m[1]))))).o;
  const u = b64(o);
  return /^http/.test(u) ? u : null;
}

export async function resolve(p) {
  try {
    if (!p || !kinds.includes(p.kind)) return null;
    if (p.kind === "episode" && (!p.season || !p.episode)) return null;
    const meta = await titleOf(p);
    if (!meta) return null;
    const path = await findPost(p, meta.title, meta.year);
    if (!path) return null;
    const html = await getText(SITE + path);
    if (!html) return null;
    for (const it of pick(items(p, html))) {
      let hub = null;
      try { hub = await unwrap(it.url); } catch { /* next */ }
      if (!hub) continue;
      const q = /2160|\b4k\b/i.test(it.title) ? " 2160p" : /1080/.test(it.title) ? " 1080p" : "";
      const s = await viaResolver(hub, { referer: SITE + "/", label: name + q });
      if (s && s.url) return s;
    }
  } catch { /* never throws */ }
  return null;
}
