// The 4K page: a pure view of `state` (fourkQuery, fourkItems, fourkFailed, fourkDetail, fourkDetailFailed); the events in plugin.js load them.
import { shell, navChips, sp } from "../ui/shell.js";
import { caps } from "../ui/caps.js";

export const FOURK_TICK = "fourkTick";
const twin = (es, en, k = "text") => ({ [k]: es, [k + "En"]: en });
const slug = (s) => String(s).replace(/[^A-Za-z0-9_-]/g, "_").slice(-80);
const msg = (key, es, en) => [{ type: "Text", key, style: "p", color: "muted", ...twin(es, en) }];
const back = { type: "Button", key: "fourkBackBtn", ...twin("Volver", "Back", "label"), onPressed: "fourkBack" };

function card(it) {
  const k = "fourk-" + slug(it.url);
  return { type: "Column", key: k, gap: 4, flex: 1, onTap: { event: "fourkOpen", arg: it.url }, children: [
    it.poster ? { type: "Image", key: k + "-img", url: it.poster, fit: "cover", aspect: 0.67, alt: it.title, altEn: it.title } : { type: "Spacer", key: k + "-img", h: 160 },
    { type: "Text", key: k + "-t", style: "caption", maxLines: 2, ...twin(it.title, it.title) },
    ...(it.year ? [{ type: "Text", key: k + "-y", style: "caption", color: "muted", ...twin(String(it.year), String(it.year)) }] : []),
  ] };
}

function detail(d, failed) {
  if (failed || !d) return [...msg("fourkDetailErr", "No pudimos abrir este título.", "We could not open this title."), back];
  const buttons = (d.items || []).map((it, i) => ({ type: "Button", key: "fourkPlay-" + i, ...twin(it.label, it.label, "label"),
    onPressed: { go: { play: { ref: it.ref, kind: "movie", id: slug(it.ref), title: d.title + " · " + it.label } } } }));
  return [
    ...(d.poster ? [{ type: "Image", key: "fourkDetailImg", url: d.poster, fit: "contain", h: 240, alt: d.title, altEn: d.title }] : []),
    { type: "Text", key: "fourkDetailT", style: "h5", bold: true, ...twin(d.title, d.title) },
    ...buttons, back];
}

export function fourkView(ctx) {
  const state = (ctx && ctx.state) || {};
  const tv = ctx && ctx.device === "tv";
  const c = caps(ctx);
  const q = state.fourkQuery || "";
  const open = !!(state.fourkDetail || state.fourkDetailFailed);
  const items = state.fourkItems;
  const loaded = Array.isArray(items);
  const list = !loaded ? (state.fourkFailed ? msg("fourkLoading", "No pudimos cargar el contenido 4K.", "We could not load the 4K content.") : msg("fourkLoading", "Cargando…", "Loading…"))
    : !items.length ? msg("fourkNone", "Sin resultados.", "No results.")
      : [{ type: "GridView", key: "fourkGrid", columns: tv ? 6 : 3, gap: 12, flex: 1, children: items.map(card) }];
  const content = open ? detail(state.fourkDetail, state.fourkDetailFailed) : [
    { type: "TextField", key: "fourkSearch", kind: "search", maxLines: 1, value: q, ...twin("Buscar en 4K", "Search 4K", "hintText"),
      onSubmitted: "fourkSearch", trailingIcon: "close", ...twin("Limpiar", "Clear", "trailingLabel"), onTrailingTap: "fourkClear" },
    ...list];
  const body = { type: "Column", key: "fourkPage", flex: 1, gap: 12, padding: { top: 0, bottom: 0, start: sp(16 + c.insets.left), end: sp(16 + c.insets.right) }, children: [
    ...(tv || open ? [] : [navChips("4k")]), ...content] };
  const root = open ? { onBack: "fourkBack" } : loaded || state.fourkFailed ? { onBack: "nav.home" } : { onBack: "nav.home", every: { ms: 1000, event: FOURK_TICK } };
  return shell(ctx, { section: "4k", body, root });
}
