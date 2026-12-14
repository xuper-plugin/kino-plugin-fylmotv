// The extraction seam: a source hands one hoster/player embed here. It goes to the shared kino-resolver
// (kino.plugins.call), which is where extraction lives and grows. The resolver runs in the background and
// cannot open the hidden web view, so a gated/own-player host comes back empty or needs_browser; then we
// capture it in fylmotv's own WebView (needs "browser": true). Returns { url, mime?, headers?, label?,
// subtitles? } or null. Adapted from kino-plugin-latino's resolve-door.
import { abort } from "./abort.js";

const RESOLVER = "resolver";
const HLS_MIME = "application/x-mpegURL";
const CAPTURE_MS = 18000;

function headersOf(s, referer) {
  const out = {};
  if (referer) out.Referer = referer;
  if (s.referer) out.Referer = s.referer;
  const h = s.headers;
  if (Array.isArray(h)) { for (const x of h) if (x && x.name) out[x.name] = String(x.value); }
  else if (h && typeof h === "object") { for (const [k, v] of Object.entries(h)) if (v != null) out[k] = String(v); }
  return out;
}

const isHls = (url) => /\.m3u8(\?|$)/i.test(url);
// A segment, key or subtitle is not playable on its own.
const playable = (url) => typeof url === "string" && /^https?:\/\//i.test(url) && !/\.(m4s|ts|key|aac|vtt|srt)(\?|#|$)/i.test(url);
const pickBest = (streams) => streams.find((s) => s && s.url && (s.kind === "hls" || isHls(s.url))) || streams.find((s) => s && s.url) || null;

async function captureStreams(embedUrl, referer) {
  const b = kino.browser;
  if (!b || typeof b.capture !== "function") return [];
  const opts = { timeoutMs: CAPTURE_MS };
  if (referer) opts.headers = { Referer: referer };
  let cap;
  try { cap = await b.capture(embedUrl, opts); } catch { return []; }
  const out = [];
  for (const m of (cap && cap.media) || []) if (m && playable(m.url)) out.push({ url: m.url, kind: isHls(m.url) ? "hls" : "mp4", headers: m.headers || {} });
  return out;
}

/** Resolve one embed through the kino-resolver, falling back to a WebView capture. */
export async function viaResolver(embedUrl, { referer, label } = {}) {
  if (abort.on) return null;
  let res = null;
  try {
    res = await kino.plugins.call(RESOLVER, "resolve", { url: embedUrl, referer: referer || null });
  } catch (e) {
    kino.log && kino.log("[fylmotv/door]", "resolver", (e && e.code) || "call_failed");
  }
  let streams = res && Array.isArray(res.streams) ? res.streams.filter((x) => x && x.url && x.kind !== "bytes") : [];
  const subtitles = res && Array.isArray(res.subtitles) ? res.subtitles.filter((x) => x && x.lang && x.url) : [];
  // A player the resolver read as gone (deleted/blocked) has nothing a capture could find either.
  if (abort.on) return null;
  if (!streams.length && !(res && res.error === "dead") && !abort.noCapture) streams = await captureStreams(embedUrl, referer);
  const s = pickBest(streams);
  if (!s) return null;
  const headers = headersOf(s, referer);
  return {
    url: s.url,
    ...(s.kind === "hls" || isHls(s.url) ? { mime: HLS_MIME } : { mime: "video/mp4" }),
    ...(label ? { label } : {}),
    ...(Object.keys(headers).length ? { headers } : {}),
    ...(subtitles.length ? { subtitles } : {}),
  };
}
