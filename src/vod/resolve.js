import { parseRef } from "../ref.js";
import { makeStremio } from "../tv/stremio.js";
import { tmdbDetails } from "./tmdb.js";

export const VOD_ADDONS = ["https://torrentio.strem.fun", "https://torrentsdb.com"];
const MAX_STREAMS = 3;
const DIRECT = /\.(m3u8|mp4)(\?|#|$)/i;

function normalize(s) {
  const headers = {};
  if (s.referer) headers.Referer = s.referer;
  if (Array.isArray(s.headers)) { for (const h of s.headers) if (h && h.name) headers[h.name] = String(h.value); }
  else if (s.headers && typeof s.headers === "object") Object.assign(headers, s.headers);
  const out = { url: s.url, mime: s.kind === "hls" ? "application/x-mpegURL" : "video/mp4" };
  if (s.server) out.label = String(s.server);
  if (Object.keys(headers).length) out.headers = headers;
  return out;
}

export async function resolveVod(ref, addons = VOD_ADDONS) {
  const r = parseRef(ref);
  if (!r || (r.kind !== "m" && r.kind !== "e")) return null;
  let imdb;
  try { imdb = (await tmdbDetails(r.kind === "m" ? "m:" + r.id : "s:" + r.id)).imdb_id; } catch { /* no id */ }
  if (!imdb) return null;
  const path = r.kind === "m" ? "movie/" + imdb : "series/" + imdb + ":" + r.season + ":" + r.episode;
  const found = await makeStremio({ id: "fylmotv-vod", hosts: addons }).streams(path);
  const streams = [];
  const seen = new Set();
  for (const s of found) {
    if (streams.length >= MAX_STREAMS) break; // tope: no seguir llamando al resolver
    if (seen.has(s.url)) continue;
    seen.add(s.url);
    if (DIRECT.test(s.url)) {
      const out = { url: s.url, mime: /\.mp4(\?|#|$)/i.test(s.url) ? "video/mp4" : "application/x-mpegURL" };
      if (s.name) out.label = String(s.name).slice(0, 120);
      streams.push(out);
      continue;
    }
    try {
      const res = await kino.plugins.call("resolver", "resolve", { url: s.url, referer: null });
      const first = (res && Array.isArray(res.streams) ? res.streams : []).find((x) => x && x.url && x.kind !== "bytes");
      if (first) streams.push(normalize(first));
    } catch { /* provider_missing / timeout / needs_browser / dead: skip this stream */ }
  }
  if (!streams.length) return null;
  const [best, ...rest] = streams; // shortcut: mejor = primero (orden del addon); ordenar por calidad si hace falta
  return rest.length ? { ...best, alternatives: rest } : best;
}
