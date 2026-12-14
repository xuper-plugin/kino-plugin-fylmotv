// The TV / Radio page: the section pills, a search box, category chips and the channel grid. A pure view of `state`
// (liveQuery, liveCat) and of the kept lists (src/live/live.js); the events in plugin.js load them.
import { shell, navChips, sp } from "../ui/shell.js";
import { caps } from "../ui/caps.js";
import { readLive, liveCats, liveList } from "./live.js";

export const LIVE_TICK = "liveTick";
const twin = (es, en, k = "text") => ({ [k]: es, [k + "En"]: en });

export function liveView(ctx, section) {
  const state = (ctx && ctx.state) || {};
  const kind = section === "radio" ? "radio" : "tv";
  const tv = ctx && ctx.device === "tv";
  const c = caps(ctx);
  const q = state.liveQuery || "", cur = state.liveCat || "";
  const loaded = !!readLive(kind);
  const chip = (id, es, en) => ({ type: "Row", key: "liveChip-" + (id || "all"), radius: "full", padding: { top: 8, bottom: 8, start: 16, end: 16 },
    background: (id ? id === cur && !q : !cur && !q) ? "primary" : "surface", onTap: id ? "liveCat." + id : "liveClear",
    children: [{ type: "Text", key: "liveChipT-" + (id || "all"), style: "caption", ...twin(es, en) }] });
  const short = (t) => String(t).replace(/^(TV|Radio) · /, "");
  const cats = liveCats(kind).map((k) => chip(k.id, short(k.title), short(k.title)));
  const items = liveList(kind, { cat: cur, query: q });
  const msg = (key, es, en) => [{ type: "Text", key, style: "p", color: "muted", ...twin(es, en) }];
  const content = !loaded ? (state.liveFailed ? msg("liveLoading", "No pudimos cargar los canales.", "We could not load the channels.") : msg("liveLoading", "Cargando…", "Loading…"))
    : !items.length ? msg("liveNone", "Sin canales para esta búsqueda.", "No channels for this search.")
      : [{ type: "titleGrid", key: "liveGrid", items, columns: tv ? 6 : 3, flex: 1, done: true }];
  const body = { type: "Column", key: "livePage", flex: 1, gap: 12, padding: { top: 0, bottom: 0, start: sp(16 + c.insets.left), end: sp(16 + c.insets.right) }, children: [
    ...(tv ? [] : [navChips(section)]),
    { type: "TextField", key: "liveSearch", kind: "search", maxLines: 1, value: q, ...twin("Buscar canales", "Search channels", "hintText"),
      onSubmitted: "liveSearch", trailingIcon: "close", ...twin("Limpiar", "Clear", "trailingLabel"), onTrailingTap: "liveClear" },
    { type: "SingleChildScrollView", key: "liveChips", direction: "horizontal", children: [
      { type: "Row", key: "liveChipsRow", gap: 8, children: [chip("", "Todas", "All"), ...cats] }] },
    ...content] };
  return shell(ctx, { section, body, root: loaded || state.liveFailed ? { onBack: "nav.home" } : { onBack: "nav.home", every: { ms: 1000, event: LIVE_TICK } } });
}
