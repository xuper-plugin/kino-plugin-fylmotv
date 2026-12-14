// A collection's page (state.section "col", state.col = id): the section chips (phone), its title and its titles as a grid.
import { shell, navChips, sp } from "./shell.js";
import { caps } from "./caps.js";
import { findColeccion } from "../data/colecciones.js";

export const COL_TICK = "colTick";
const twin = (es, en, k = "text") => ({ [k]: es, [k + "En"]: en });

export function coleccionView(ctx) {
  const state = (ctx && ctx.state) || {};
  const col = findColeccion(state.col);
  const tv = ctx && ctx.device === "tv";
  const c = caps(ctx);
  const msg = (es, en) => [{ type: "Text", key: "colMsg", style: "p", color: "muted", ...twin(es, en) }];
  const content = col ? [{ type: "titleGrid", key: "colGrid", items: col.items, columns: tv ? 6 : 3, flex: 1, done: true }]
    : state.colFailed ? msg("No encontramos esta colección.", "We could not find this collection.") : msg("Cargando…", "Loading…");
  const body = { type: "Column", key: "colPage", flex: 1, gap: 12, padding: { top: 0, bottom: 0, start: sp(16 + c.insets.left), end: sp(16 + c.insets.right) }, children: [
    ...(tv ? [] : [navChips("col")]),
    ...(col ? [{ type: "Text", key: "colTitle", style: "h4", bold: true, ...twin(col.title, col.titleEn || col.title) }] : []),
    ...content] };
  return shell(ctx, { section: "col", body, root: col || state.colFailed ? { onBack: "nav.home" } : { onBack: "nav.home", every: { ms: 1000, event: COL_TICK } } });
}
