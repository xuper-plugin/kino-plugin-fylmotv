// 4khdhub scraper: portada/búsqueda, detalle (copias o episodios) y resolución vía kino-resolver. Sin DOM: regex.
const DOMAINS_URL = "https://raw.githubusercontent.com/phisher98/TVVVV/refs/heads/main/domains.json";
const FALLBACK = "https://4khdhub.one";
const HUBCLOUD = /(^|\/\/|\.)hubcloud\.[a-z]+\/drive\/[A-Za-z0-9_-]+/;
const UA = { "User-Agent": "Mozilla/5.0" };
const MAX = 40;

let dom = null; // { base, at }

const decode = (s) => String(s || "").replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const strip = (s) => decode(String(s || "").replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();

async function get(url) {
  const r = await kino.fetch(url, { headers: UA, timeoutMs: 8000 });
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

export async function fourkList(query) {
  const b = await base();
  const q = String(query || "").trim();
  const html = await get(q ? `${b}/?s=${encodeURIComponent(q)}` : `${b}/`);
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
  return items;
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
  return { title, kind, poster, items };
}

// QuickJS has no atob/Buffer: Kino's native convert first
const b64 = (s) => (kino.crypto && typeof kino.crypto.convert === "function" ? kino.crypto.convert(s, "base64", "utf8") : atob(s));
const rot13 = (s) => s.replace(/[a-z]/gi, (c) => { const k = c <= "Z" ? 65 : 97; return String.fromCharCode(((c.charCodeAt(0) - k + 13) % 26) + k); });

// Pasarela greenmotors: la página trae el destino en base64(rot13(base64(base64(json)))).
async function unwrap(link) {
  if (HUBCLOUD.test(link)) return link;
  const html = await get(link);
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
    const headers = {};
    if (s.referer) headers.Referer = s.referer;
    if (Array.isArray(s.headers)) { for (const h of s.headers) if (h && h.name) headers[h.name] = String(h.value); }
    else if (s.headers && typeof s.headers === "object") Object.assign(headers, s.headers);
    return { url: s.url, mime: s.kind === "hls" ? "application/x-mpegURL" : "video/mp4", headers };
  } catch {
    return null;
  }
}
