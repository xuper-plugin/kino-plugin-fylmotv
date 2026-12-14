// 4khdhub scraper: portada/búsqueda, detalle (copias o episodios) y resolución vía kino-resolver. Sin DOM: regex.
const DOMAINS_URL = "https://raw.githubusercontent.com/phisher98/TVVVV/refs/heads/main/domains.json";
const FALLBACK = "https://4khdhub.one";
const HUBCLOUD = /(^|\/\/|\.)hubcloud\.[a-z]+\/drive\/[A-Za-z0-9_-]+/;
const UA = { "User-Agent": "Mozilla/5.0" };
const MAX = 40;

let dom = null; // { base, at }

const decode = (s) => String(s || "").replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const strip = (s) => decode(String(s || "").replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();

async function get(url, timeoutMs = 8000) {
  const r = await kino.fetch(url, { headers: UA, timeoutMs });
  if (!r || !r.ok) throw new Error("4k http " + (r && r.status));
  return String(await r.text());
}

async function base() {
  if (dom && Date.now() - dom.at < 3600e3) return dom.base;
  let b = FALLBACK;
  try {
    const r = await kino.fetch(DOMAINS_URL, { timeoutMs: 8000 });
    const v = r && r.ok ? String((await r.json())["4khdhub"] || "") : "";
    if (/^https?:\/\/[^/\s]+/.test(v)) b = v.replace(/\/+$/, "");
  } catch { /* fallback */ }
  dom = { base: b, at: Date.now() };
  return b;
}

const kindOf = (u) => (/-series-\d+\/?$/.test(u) ? "s" : "m");

/** Page [page] (1 on) of the latest, or of a search: `{ items, more }`, `more` when the site links a next page. */
export async function fourkList(query, page = 1) {
  const b = await base();
  const q = String(query || "").trim();
  const at = page > 1 ? `${b}/page/${Math.trunc(page)}/` : `${b}/`;
  const html = await get(q ? `${at}?s=${encodeURIComponent(q)}` : at);
  const items = [];
  for (const [, href, chunk] of html.matchAll(/<a href="([^"]+)" class="movie-card"[^>]*>([\s\S]*?)<\/a>/g)) {
    const title = /movie-card-title">([^<]*)</.exec(chunk)?.[1];
    if (!title) continue;
    const year = +(/movie-card-meta">\s*(\d{4})/.exec(chunk)?.[1] || 0) || null;
    items.push({
      id: href.replace(/^\/|\/$/g, ""), title: decode(title).trim(), year,
      poster: /<img[^>]*src="([^"]+)"/.exec(chunk)?.[1] || "", url: b + href, kind: kindOf(href),
    });
    if (items.length >= MAX) break;
  }
  return { items, more: /pagination-next/.test(html) };
}

/** [prev] then [items] not already in it (a site page can repeat a title), at most [cap]. */
export function mergeFourk(prev, items, cap) {
  const seen = new Set(prev.map((i) => i.url));
  return [...prev, ...items.filter((i) => !seen.has(i.url) && seen.add(i.url))].slice(0, cap);
}

const res = (s) => (/(\d{3,4})p/.exec(s) || [])[0] || "";
const hdr = (s) => (/\bDV\b|Dolby ?Vision/i.test(s) ? "DV " : "") + (/HDR/i.test(s) ? "HDR" : /SDR/i.test(s) ? "SDR" : "");
const join = (...p) => p.map((x) => String(x).trim()).filter(Boolean).join(" · ");
const hubcloudHref = (s) => /href="([^"]+)"[^>]*>\s*(?:<span[^>]*>)?\s*Download HubCloud/i.exec(s)?.[1] || "";

