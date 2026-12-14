// The Cine sections (Inicio / Películas / Series / TV / Radio) and the menu: the hero carousel and the rows of the data, as pure
// views of `readData()` (src/ui/data.js loads it by the "homeTick" event).
import { caps } from "./caps.js";
import { shell, snap, sp, SECTIONS } from "./shell.js";
import { heroSlides, heroView, heroSkeleton } from "./hero.js";
import { tvControls, tvContent } from "./tv.js";

export const HOME_TICK = "homeTick";
export const HOME_RETRY = "homeRetry";
const LOAD_MS = 1000; // Kino's shortest timer
const IDS = { movies: /^(vod|pop)-movies$/, series: /^(vod|pop)-series$/, tv: /^tv-/, radio: /^radio-/ };
const twin = (es, en, k = "text") => ({ [k]: es, [k + "En"]: en });

/** The rows a section shows: its own vertical's (Inicio: all of them). */
export const rowsOf = (data, section) => {
  const all = ((data && data.rows) || []).filter((r) => r.items.length
    && (r.sec ? r.sec === section || (section === "home" && r.tiles) : section === "home" || (IDS[section] || /$^/).test(r.id)));
  // Inicio: the feed's rows (categories, 4K), then the franchise tiles, then a couple of live rows (TV has its own page)
  if (section !== "home") return all;
  const live = all.filter((r) => !r.sec && /^(tv|radio)-/.test(r.id));
  return [...all.filter((r) => !r.tiles && !live.includes(r)), ...all.filter((r) => r.tiles), ...live.slice(0, 2)];
};
/** The hero's slides: the trending titles of the section (TV and Radio have no hero). */
export function slidesOf(data, section) {
  const fed = ((data && data.rows) || []).find((r) => r.sec === section && r.items.length && !r.tiles);
  if (fed) return heroSlides(fed.items);
  const by = (id) => ((data && data.rows) || []).find((r) => r.id === id);
  const list = (id) => (by(id) ? by(id).items : []);
  if (section === "movies") return heroSlides(list("vod-movies"));
  if (section === "series") return heroSlides(list("vod-series"));
  return section === "home" ? heroSlides(list("vod-movies"), list("vod-series")) : [];
}

/** The load timer runs while there is no data and no failure (or a retry is under way). */
export const loadRoot = (state, waiting) => ((state && state.homeLoad) || waiting ? { every: { ms: LOAD_MS, event: HOME_TICK + (state && state.homeGen > 0 ? "." + state.homeGen : "") } } : {});
/** Back to the first section from any other one. */
export const sectionRoot = (state, section, waiting = false) => ({ ...loadRoot(state, waiting), ...(section === "home" ? {} : { onBack: "nav.home" }) });

const railSkeleton = (n) => ({ type: "Column", key: "skel" + n, gap: 8, children: [
  { type: "Skeleton", key: `skelT${n}`, shape: "line", width: 120 },
  { type: "Row", key: `skelR${n}`, gap: 12, children: [1, 2, 3].map((i) => ({ type: "Skeleton", key: `sk${n}c${i}`, shape: "card", flex: 1 })) },
] });
// franchise tiles (col:/qf: refs open a list, not a title page): a sideways scroll of tappable posters
const tile = (r, i) => ({ type: "Column", key: `tile-${r.id}-${i.id}`.replace(/[^A-Za-z0-9_-]/g, "_"), gap: 4, w: 120,
  onTap: { go: { browse: { ref: i.ref, title: i.title } } }, children: [
    { type: "Image", key: `tileImg-${r.id}-${i.id}`.replace(/[^A-Za-z0-9_-]/g, "_"), url: i.poster, fit: "cover", w: 120, h: 160, radius: "medium", alt: i.title, altEn: i.title },
    { type: "Text", key: `tileTxt-${r.id}-${i.id}`.replace(/[^A-Za-z0-9_-]/g, "_"), style: "caption", maxLines: 2, text: i.title, textEn: i.title }] });
const tiles = (r) => ({ type: "Column", key: "tiles-" + String(r.id).replace(/[^A-Za-z0-9_-]/g, "_"), gap: 8, children: [
  { type: "Text", key: "tilesT-" + String(r.id).replace(/[^A-Za-z0-9_-]/g, "_"), style: "h5", bold: true, text: r.title, textEn: r.titleEn || r.title },
  { type: "SingleChildScrollView", key: "tilesS-" + String(r.id).replace(/[^A-Za-z0-9_-]/g, "_"), direction: "horizontal", children: [{ type: "Row", key: "tilesR-" + String(r.id).replace(/[^A-Za-z0-9_-]/g, "_"), gap: 12, children: r.items.map((i) => tile(r, i)) }] }] });
const rail = (r) => r.tiles ? tiles(r) : ({ type: "titleRail", key: "rail-" + String(r.id).replace(/[^A-Za-z0-9_-]/g, "_"), title: r.title, titleEn: r.titleEn || r.title, ...(r.ref ? { ref: r.ref } : {}), items: r.items });

