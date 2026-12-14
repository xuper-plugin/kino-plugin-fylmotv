import { parseRef } from "./ref.js";
import { resolveRadio } from "./radio/tunein.js";
import { resolvePluto } from "./tv/pluto.js";
import { resolvePublicIptv } from "./tv/publicIptv.js";
import { homeRows, liveItem } from "./ui/home.js";
import { ensureCatalog } from "./catalog/load.js";
import { menuScreen, menuEvent } from "./ui/screen.js";
import { resolveVod } from "./vod/resolve.js";
import { tmdbSearch, tmdbBrowse, tmdbDetails, tmdbEpisodes, safeId } from "./vod/tmdb.js";
import { CATEGORIES } from "./catalog/categories.js";

export { parseRef };

export async function home() { return await homeRows(); }
export async function browse(ref, cursor) {
  const r = parseRef(ref);
  const section = r && r.kind === "browse" ? r.id : null;
  if (section === "movies" || section === "series") return await tmdbBrowse(section, cursor);
  const m = /^(tv|radio)(?::([a-z0-9]+))?$/.exec(section || "");
  if (!m) return { items: [], next: null };
  try {
    await ensureCatalog();
    const offset = Number(cursor) || 0;
    const { items, total } = await kino.catalog.search({ q: `kind${m[1]}z${m[2] ? ` cat${m[2]}z` : ""}`, limit: 100, offset, order: "title" });
    const end = offset + items.length;
    return { items: items.filter((i) => i.data).map((i) => liveItem(i.data)), next: items.length && end < total ? String(end) : null };
  } catch { return { items: [], next: null }; }
}
export async function search(query) { return await tmdbSearch(query); }
export async function details(ref) { return await tmdbDetails(ref); }
export async function episodes(ref) { return await tmdbEpisodes(ref); }
export async function resolve(ref) {
  const r = parseRef(ref);
  if (!r) return null;
  if (r.kind === "radio") return await resolveRadio(r.id);
  if (r.kind === "tv") {
    // shortcut: sin lookup de catálogo por id; los resolvers derivan del propio id.
    const provider = r.id.split(":")[0];
    if (provider === "pluto") return await resolvePluto(r.id, {});
    if (provider === "public8934") return await resolvePublicIptv(r.id, {});
    return null;
  }
  if (r.kind === "m" || r.kind === "e") return await resolveVod(ref); // VOD: stream único o null
  return null;
}
export async function screen() { return menuScreen(); }
export async function screenEvent(ev) { return menuEvent(ev); }

// Capability "channels" (pestaña nativa "En vivo").
export async function liveCategories() { return CATEGORIES; }
export async function liveChannels({ categoryId, cursor } = {}) {
  const m = /^(tv|radio):([a-z0-9]+)$/.exec(String(categoryId || ""));
  if (!m) return { items: [], next: null };
  try {
    await ensureCatalog();
    const offset = Number(cursor) || 0;
    const { items, total } = await kino.catalog.search({ q: `kind${m[1]}z cat${m[2]}z`, limit: 100, offset, order: "title" });
    const end = offset + items.length;
    return {
      items: items.filter((i) => i.data).map(({ data }) => ({ id: safeId(data.ref), title: data.name, ref: data.ref, logo: data.logo || undefined, categoryId })),
      next: items.length && end < total ? String(end) : null,
    };
  } catch { return { items: [], next: null }; }
}
export async function section() { return { rows: await homeRows() }; }
