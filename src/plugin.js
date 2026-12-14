import { resolveRadio } from "./radio/tunein.js";
import { resolvePluto } from "./tv/pluto.js";
import { resolvePublicIptv } from "./tv/publicIptv.js";
import { homeRows, liveItem } from "./ui/home.js";
import { ensureCatalog } from "./catalog/load.js";
import { menuScreen, menuEvent } from "./ui/screen.js";
import { resolveVod } from "./vod/resolve.js";
import { tmdbSearch, tmdbBrowse, tmdbDetails, tmdbEpisodes } from "./vod/tmdb.js";

// Refs: tv:<id> | radio:<id> | m:<tmdbId> | s:<tmdbId> | e:<tmdbId>:<season>:<episode> | browse:<id>
export function parseRef(ref) {
  const [kind, ...p] = String(ref || "").split(":");
  if (kind === "e") return { kind, id: p[0], season: Number(p[1]), episode: Number(p[2]) };
  if (["tv", "radio", "m", "s", "browse"].includes(kind) && p.length) return { kind, id: p.join(":") };
  return null;
}

// Stubs: se implementan en tareas siguientes.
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
    const { items, total } = await kino.catalog.search({ q: `kind${m[1]}${m[2] ? ` cat${m[2]}` : ""}`, limit: 100, offset, order: "title" });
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

// Capability "channels" (stubs).
export async function liveCategories() { return []; }
export async function liveChannels() { return []; }
export async function section() { return []; }
