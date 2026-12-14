// Server1 (ridomovie). Ported from FYLMOTV's catalog-runtime (class pc3, provider "server1").
// Flow: TMDB title -> GET <site>/api/search?q=<title>&page=1&lang=en&limit=20 (JSON data[]: published, same
// type, title/original_title match, year +-2) -> page <site>/<type>/<slug> (episode: the href season-S/episode-E
// of that page) -> data-embed / data-server-embed URLs on the closeload host -> embed fetched with
// Referer=embedReferer; its player is served with Referer=playReferer. The original unpacks the closeload
// player in native code; here a plain file:"..." is taken, else the embed goes to the resolver / capture door.
import { viaResolver } from "../door.js";

const SITE = "https://ridomovie.to";
const EMBED_REFERER = "https://ridomovies.su/";
const PLAY_REFERER = "https://closeload.top/";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
const SITE_HEADERS = { "User-Agent": UA, Platform: "android", Referer: SITE + "/" };
const MAX_EMBEDS = 4;

export const id = "server1";
export const name = "Server1";
export const kinds = ["movie", "episode"];

const norm = (s) => String(s || "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const hostOf = (u) => { try { return new URL(u).hostname; } catch { return ""; } };

async function getText(url, headers, maxBytes) {
  try {
    const r = await kino.fetch(url, { headers, timeoutMs: 12000, maxBytes });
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

// Best published entry of the wanted type (score as pc3: exact 100, contains 50, +20 same year).
async function findEntry(type, title, year) {
  const q = encodeURIComponent(title).replace(/\+/g, "%20");
  const txt = await getText(`${SITE}/api/search?q=${q}&page=1&lang=en&limit=20`, SITE_HEADERS, 64000);
  if (!txt) return null;
  let data;
  try { data = JSON.parse(txt).data; } catch { return null; }
  const want = norm(title);
  if (!Array.isArray(data) || !want) return null;
  let best = null, bestScore = 0;
  for (const d of data) {
    if (!d || d.status !== "published" || d.type !== type) continue;
    const t = norm(d.title), o = norm(d.original_title);
    const near = (a) => want.length >= 4 && a && (a.includes(want) || want.includes(a));
    let score = want === t || want === o ? 100 : near(t) || near(o) ? 50 : 0;
    const y = Number(String(d.release_date || "").slice(0, 4)) || null;
    if (year && y && Math.abs(y - year) > 2) continue;
    if (score > 0 && score < 100 && year && y && Math.abs(y - year) > 1) continue;
    if (score > 0 && year && y === year) score += 20;
    if (score > bestScore) { bestScore = score; best = d; }
  }
  return bestScore >= 50 ? best : null;
}

async function pageHtml(type, entry, p) {
  const slugs = [...new Set([entry.slug, entry.slug_en].filter((s) => typeof s === "string" && s))];
  for (const slug of slugs) {
    const base = `${SITE}/${type}/${slug}`;
    const html = await getText(base, SITE_HEADERS, 524288);
    if (!html) continue;
    if (p.kind === "movie") { if (html.includes("data-embed")) return html; continue; }
    let href = null;
    for (const m of html.matchAll(/href\s*=\s*["']([^"']*season-(\d+)\/episode-(\d+)[^"']*)["']/g)) {
      if (Number(m[2]) === p.season && Number(m[3]) === p.episode) { href = m[1].trim(); break; }
    }
    let url;
    try { url = href ? new URL(href, base + "/").toString() : `${base}/season-${p.season}/episode-${p.episode}`; } catch { continue; }
    const ep = await getText(url, SITE_HEADERS, 524288);
    if (ep && ep.includes("data-embed")) return ep;
  }
  return null;
}

function embedsOf(html) {
  const want = hostOf(PLAY_REFERER);
  const out = [];
  for (const m of html.matchAll(/data-(?:server-)?embed\s*=\s*(["'])(.*?)\1/g)) {
    const u = m[2].trim();
    const h = hostOf(u);
    if (h && (h === want || h.endsWith("." + want)) && !out.includes(u)) out.push(u);
  }
  return out.slice(0, MAX_EMBEDS);
}

async function streamOf(embedUrl) {
  const page = await getText(embedUrl, { "User-Agent": UA, Referer: EMBED_REFERER }, 262144);
  const m = page && /file:\s*"(https?:\/\/[^"]+)/.exec(page);
  if (m) return { url: m[1], mime: /\.m3u8(\?|$)/i.test(m[1]) ? "application/x-mpegURL" : "video/mp4", label: name, headers: { Referer: PLAY_REFERER } };
  return viaResolver(embedUrl, { referer: EMBED_REFERER, label: name });
}

export async function resolve(p) {
  try {
    if (!p || !kinds.includes(p.kind)) return null;
    const meta = await titleOf(p);
    if (!meta) return null;
    const type = p.kind === "movie" ? "movie" : "tv";
    const entry = await findEntry(type, meta.title, meta.year);
    if (!entry) return null;
    const html = await pageHtml(type, entry, p);
    if (!html) return null;
    for (const embedUrl of embedsOf(html)) {
      const s = await streamOf(embedUrl);
      if (s && s.url) return s;
    }
  } catch { /* never throws */ }
  return null;
}
