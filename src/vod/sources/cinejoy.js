// Cinejoy: its public watch page plays from a blob (no plain address), so we open it in Kino's hidden
// web view (kino.browser.capture, needs "browser": true in the manifest) and take the video the page's
// own player requested. Nothing on the page is bypassed. Ported from kino-plugin-cinejoy (lean: no
// kept-stream cache). Subtitles come from the site's open index (subs.wing.st).

const SITE = "https://cinejoy.pk";
const SUBS = "https://subs.wing.st/subtitles";
const CAPTURE_MS = 25000;
const RESOLVE_BUDGET_MS = 70000;
const MAX_ATTEMPTS = 2;
const SUBS_MS = 6000;
const MAX_SUBS = 30;
const MAX_ALTERNATIVES = 3;
const MAX_HEADERS = 20;
const ALSO_MATCH = "\\.m3u8|\\.mpd|\\.mp4|\\.m4s|\\.ts(\\?|$)";
const DROP_HEADERS = new Set(["host", "range", "accept-encoding", "content-length", "connection", "content-type", "if-range", "if-none-match", "if-modified-since"]);

export const id = "cinejoy";
export const name = "Cinejoy";
export const kinds = ["movie", "episode"];
export const slow = true; // WebView/PoW: only tried when no fast source delivers

const watchUrl = (p) => p.kind === "movie" ? `${SITE}/watch/movie/${p.id}` : `${SITE}/watch/tv/${p.id}/${p.season}/${p.episode}`;
const pathOf = (url) => String(url).split("#")[0].split("?")[0].toLowerCase();

/** 0 manifest (HLS/DASH), 1 plain file, 2 another stream address, -1 a segment or key (not playable alone). */
function mediaRank(url) {
  const p = pathOf(url);
  if (/\.(m4s|ts|key|aac|vtt|srt)$/.test(p)) return -1;
  if (/\.(m3u8|mpd)$/.test(p) || /\.(m3u8|mpd)(\W|$)/.test(String(url).toLowerCase())) return 0;
  if (/\.(mp4|webm|mkv|mov)$/.test(p)) return 1;
  return 2;
}

function headersOf(h) {
  const out = {};
  if (!h || typeof h !== "object") return out;
  for (const [k, v] of Object.entries(h)) {
    if (typeof v !== "string" || v === "" || DROP_HEADERS.has(k.toLowerCase())) continue;
    if (Object.keys(out).length >= MAX_HEADERS) break;
    out[k] = v;
  }
  return out;
}

/** Playable candidates { url, mime?, headers } of a capture, manifests first, one per address. */
function pickMedia(cap) {
  const seen = new Set();
  const all = [];
  const add = (url, headers, mime) => {
    if (typeof url !== "string" || !/^https:\/\//i.test(url) || seen.has(url)) return;
    const rank = mediaRank(url);
    if (rank < 0) return;
    seen.add(url);
    all.push({ rank, i: all.length, url, headers: headersOf(headers), ...(typeof mime === "string" && mime ? { mime } : {}) });
  };
  for (const m of (cap && cap.media) || []) add(m && m.url, m && m.headers, m && m.mime);
  for (const r of (cap && cap.requests) || []) if (!r || r.method === undefined || r.method === "GET") add(r && r.url, r && r.headers);
  return all.sort((a, b) => a.rank - b.rank || a.i - b.i).map(({ rank, i, ...rest }) => rest);
}

async function subtitlesFor(p) {
  try {
    const q = p.kind === "movie" ? `type=movie&tmdb=${p.id}` : `type=tv&tmdb=${p.id}&season=${p.season}&episode=${p.episode}`;
    const r = await kino.fetch(`${SUBS}?${q}`, { timeoutMs: SUBS_MS });
    if (!r.ok) return [];
    const list = (r.json() || {}).subtitles || [];
    const out = [];
    const seen = new Set();
    for (const lang of ["es", "en"]) {
      for (const s of list) {
        if (out.length >= MAX_SUBS) break;
        if (!s || s.language !== lang || typeof s.url !== "string" || !/^https:\/\//.test(s.url) || seen.has(s.url)) continue;
        seen.add(s.url);
        out.push({ lang, url: s.url, format: s.type === "vtt" ? "vtt" : "srt" });
      }
    }
    return out;
  } catch { return []; }
}

async function captureOf(url) {
  if (!(kino.browser && typeof kino.browser.capture === "function")) return null;
  const opts = { timeoutMs: CAPTURE_MS };
  if (kino.browser.captureAll === true) { opts.captureAll = true; opts.alsoMatch = [ALSO_MATCH]; }
  const started = Date.now();
  for (let attempt = 1; ; attempt++) {
    try {
      return await kino.browser.capture(url, opts);
    } catch (e) {
      const code = (e && e.code) || "error";
      kino.log && kino.log("[fylmotv/cinejoy] capture", code, "attempt", attempt);
      // The page's sealed start can push the video past the capture's limit; a second load uses the cache and usually makes it.
      if (code === "timeout" && attempt < MAX_ATTEMPTS && Date.now() - started + CAPTURE_MS < RESOLVE_BUDGET_MS) continue;
      return null;
    }
  }
}

/** { kind, id, season?, episode? } -> one finished stream, or null. Never throws. */
export async function resolve(p) {
  if (!kinds.includes(p.kind)) return null;
  const subsPromise = subtitlesFor(p);
  const cap = await captureOf(watchUrl(p));
  const media = pickMedia(cap);
  if (!media.length) return null;
  const [first, ...rest] = media;
  const stream = { url: first.url, label: name, ...(first.mime ? { mime: first.mime } : {}), ...(Object.keys(first.headers).length ? { headers: first.headers } : {}) };
  const alternatives = rest.slice(0, MAX_ALTERNATIVES).map((m) => ({ url: m.url, ...(Object.keys(m.headers).length ? { headers: m.headers } : {}) }));
  if (alternatives.length) stream.alternatives = alternatives;
  const subtitles = await subsPromise;
  const have = new Set(subtitles.map((s) => s.url));
  for (const s of (cap && cap.subtitles) || []) {
    if (subtitles.length >= MAX_SUBS) break;
    if (s && typeof s.url === "string" && /^https:\/\//.test(s.url) && !have.has(s.url)) { have.add(s.url); subtitles.push({ lang: typeof s.lang === "string" && s.lang ? s.lang : "und", url: s.url }); }
  }
  if (subtitles.length) stream.subtitles = subtitles;
  return stream;
}
