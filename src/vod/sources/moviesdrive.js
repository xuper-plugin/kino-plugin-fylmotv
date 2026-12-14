// MoviesDrive. Ported from FYLMOTV's catalog-runtime (class ky). Flow: TMDB title (en-US) -> <base>/search.php?q=
// (JSON "hits") -> pick the post whose title matches (movie: year +-1; series: "season N[ M]" range) -> post page
// lists /archive/<n> links with a quality in their text -> each archive page holds a hubcloud /drive/ link
// (episode: the first one after "EP<n>") -> hubcloud goes to the resolver.
import { viaResolver } from "../door.js";

const SITE = "https://new4.moviesdrive.beer";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const MAX_ARCHIVES = 4;

export const id = "moviesdrive";
export const name = "MoviesDrive";
export const kinds = ["movie", "episode"];

const decode = (s) => String(s).replace(/&amp;/g, "&").replace(/&#0?39;/g, "'").replace(/&quot;/g, '"').replace(/&#8211;|&ndash;/g, "-").replace(/&#8217;/g, "'");
const norm = (s) => String(s).normalize("NFD").replace(/\p{M}+/gu, "").toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, " ").trim();

async function getText(url, headers, maxBytes) {
  try {
    const r = await kino.fetch(url, { headers, timeoutMs: 12000, maxBytes });
    return r && r.ok ? await r.text() : null;
  } catch { return null; }
}

async function titleOf(p) {
  try {
    const j = await kino.tmdb(`${p.kind === "movie" ? "movie" : "tv"}/${p.id}`, { language: "en-US" });
    if (!j) return null;
    const title = j.title || j.name;
    if (!title) return null;
    return { title, year: Number(String(j.release_date || "").slice(0, 4)) || null };
  } catch { return null; }
}

async function findPost(p, title, year) {
  const q = encodeURIComponent(title).replace(/\+/g, "%20");
  const txt = await getText(`${SITE}/search.php?q=${q}&page=1`, { "User-Agent": UA, Accept: "application/json", Referer: `${SITE}/search.html?q=${q}` }, 400000);
  if (!txt) return null;
  let hits;
  try { hits = JSON.parse(txt.slice(Math.max(0, txt.indexOf("{")))).hits; } catch { return null; }
  const want = norm(title);
  if (!Array.isArray(hits) || !want) return null;
  for (const h of hits) {
    const d = (h && (h.document || h)) || {};
    const link = String(d.permalink || "");
    if (!link.startsWith("/")) continue;
    const t = norm(decode(String(d.post_title || "")));
    if (!t.includes(want)) continue;
    if (p.kind === "movie") {
      if (t.includes("season")) continue;
      if (year && ![year - 1, year, year + 1].some((y) => t.includes(String(y)))) continue;
      return link;
    }
    const m = /season (\d+)(?: (\d{1,2}))?(?: |$)/.exec(t);
    if (!m) continue;
    const a = Number(m[1]), b = m[2] ? Number(m[2]) : a;
    if (Math.min(a, b) <= p.season && p.season <= Math.max(a, b)) return link;
  }
  return null;
}

const quality = (t) => (/2160|\b4K\b/i.test(t) ? 2160 : t.includes("1080") ? 1080 : !t.includes("720") && t.includes("480") ? 480 : 720);

function archives(p, html) {
  const page = html.replace(/<script.*?<\/script>|<style.*?<\/style>/gis, " ");
  const all = [];
  let season = null;
  for (const m of page.matchAll(/<a[^>]+href="(https?:\/\/[^"]*\/archive\/\d+\/?)"[^>]*>(.*?)<\/a>|\(Season (\d+)\)/gis)) {
    if (m[3]) { season = Number(m[3]); continue; }
    const text = decode(m[2].replace(/<[^>]+>/g, "")).trim();
    if (!/zip/i.test(text)) all.push({ season, text, url: m[1] });
  }
  const seasoned = all.some((a) => a.season !== null);
  const list = p.kind === "movie" ? all : all.filter((a) => (!seasoned || a.season === p.season) && /episode/i.test(a.text));
  const seen = new Set();
  return list.map((a) => ({ q: quality(a.text), url: a.url })).filter((a) => !seen.has(a.url) && seen.add(a.url))
    .sort((x, y) => y.q - x.q).slice(0, MAX_ARCHIVES);
}

function hubcloudOf(p, html) {
  const re = /https?:\/\/hubcloud\.[a-z]+\/drive\/[A-Za-z0-9_-]+/g;
  if (p.kind === "movie") return (re.exec(html) || [])[0] || null;
  const ep = new RegExp(`\\bEP\\s*0*${Number(p.episode)}\\b`, "i").exec(html);
  if (!ep) return null;
  re.lastIndex = ep.index;
  return (re.exec(html) || [])[0] || null;
}

export async function resolve(p) {
  try {
    if (!p || !kinds.includes(p.kind)) return null;
    const meta = await titleOf(p);
    if (!meta) return null;
    const link = await findPost(p, meta.title, meta.year);
    if (!link) return null;
    const html = await getText(SITE + link, { "User-Agent": UA, Referer: SITE + "/" }, 800000);
    if (!html) return null;
    for (const a of archives(p, html)) {
      const ah = await getText(a.url, { "User-Agent": UA }, 600000);
      const hub = ah && hubcloudOf(p, ah);
      if (!hub) continue;
      const s = await viaResolver(hub, { referer: SITE + "/", label: name });
      if (s && s.url) return s;
    }
  } catch { /* never throws */ }
  return null;
}
