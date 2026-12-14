// The TV page: a search box and category chips over the channel rows. Pure views of `state` (tvQuery, tvCat) + an in-memory
// cache that the events (tvSearch / tvCat.<id> / tvClear) fill, since a screen cannot fetch.
import { CATEGORIES } from "../catalog/categories.js";
import { ensureCatalog } from "../catalog/load.js";
import { liveItem } from "./home.js";

export const TV_SEARCH = "tvSearch";
export const TV_CLEAR = "tvClear";
export const TV_CAT = "tvCat.";
const LIMIT = 100;
const TV_CATS = CATEGORIES.filter((c) => /^tv-[a-z0-9]+$/.test(c.id)).map((c) => ({ id: c.id, title: c.title.replace(/^TV · /, "") }));
let cache = { key: "", items: [] };

const words = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const keyOf = (state) => (state && state.tvQuery ? "q:" + state.tvQuery : state && state.tvCat ? "c:" + state.tvCat : "");
/** Forgets the loaded channels (tests start clean). */
export const clearTv = () => { cache = { key: "", items: [] }; };

/** The catalog query of a name search (the title words match; kind restricts it to TV) or of a category. */
export const tvQuery = (state) => state.tvQuery ? `kindtvz ${words(state.tvQuery).join(" ")}` : `kindtvz cat${String(state.tvCat).slice(3)}z`;

/** Loads the channels of the search / category in `state` into the cache (an empty list when it fails). */
export async function loadTv(state) {
  const key = keyOf(state);
  let items = [];
  if (key && (state.tvCat || words(state.tvQuery).length)) {
    try {
      await ensureCatalog();
      const r = await kino.catalog.search({ q: tvQuery(state), limit: LIMIT, offset: 0, order: "title" });
      items = r.items.filter((i) => i.data && /^tv:/.test(i.data.ref)).map((i) => liveItem(i.data));
    } catch { items = []; }
  }
  cache = { key, items };
}

/** The state an event sets: [name] is tvSearch (`value` = the text), tvClear or tvCat.<id>; null when it is not ours. */
export function tvState(name, value) {
  if (name === TV_CLEAR) return { tvQuery: "", tvCat: "" };
  if (name === TV_SEARCH) { const q = String(value ?? "").trim(); return { tvQuery: q, tvCat: "" }; }
  const m = name.startsWith(TV_CAT) && TV_CATS.find((c) => c.id === name.slice(TV_CAT.length));
  return m ? { tvQuery: "", tvCat: m.id } : null;
}

/** The search field and the chips ("Todas" + each TV category), the current one filled with the accent. */
export function tvControls(state) {
  const cur = (state && state.tvCat) || "";
  const chip = (id, es, en) => ({ type: "Row", key: "tvChip-" + (id || "all"), padding: { x: 16, y: 8 }, radius: "full", background: id === cur && !(state && state.tvQuery) ? "primary" : "surface",
    onTap: id ? TV_CAT + id : TV_CLEAR, children: [{ type: "Text", key: "tvChipT-" + (id || "all"), style: "caption", bold: id === cur, text: es, textEn: en }] });
  return [
    { type: "TextField", key: "tvSearch", kind: "search", maxLines: 1, value: (state && state.tvQuery) || "", hintText: "Buscar canales", hintTextEn: "Search channels",
      onSubmitted: TV_SEARCH, trailingIcon: "close", trailingLabel: "Limpiar", trailingLabelEn: "Clear", onTrailingTap: TV_CLEAR },
    { type: "SingleChildScrollView", key: "tvChips", direction: "horizontal", children: [
      { type: "Row", key: "tvChipsRow", gap: 8, children: [chip("", "Todas", "All"), ...TV_CATS.map((c) => chip(c.id, c.title, c.title))] }] },
  ];
}

/** The channels of the current search / category; null when the default rows apply. */
export function tvContent(state) {
  const key = keyOf(state);
  if (!key) return null;
  if (cache.key !== key) return [{ type: "Text", key: "tvLoading", style: "p", color: "muted", text: "Cargando…", textEn: "Loading…" }];
  if (!cache.items.length) {
    const q = state.tvQuery;
    return [{ type: "Text", key: "tvNone", style: "p", color: "muted", text: q ? `Sin canales para «${q}»` : "Sin canales en esta categoría", textEn: q ? `No channels for “${q}”` : "No channels in this category" }];
  }
  const cat = TV_CATS.find((c) => c.id === state.tvCat);
  const title = state.tvQuery ? `Resultados: ${state.tvQuery}` : cat ? cat.title : "";
  const titleEn = state.tvQuery ? `Results: ${state.tvQuery}` : cat ? cat.title : "";
  return [
    { type: "Text", key: "tvResultsT", style: "h5", bold: true, text: title, textEn: titleEn },
    { type: "titleGrid", key: "tvResults", columns: { compact: 3, medium: 5, expanded: 6 }, items: cache.items },
  ];
}
