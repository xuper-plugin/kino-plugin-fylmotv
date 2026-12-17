// The "Colecciones" (franchises): one gzip JSON in the "catalog" release, kept in memory. Shape:
import { fetchRelease } from "../catalog/release.js";
import { titles, card } from "./rows.js";
// { v:1, at, collections:[{ id, title, titleEn, poster, items:[{ id, ref, title, kind, poster, year }] }] }.
const URL = "https://github.com/xuper-plugin/kino-plugin-fylmotv/releases/download/catalog/colecciones.json.gz";
let mem = null;

/** The collections: downloaded once and kept; null when they never came in. Never throws. */
export async function ensureColecciones() {
  if (mem) return mem;
  try {
    const r = await fetchRelease(URL, { timeoutMs: 8000 });
    if (!r || !r.ok) return mem;
    const d = JSON.parse(kino.crypto.gunzip(r.base64()));
    if (d && Array.isArray(d.collections)) mem = d.collections.filter((c) => c && c.id && Array.isArray(c.items));
  } catch { /* offline: the home goes without the row */ }
  return mem;
}
/** What is kept, no network (for the pure view). */
export const readColecciones = () => mem;
export const findColeccion = (id) => (mem || []).find((c) => c.id === id) || null;
/** Forgets the kept list (tests). */
export const clearColecciones = () => { mem = null; };

/** Puts the catalog's ids (and year, when the file lacks it) on [col]'s items: the file carries neither, the catalog record of the same title does. */
export async function enrichColeccion(col) {
  if (!col || !Array.isArray(col.items) || col.items.every((it) => it.ids)) return;
  const wanted = col.items.map((it) => /^([ms]):([^:]+)$/.exec(String(it && it.ref)));
  const byId = new Map((await titles(wanted.filter(Boolean).map((m) => m[2]))).map((m) => [m.i, m]));
  col.items.forEach((it, n) => {
    const m = wanted[n] && byId.get(wanted[n][2]);
    if (!m || m.k !== wanted[n][1]) return;
    const c = card(m);
    if (Object.keys(c.ids).length) it.ids = c.ids;
    if (!it.year && c.year) it.year = c.year;
  });
}
