// The TV / Radio page, a page of its own like 4K: Kino's bar (back arrow and title; no header, pills, reload or search),
// a search box, category chips and the channel grid. A pure view of `state` (liveQuery, liveCat, livePage) and of the kept
// lists (src/live/live.js); the events in plugin.js load them.
import { sp } from "../ui/shell.js";
import { caps } from "../ui/caps.js";
import { channelGrid } from "./card.js";
import { readLive, liveCats, liveList, adultCat } from "./live.js";

export const LIVE_TICK = "liveTick";
/** Channels per page: Kino draws at most 600 nodes a screen (a card is 5) and the category chips take their share. */
export const LIVE_PAGE = 60;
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
  const all = liveList(kind, { cat: cur, query: q });
  const pages = Math.max(1, Math.ceil(all.length / LIVE_PAGE));
  const page = Math.min(Math.max(0, Number(state.livePage) || 0), pages - 1);
  const items = all.slice(page * LIVE_PAGE, (page + 1) * LIVE_PAGE);
  const pager = pages < 2 ? [] : [{ type: "Row", key: "livePager", gap: 8, mainAxisAlignment: "center", crossAxisAlignment: "center", children: [
    ...(page > 0 ? [{ type: "TextButton", key: "livePrev", ...twin("Anterior", "Previous", "labelText"), onPressed: "livePagePrev" }] : []),
    { type: "Text", key: "livePageN", style: "caption", color: "muted", ...twin(`${page + 1} de ${pages}`, `${page + 1} of ${pages}`) },
    ...(page < pages - 1 ? [{ type: "TextButton", key: "liveNext", ...twin("Siguiente", "Next", "labelText"), onPressed: "livePageNext" }] : []),
  ] }];
  const msg = (key, es, en) => [{ type: "Text", key, style: "p", color: "muted", ...twin(es, en) }];
  const content = !loaded ? (state.liveFailed ? msg("liveLoading", "No pudimos cargar los canales.", "We could not load the channels.") : msg("liveLoading", "Cargando…", "Loading…"))
    : !items.length ? msg("liveNone", "Sin canales para esta búsqueda.", "No channels for this search.")
      : cur === adultCat(kind)
        // 18+: Kino's own grid with adult items, so Kino's 18+ lock (Ajustes ▸ Control parental) hides them; never our own cards
        ? [msg("liveAdultNote", "Contenido +18: solo se ve con el código 18+ desbloqueado (Ajustes ▸ Control parental).", "18+ content: shown only with the 18+ code unlocked (Settings ▸ Parental control).")[0],
          { type: "titleGrid", key: "liveGridAdult", items, columns: tv ? 6 : 3, done: true }]
        : [channelGrid(items, tv ? 6 : 3)];
  content.push(...(items.length ? pager : []));
  const back = q ? "liveClear" : "nav.home"; // the bar's button clears a search (an X) before it leaves the page (an arrow)
  const appBar = { type: "AppBar", mergeWithKinoBar: true, dense: true, divider: false,
    leading: q
      ? { type: "IconButton", key: "liveLeave", icon: "close", ...twin("Cerrar búsqueda", "Close search", "labelText"), onPressed: back }
      : { type: "IconButton", key: "liveLeave", icon: "arrow_back", ...twin("Atrás", "Back", "labelText"), onPressed: back },
    ...twin(kind === "radio" ? "Radio" : "TV en vivo", kind === "radio" ? "Radio" : "Live TV", "title") };
  // the whole page scrolls, like 4K (search, chips, channels and the pager); a grid sharing the height cut its rows
  const column = { type: "Column", key: "livePage", gap: 12, crossAxisAlignment: "stretch", padding: { top: 8, bottom: sp(16 + c.insets.bottom), start: sp(16 + c.insets.left), end: sp(16 + c.insets.right) }, children: [
    { type: "TextField", key: "liveSearch", kind: "search", maxLines: 1, value: q, ...twin("Buscar canales", "Search channels", "hintText"),
      onSubmitted: "liveSearch", trailingIcon: "close", ...twin("Limpiar", "Clear", "trailingLabel"), onTrailingTap: "liveClear" },
    { type: "SingleChildScrollView", key: "liveChips", direction: "horizontal", children: [
      { type: "Row", key: "liveChipsRow", gap: 8, children: [chip("", "Todas", "All"), ...cats] }] },
    ...content] };
  const body = { type: "SingleChildScrollView", key: "liveScroll", flex: 1, children: [column] };
  return { type: "Scaffold", onBack: back, ...(loaded || state.liveFailed ? {} : { every: { ms: 1000, event: LIVE_TICK } }), appBar, body };
}
