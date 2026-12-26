// "Los mundos": one gzip JSON in the "catalog" release, kept in memory and, as downloaded, in kino.storage (the last copy draws with
// no network). Shape: { v:1, at, fresh:[{ world, card, badge? }], worlds:[{ id, title, titleEn, sub?, subEn?, poster?, backdrop,
// rows:[{ id, title, titleEn, items }] }], daily:[{ id, title, titleEn, backdrop, items }] }.
import { fetchRelease } from "../catalog/release.js";
import { yearOf } from "./rows.js";

const URL = "https://github.com/xuper-plugin/kino-plugin-fylmotv/releases/download/catalog/mundos.json.gz";
const STALE_MS = 6 * 3600 * 1000;
const MIN_ROW = 6, MIN_DAY = 8, MAX_ITEMS = 40, MAX_ROWS = 4, MAX_FRESH = 8;
let mem = null;

const str = (v) => (typeof v === "string" && v ? v : undefined);
const card = (c) => {
  if (!c || !/^[ms][^:]+$/.test(c.id) || !/^[ms]:.+$/.test(c.ref) || !str(c.title) || !str(c.poster)) return null;
  const year = yearOf(c.year); // text: Kino drops a numeric year
  return { id: c.id, ref: c.ref, title: c.title, kind: c.kind === "series" ? "series" : "movie", poster: c.poster,
    ...(year ? { year } : {}), ...(str(c.backdrop) ? { backdrop: c.backdrop } : {}), ...(c.ids ? { ids: c.ids } : {}) };
};
const list = (v) => (Array.isArray(v) ? v : []);
const items = (v) => list(v).map(card).filter(Boolean).slice(0, MAX_ITEMS);
/** A world or a day collection: its id goes in an event's name. */
const head = (w) => (w && /^[A-Za-z0-9_-]{1,40}$/.test(w.id) && str(w.title) && str(w.backdrop)
  ? { id: w.id, title: w.title, titleEn: str(w.titleEn) || w.title, sub: str(w.sub), subEn: str(w.subEn) || str(w.sub), backdrop: w.backdrop, poster: str(w.poster) } : null);

/** The file's content with the thresholds applied; null when it is not this file. */
export function cleanMundos(d) {
  if (!d || d.v !== 1 || !Array.isArray(d.worlds)) return null;
  const worlds = d.worlds.map((w) => {
    const h = head(w);
    const rows = list(w && w.rows).map((r) => ({ id: String(r && r.id), title: str(r && r.title) || "", titleEn: str(r && r.titleEn) || str(r && r.title) || "", items: items(r && r.items) }));
    return h && rows.length && rows[0].items.length >= MIN_ROW ? { ...h, rows: rows.filter((r) => r.items.length >= MIN_ROW).slice(0, MAX_ROWS) } : null;
  }).filter(Boolean);
  if (!worlds.length) return null;
  const daily = list(d.daily).map((c) => { const h = head(c); const l = items(c && c.items); return h && l.length >= MIN_DAY ? { ...h, items: l } : null; }).filter(Boolean);
  const seenWorld = new Set(), seenTitle = new Set();
  const fresh = list(d.fresh).map((f) => {
    const c = card(f && f.card);
    if (!c || seenWorld.has(f.world) || seenTitle.has(c.id) || !worlds.some((w) => w.id === f.world)) return null;
    seenWorld.add(f.world); seenTitle.add(c.id);
    return { world: f.world, card: c, badge: str(f.badge) };
  }).filter(Boolean).slice(0, MAX_FRESH);
  return { at: Number(d.at) || 0, fresh, worlds, daily };
}

const parse = (b64) => cleanMundos(JSON.parse(kino.crypto.gunzip(b64)));

/** What is kept (memory, else the stored copy), no network (for the pure view). */
export function readMundos() {
  if (mem) return mem;
  try { const b = kino.storage.get("mundos"); if (b) mem = parse(b); } catch { /* no copy, or a broken one */ }
  return mem;
}
/** Whether the file should be asked for: never downloaded, or more than 6 h ago. */
export function mundosStale(now = Date.now()) {
  try { const at = Number(kino.storage.get("mundosAt")) || 0; return now - at > STALE_MS || at > now; } catch { return false; }
}
/** Downloads the file and keeps it; on any failure what was kept stays. Never throws. */
export async function ensureMundos() {
  try {
    const r = await fetchRelease(URL, { timeoutMs: 8000 });
    if (r && r.ok) {
      const b = r.base64();
      const d = parse(b);
      if (d) {
        mem = d;
        kino.storage.set("mundos", b);
        kino.storage.set("mundosAt", String(Date.now()));
      }
    }
  } catch (e) { try { kino.log("mundos failed: " + ((e && (e.code || e.message)) || e)); } catch { /* no log */ } }
  return readMundos();
}
export const findWorld = (id) => (readMundos()?.worlds || []).find((w) => w.id === id) || null;
export const findDay = (id) => (readMundos()?.daily || []).find((c) => c.id === id) || null;
/** The card with this ref in what is kept, or null. */
export function mundosItem(ref) {
  const m = readMundos();
  if (!m) return null;
  const lists = [m.fresh.map((f) => f.card), ...m.worlds.flatMap((w) => w.rows.map((r) => r.items)), ...m.daily.map((c) => c.items)];
  for (const l of lists) for (const c of l) if (c.ref === ref) return c;
  return null;
}
/** The collection of the local day: daily[floor(local days since 1970) % daily.length]. */
export function dayOf(data, now = new Date()) {
  const l = data && data.daily;
  return l && l.length ? l[Math.floor((now.getTime() - now.getTimezoneOffset() * 60000) / 86400000) % l.length] : null;
}
/** Forgets the copy in memory (tests). */
export const clearMundos = () => { mem = null; };
