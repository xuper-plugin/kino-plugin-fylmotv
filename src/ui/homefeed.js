// The dynamic home (home.json.gz from the `catalog` release, gzipped like megavideo's), cached in kino.storage for 1 h;
// null when there is neither network nor cache. famili's fylmotv-home-publish.sh regenerates and uploads it.
const URL_HOME = "https://github.com/xuper-plugin/kino-plugin-fylmotv/releases/download/catalog/home.json.gz";
const KEY = "homeFeed";
const FRESH_MS = 3600 * 1000; // famili republishes every 6 h; 1 h keeps a new home from waiting up to 12 h
let mem = null; // { at, feed }
let inflight;

const valid = (f) => !!f && Array.isArray(f.sections);
function saved() {
  try { const v = kino.storage.get(KEY); const o = typeof v === "string" ? JSON.parse(v) : v; return o && valid(o.feed) ? o : null; } catch { return null; }
}

/** The last feed known (memory or storage), whatever its age, with no network; null if none. */
export const cachedHomeFeed = () => (mem || (mem = saved()))?.feed || null;
/** Forgets the in-memory copy (tests start clean). */
export const clearHomeFeed = () => { mem = null; inflight = undefined; };

export function ensureHomeFeed() {
  return (inflight ||= run().finally(() => { inflight = undefined; }));
}

async function run() {
  const prev = mem || (mem = saved());
  if (prev && Date.now() - prev.at < FRESH_MS) return prev.feed;
  try {
    const r = await kino.fetch(URL_HOME, { timeoutMs: 8000 });
    if (!r.ok) throw new Error(`home.json HTTP ${r.status}`);
    const feed = JSON.parse(kino.crypto.gunzip(r.base64())); // release asset is gzipped bytes
    if (!valid(feed)) throw new Error("bad home.json");
    mem = { at: Date.now(), feed };
    try { kino.storage.set(KEY, JSON.stringify(mem)); } catch { /* cache is best effort */ }
    return feed;
  } catch {
    return prev ? prev.feed : null; // offline: serve the stale copy
  }
}