export async function fourkDetail(url) {
  const html = await get(url);
  const kind = kindOf(url);
  const title = decode(strip(/<h1[^>]*class="page-title"[^>]*>([\s\S]*?)<\/h1>/.exec(html)?.[1] || /<title>([^<]*)</.exec(html)?.[1] || "").replace(/ - 4K-HDHub$/, ""));
  const poster = decode(/property="og:image" content="([^"]+)"/.exec(html)?.[1] || "");
  const items = [];
  if (kind === "m") {
    for (const c of html.split('class="download-item').slice(1)) {
      const link = hubcloudHref(c);
      if (!link) continue;
      const head = strip(/class="flex-1[^>]*>([\s\S]*?)<\/div>/.exec(c)?.[1] || "");
      const size = /(\d+(?:\.\d+)? ?[GM]B)/.exec(head)?.[1] || "";
      items.push({ ref: "4k:" + decode(link), label: join(res(head), hdr(head), size) || head.slice(0, 60) });
    }
  } else {
    // shortcut: only the "Individual Episodes" block (one link per episode); season packs are zips, not playable
    for (const g of html.split('class="season-item').slice(1)) {
      const gt = strip(/episode-title">([^<]*)</.exec(g)?.[1] || "");
      for (const e of g.split('class="episode-download-item"').slice(1)) {
        const link = hubcloudHref(e);
        const m = /S(\d+)E(\d+)/i.exec(e);
        if (!link || !m) continue;
        const size = /badge-size">([^<]*)</.exec(e)?.[1] || "";
        items.push({ ref: "4k:" + decode(link), label: join(`T${+m[1]} E${+m[2]}`, res(gt), hdr(gt), size) });
      }
    }
  }
  // which copies play, in parallel; each probe fetch has 3 s so the open event (~17 s in all) ends in time; past PROBE_MAX unknown
  const probed = await Promise.all(items.slice(0, PROBE_MAX).map((it) => streams(it.ref.slice(3))));
  return { title, kind, poster, items: items.map((it, i) => ({ ...it, stream: i < probed.length ? probed[i] : null })) };
}

const PROBE_MAX = 12;
const PROBE_MS = 3000;
const R2 = /r2\.cloudflarestorage\.com/;
// Google's "10Gbps" link serves no byte ranges and soon answers 429: a player waits on it forever, so a copy with only that link is
// download-only. A Cloudflare R2 file (HubCloud's "FSL Server") serves ranges and plays.
const DOWNLOAD_ONLY = /^https?:\/\/video-downloads\.googleusercontent\.com\//;

/** Whether the copy at [link] plays (its HubCloud page links an R2 file); null when the page could not be read. */
async function streams(link) {
  try {
    const hub = await unwrap(link, PROBE_MS);
    const gen = hub && /var url\s*=\s*'(https?:\/\/[^']+)'/.exec(await get(hub, PROBE_MS))?.[1];
    if (!gen) return null;
    const r = await kino.fetch(gen, { headers: { ...UA, Referer: hub }, timeoutMs: PROBE_MS });
    return r && r.ok ? R2.test(String(await r.text())) : null;
  } catch { return null; }
}

// QuickJS has no atob/Buffer: Kino's native convert first
const b64 = (s) => (kino.crypto && typeof kino.crypto.convert === "function" ? kino.crypto.convert(s, "base64", "utf8") : atob(s));
const rot13 = (s) => s.replace(/[a-z]/gi, (c) => { const k = c <= "Z" ? 65 : 97; return String.fromCharCode(((c.charCodeAt(0) - k + 13) % 26) + k); });

// Pasarela greenmotors: la página trae el destino en base64(rot13(base64(base64(json)))).
async function unwrap(link, timeoutMs) {
  if (HUBCLOUD.test(link)) return link;
  const html = await get(link, timeoutMs);
  const blob = [...html.matchAll(/s\('o','([A-Za-z0-9+/=]+)'/g)].map((x) => x[1]).join("");
  if (!blob) return "";
  const o = JSON.parse(b64(rot13(b64(b64(blob))))).o;
  return o ? b64(o) : "";
}

export async function resolve4K(ref) {
  try {
    const link = String(ref || "").replace(/^4k:/, "");
    if (!/^https?:\/\//.test(link)) return null;
    const url = await unwrap(link);
    if (!url) return null;
    const out = await kino.plugins.call("resolver", "resolve", { url, referer: null });
    const s = (out && Array.isArray(out.streams) ? out.streams : []).find((x) => x && x.url && x.kind !== "bytes");
    if (!s) return null;
    if (DOWNLOAD_ONLY.test(s.url)) return { downloadOnly: true };
    const headers = {};
    if (s.referer) headers.Referer = s.referer;
    if (Array.isArray(s.headers)) { for (const h of s.headers) if (h && h.name) headers[h.name] = String(h.value); }
    else if (s.headers && typeof s.headers === "object") Object.assign(headers, s.headers);
    return { url: s.url, mime: s.kind === "hls" ? "application/x-mpegURL" : "video/mp4", headers };
  } catch {
    return null;
  }
}
