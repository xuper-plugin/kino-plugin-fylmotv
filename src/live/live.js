// The live lists (TV and Radio): one gzip JSON per kind in the "live" release, kept in memory (not in kino.catalog: the VOD catalog
import { fetchRelease } from "../catalog/release.js";
// sync owns that). Shape: { v:1, kind, categories:[{id:"tv-deportes",title}], channels:[{ref,name,logo,cat,country}] }.
const URL = (kind) => `https://github.com/xuper-plugin/kino-plugin-fylmotv/releases/download/live/live-${kind}.json.gz`;
const mem = {};

const safeId = (ref) => String(ref).replace(/[^A-Za-z0-9._~-]/g, "_");
/** Lowercase, no accents: the form names are compared in. */
export const norm = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** The list of [kind] ("tv" | "radio"): downloaded once and kept; null when it never came in. Never throws. */
export async function ensureLive(kind) {
  if (mem[kind]) return mem[kind];
  try {
    const r = await fetchRelease(URL(kind), { timeoutMs: 8000 });
    if (!r || !r.ok) return mem[kind] || null;
    const d = JSON.parse(kino.crypto.gunzip(r.base64()));
    if (d && Array.isArray(d.channels)) mem[kind] = { categories: Array.isArray(d.categories) ? d.categories : [], channels: d.channels };
  } catch { /* offline: the caller shows its message */ }
  return mem[kind] || null;
}
/** What is kept, no network (for the pure view). */
export const readLive = (kind) => mem[kind] || null;
/** 18+: tagged in the data, or in the "adultos" category (the Russian list's взрослые group). */
export const isAdult = (c) => !!c && (c.adult === true || c.cat === "adultos");
/** The 18+ category of [kind]: its channels show only there, through Kino's own grid (its 18+ lock hides them). */
export const adultCat = (kind) => `${kind}-adultos`;
export const liveCats = (kind) => (mem[kind] ? mem[kind].categories : []).map((c) => (c.id === adultCat(kind) ? { ...c, title: `${String(c.title).replace(/ \+18$/, "")} +18` } : c));
/**
 * Channels of [kind] narrowed by `cat` (full id, "tv-deportes") and/or `query` (name substring), as grid cards. The 18+ ones
 * only in their own category (as `adult: true` items): a custom card is not under Kino's 18+ lock, so they never reach one.
 */
export const liveList = (kind, opts) => pick(kind, opts).map(card);
function pick(kind, { cat, query } = {}) {
  const d = mem[kind];
  if (!d) return [];
  const q = norm(query), adult = cat === adultCat(kind);
  return d.channels.filter((c) => isAdult(c) === adult && (!q || norm(c.name).includes(q)) && (!cat || `${kind}-${c.cat}` === cat));
}
/** The same channels as Kino's native En vivo wants them (capability "channels"): KinoLiveChannel, an 18+ one marked. */
export const nativeList = (kind, opts) => pick(kind, opts).map((c) => ({
  id: safeId(c.ref), title: c.name, ref: c.ref, ...(/^https:\/\//.test(c.logo || "") ? { logo: c.logo } : {}),
  categoryId: isAdult(c) ? adultCat(kind) : `${kind}-${c.cat}`, adult: isAdult(c),
}));
const card = (c) => ({ id: safeId(c.ref), ref: c.ref, title: c.name, kind: "live", poster: c.logo, ...(isAdult(c) ? { adult: true } : {}) });
let preview = null;
/** The home preview (20 channels per kind, one small gzip JSON): downloaded once and kept; null when it never came in. Never throws. */
export async function ensureLivePreview() {
  if (preview) return preview;
  try {
    const r = await fetchRelease(URL("preview"), { timeoutMs: 8000 });
    if (!r || !r.ok) return preview;
    const d = JSON.parse(kino.crypto.gunzip(r.base64()));
    if (d && Array.isArray(d.tv) && Array.isArray(d.radio)) preview = d;
  } catch { /* offline: the home goes without the live rows */ }
  return preview;
}
/** What is kept, no network (for the pure view). */
export const readLivePreview = () => preview;
/** Raw preview channels as card items. */
export const liveCards = (list) => (Array.isArray(list) ? list : []).map(card);
/** Forgets the kept lists (tests). */
export const clearLive = () => { for (const k of Object.keys(mem)) delete mem[k]; preview = null; };
