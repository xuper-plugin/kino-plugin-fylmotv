// Watched. Reversed from FYLMOTV's catalog-runtime (class x94): it opens the page in a web view
// (22 s, Chrome UA, referer = base + "/") and takes the video the page's player requested:
//   movie:  <base>/movie/<tmdb>      series: <base>/tv/<tmdb>?s=<s>&e=<e>
// Same here with kino.browser.capture (needs "browser": true in the manifest).

const SITE = "https://watched.cx";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const CAPTURE_MS = 22000;
const MAX_ALTERNATIVES = 3;
const ALSO_MATCH = "\\.m3u8|\\.mpd|\\.mp4|\\.m4s|\\.ts(\\?|$)";
const DROP_HEADERS = new Set(["host", "range", "accept-encoding", "content-length", "connection", "content-type", "if-range", "if-none-match", "if-modified-since"]);

export const id = "watched";
export const name = "Watched";
export const kinds = ["movie", "episode"];
export const slow = true; // WebView/PoW: only tried when no fast source delivers

const pageUrl = (p) => p.kind === "movie" ? `${SITE}/movie/${p.id}` : `${SITE}/tv/${p.id}?s=${p.season}&e=${p.episode}`;

/** 0 manifest, 1 plain file, 2 other address, -1 segment/key (not playable alone). */
function rank(url) {
  const path = String(url).split("#")[0].split("?")[0].toLowerCase();
  if (/\.(m4s|ts|key|aac|vtt|srt)$/.test(path)) return -1;
  if (/\.(m3u8|mpd)$/.test(path) || /\.(m3u8|mpd)(\W|$)/.test(String(url).toLowerCase())) return 0;
  if (/\.(mp4|webm|mkv|mov)$/.test(path)) return 1;
  return 2;
}

function headersOf(h) {
  const out = {};
  if (h && typeof h === "object") {
    for (const [k, v] of Object.entries(h)) if (typeof v === "string" && v && !DROP_HEADERS.has(k.toLowerCase())) out[k] = v;
  }
  if (!Object.keys(out).some((k) => k.toLowerCase() === "user-agent")) out["User-Agent"] = UA;
  return out;
}

function pickMedia(cap) {
  const seen = new Set();
  const all = [];
  const add = (url, headers, mime) => {
    if (typeof url !== "string" || !/^https:\/\//i.test(url) || seen.has(url)) return;
    const r = rank(url);
    if (r < 0) return;
    seen.add(url);
    all.push({ r, i: all.length, url, headers: headersOf(headers), ...(typeof mime === "string" && mime ? { mime } : {}) });
  };
  for (const m of (cap && cap.media) || []) add(m && m.url, m && m.headers, m && m.mime);
  for (const q of (cap && cap.requests) || []) if (q && (q.method === undefined || q.method === "GET")) add(q.url, q.headers);
  return all.sort((a, b) => a.r - b.r || a.i - b.i);
}

/** { kind, id, season?, episode? } -> one finished stream, or null. Never throws. */
export async function resolve(p) {
  try {
    if (!kinds.includes(p.kind)) return null;
    if (!(kino.browser && typeof kino.browser.capture === "function")) return null;
    const opts = { timeoutMs: CAPTURE_MS, headers: { "User-Agent": UA, Referer: SITE + "/" } };
    if (kino.browser.captureAll === true) { opts.captureAll = true; opts.alsoMatch = [ALSO_MATCH]; }
    const cap = await kino.browser.capture(pageUrl(p), opts);
    const [first, ...rest] = pickMedia(cap);
    if (!first) return null;
    const stream = { url: first.url, label: name, headers: first.headers, ...(first.mime ? { mime: first.mime } : {}) };
    const alternatives = rest.slice(0, MAX_ALTERNATIVES).map((m) => ({ url: m.url, headers: m.headers }));
    if (alternatives.length) stream.alternatives = alternatives;
    const subtitles = ((cap && cap.subtitles) || [])
      .filter((s) => s && typeof s.url === "string" && /^https:\/\//.test(s.url))
      .map((s) => ({ lang: typeof s.lang === "string" && s.lang ? s.lang : "und", url: s.url }));
    if (subtitles.length) stream.subtitles = subtitles;
    return stream;
  } catch (e) {
    kino.log && kino.log("[fylmotv/watched] capture", (e && e.code) || "error");
    return null;
  }
}
