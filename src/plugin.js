import { parseRef } from "./ref.js";
import { resolveRadio } from "./radio/tunein.js";
import { resolvePluto } from "./tv/pluto.js";
import { resolvePublicIptv } from "./tv/publicIptv.js";
import { homeRows, liveItem } from "./ui/home.js";
import { ensureCatalog } from "./catalog/load.js";
import { sectionView, menuView, fromOf, HOME_TICK, HOME_RETRY } from "./ui/section.js";
import { isSection, navSection } from "./ui/shell.js";
import { cachedHomeFeed } from "./ui/homefeed.js";
import { readData, loadData, isStale } from "./ui/data.js";
import { tvState, loadTv } from "./ui/tv.js";
import { resolveVod } from "./vod/resolve.js";
import { tmdbSearch, tmdbBrowse, tmdbDetails, tmdbEpisodes, tmdbFranchise, safeId } from "./vod/tmdb.js";
import { CATEGORIES } from "./catalog/categories.js";

export { parseRef };

export async function home() { return await homeRows(); }
export async function browse(ref, cursor) {
  const r = parseRef(ref);
  if (r && (r.kind === "col" || r.kind === "qf")) {
    let id = r.id;
    if (r.kind === "qf") { try { id = decodeURIComponent(id); } catch { /* keep raw */ } }
    return await tmdbFranchise(r.kind, id);
  }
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
export async function search(query) {
  const res = await tmdbSearch(query);
  const feed = cachedHomeFeed();
  const refs = new Set((feed?.sections || []).filter((s) => s.id === "4k").flatMap((s) => (s.rows || []).flatMap((r) => (r.items || []).map((i) => i.ref))));
  if (!refs.size || !Array.isArray(res)) return res;
  return [...res.filter((c) => refs.has(c.ref)), ...res.filter((c) => !refs.has(c.ref))]; // 4K first (stable)
}
export async function details(ref) { return await tmdbDetails(ref); }
export async function episodes(ref) { return await tmdbEpisodes(ref); }
async function resolveTvId(id) {
  // shortcut: sin lookup de catálogo por id; los resolvers derivan del propio id.
  const provider = String(id).split(":")[0];
  if (provider === "pluto") return await resolvePluto(id, {});
  if (provider === "public8934") return await resolvePublicIptv(id, {});
  return null;
}
const norm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
// Los listados públicos traen duplicados con el mismo nombre y a veces el primero está muerto (p. ej. dos «ESPN», uno sin
// enlaces): si el canal no da stream, probamos hasta 3 canales del catálogo con exactamente el mismo nombre.
async function sameNameChannel(ref) {
  try {
    await ensureCatalog();
    const [me] = await kino.catalog.get([ref]);
    const name = me && me.data && me.data.name;
    if (!name) return null;
    const { items } = await kino.catalog.search({ q: `kindtvz ${norm(name)}`, limit: 50 });
    const twins = items.filter((i) => i.data && i.data.ref !== ref && norm(i.data.name) === norm(name)).slice(0, 3);
    for (const t of twins) {
      const s = await resolveTvId(String(t.data.ref).replace(/^tv:/, ""));
      if (s) return s;
    }
  } catch { /* sin catálogo: nada que probar */ }
  return null;
}
export async function resolve(ref) {
  const r = parseRef(ref);
  if (!r) return null;
  if (r.kind === "radio") return await resolveRadio(r.id);
  if (r.kind === "tv") return (await resolveTvId(r.id)) || (await sameNameChannel(ref));
  if (r.kind === "m" || r.kind === "e") return await resolveVod(ref); // VOD: stream único o null
  return null;
}
// PURE VIEW: only from `state` (Kino forbids network in screen); screenEvent loads the data.
export async function screen(ctx) {
  const c = ctx && typeof ctx === "object" ? ctx : {};
  const st = c.state || {};
  const section = isSection(st.section) ? st.section : "home";
  if (section === "menu") return menuView(c);
  const data = readData();
  // stale data stays on show while a tick refreshes it (not after a failed load: the banner's Retry does)
  const refresh = data && isStale() && !st.homeLoad && !st.homeFailed;
  return sectionView(refresh ? { ...c, state: { ...st, homeLoad: true } } : c, data, section);
}
export async function screenEvent(ev) {
  const raw = ev && (ev.name != null ? ev.name : ev.event);
  const name = /^homeTick(\.\d+)?$/.test(String(raw)) ? HOME_TICK : raw;
  const st = (ev && ev.state) || {};
  if (name === HOME_TICK) {
    try { await loadData(); return { state: { homeLoad: false, homeFailed: false } }; } catch { return { state: { homeLoad: false, homeFailed: true } }; }
  }
  if (name === HOME_RETRY) return { state: { homeLoad: true, homeFailed: false, homeGen: (Number(st.homeGen) || 0) + 1 } };
  const tvSt = typeof name === "string" ? tvState(name, ev && ev.value) : null;
  if (tvSt) { await loadTv(tvSt); return { state: tvSt }; }
  const section = navSection(name === "nav" && ev && typeof ev.value === "string" ? "nav." + ev.value : name); // "nav": the TV's tabs
  if (!section) return null;
  return { state: { section, homeLoad: isStale(), homeFailed: false, ...(section === "menu" ? { from: fromOf({ from: st.section }) } : {}) } };
}

// Capability "channels" (pestaña nativa "En vivo").
export async function liveCategories() { return CATEGORIES; }
export async function liveChannels({ categoryId, cursor } = {}) {
  const m = /^(tv|radio)-([a-z0-9]+)$/.exec(String(categoryId || ""));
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
