// The "Colecciones" (franchises): one gzip JSON in the "catalog" release, kept in memory. Shape:
import { fetchRelease } from "../catalog/release.js";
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