/** The nav entries as a sideways row of chips under the hero; the current section is filled with the accent. */
const chips = (section, side) => ({ type: "SingleChildScrollView", key: "navChips", direction: "horizontal", padding: { ...side, top: 12 }, children: [
  { type: "Row", key: "navChipsRow", gap: 8, children: SECTIONS.map((s) => ({ type: "Row", key: "chip-" + s.id, padding: { x: 16, y: 8 }, radius: "full",
    background: s.id === section ? "primary" : "surface", onTap: "nav." + s.id, children: [
      { type: "Text", key: `chipT-${s.id}`, style: "caption", bold: s.id === section, ...twin(s.es, s.en) }] })) }] });

export const RESOLVER = "xuper-plugin/kino-plugin-kino-resolver";
/** Kino tells the screen which `recommends` are installed (ctx.installed); without the resolver most servers cannot play. */
function resolverCard(ctx) {
  if (!(ctx && ctx.installed && ctx.installed[RESOLVER] === false)) return null;
  return { type: "Card", key: "resolverCard", variant: "filled", background: "surfaceVariant", radius: "large", padding: 16, fill: true, children: [
    { type: "Column", key: "resolverCol", gap: 8, children: [
      { type: "Text", key: "resolverTitle", style: "p", bold: true, text: "Instala Kino Resolver", textEn: "Install Kino Resolver" },
      { type: "Text", key: "resolverText", style: "caption", color: "muted", text: "Sin él la mayoría de servidores no carga y los videos tardan.", textEn: "Without it most servers do not load and videos are slow." },
      { type: "Button", key: "resolverBtn", variant: "primary", icon: "download", labelText: "Instalar Kino Resolver", labelTextEn: "Install Kino Resolver", onPressed: { go: { installPlugin: { repo: RESOLVER } } } },
    ] },
  ] };
}

/** The screen of a section from [data] (null while it is not in): skeletons, or a Retry banner when the load failed. */
export function sectionView(ctx, data, section) {
  const c = caps(ctx);
  const state = (ctx && ctx.state) || {};
  const side = { top: 0, bottom: 0, start: sp(16 + c.insets.left), end: sp(16 + c.insets.right) };
  const slides = data ? slidesOf(data, section) : [];
  const failed = !data && state.homeFailed === true;
  const head = slides.length ? heroView(ctx, slides) : data || failed ? { type: "Spacer", key: "heroGap", h: snap(c.insets.top + 56) } : heroSkeleton();
  const tvPage = section === "tv";
  const rows = tvPage ? [...tvControls(state), ...(tvContent(state) || (data ? rowsOf(data, section).map(rail) : [railSkeleton(1), railSkeleton(2)]))]
    : data ? rowsOf(data, section).map(rail)
    : failed ? [{ type: "MaterialBanner", key: "loadFailed", role: "error", text: "No pudimos cargar el catálogo.", textEn: "We could not load the catalog.",
      action: { label: "Reintentar", labelEn: "Retry", onTap: HOME_RETRY } }]
      : [railSkeleton(1), railSkeleton(2)];
  const body = { type: "SingleChildScrollView", key: "home-scroll", ...(c.immersive || (ctx && ctx.device === "tv") ? { positioned: { top: 0, left: 0, right: 0, bottom: 0 } } : { flex: 1 }), children: [
    head,
    ...(slides.length ? [chips(section, side)] : []),
    { type: "Column", key: "homeRows", gap: 24, padding: side, crossAxisAlignment: "stretch", children: [resolverCard(ctx), ...rows].filter(Boolean) },
    { type: "Spacer", key: "homeEnd", h: snap(c.insets.bottom + 16) },
  ] };
  return shell(ctx, { section, body, root: sectionRoot(state, section, !data && !failed), inset: false });
}

/** The section a stale or missing `state.section` falls back to. */
export const fromOf = (state) => (state && SECTIONS.some((s) => s.id === state.from) ? state.from : "home");

/** The menu the pill opens: the four verticals, the one it came from marked; Back returns there. */
export function menuView(ctx) {
  const c = caps(ctx);
  const from = fromOf(ctx && ctx.state);
  const tile = (s) => ({ type: "ListTile", key: "menu-" + s.id, leading: { type: "Icon", key: `menu-${s.id}-icon`, name: s.icon }, ...twin(s.es, s.en, "title"), onTap: "nav." + s.id,
    ...(s.id === from ? { trailing: { type: "Icon", key: `menu-${s.id}-here`, name: "check" } } : {}) });
  const body = { type: "SingleChildScrollView", key: "menu", flex: 1, padding: { top: 0, bottom: 0, start: sp(8 + c.insets.left), end: sp(8 + c.insets.right) }, children: [
    { type: "Text", key: "menuTitle", style: "h4", bold: true, padding: { x: 16, y: 8 }, ...twin("Menú", "Menu") },
    ...SECTIONS.map(tile),
  ] };
  return shell(ctx, { section: "menu", body, root: { onBack: "nav." + from } });
}
