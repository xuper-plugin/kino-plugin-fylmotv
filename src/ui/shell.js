// The Cine frame every FYLMOTV screen sits in (same structure as MegaVideo's): bar-less when Kino can draw it (`caps` has
// "immersive"), a merged bar when it cannot.
//   phone, immersive  full screen: a floating pill "FYLMOTV ▾" top-left opens the menu, Search top-right left of Kino's Close.
//   phone, degraded   one AppBar merged into Kino's (back arrow, wordmark, menu and Search).
//   tv                a top nav of tabs (FYLMOTV · Inicio · Películas · Series · TV · Radio · Buscar).
import { caps } from "./caps.js";
import { scrimTop, wordmark, WORDMARK_ASPECT } from "./brand.js";

const PILL_TOP = 8; // dp under the status bar
const PILL_H = 48;
const SEARCH_RIGHT = 56; // Kino's 40 dp Close sits at the corner, Search to its left
const TV_RIGHT = 96;
const SIZES = [16, 24, 32, 40, 48, 64, 80, 96, 120, 160, 200, 240, 320, 400, 480, 560, 640]; // Kino's size scale
const SPACES = [0, 4, 8, 12, 16, 24, 32, 48]; // Kino's spacing scale
/** The smallest size of Kino's scale that is at least `n` dp. */
export const snap = (n) => SIZES.find((x) => x >= n) || SIZES[SIZES.length - 1];
/** The smallest step of Kino's spacing scale that is at least `n` dp. */
export const sp = (n) => { const v = SPACES.find((x) => x >= n); return v === undefined ? SPACES[SPACES.length - 1] : v; };

/** The four verticals, in order; `id` is the section (state.section) and the event is "nav." + id. */
export const SECTIONS = [
  { id: "home", icon: "home", es: "Inicio", en: "Home" },
  { id: "movies", icon: "movie", es: "Películas", en: "Movies" },
  { id: "series", icon: "tv", es: "Series", en: "Series" },
  { id: "tv", icon: "live_tv", es: "TV", en: "TV" },
  { id: "radio", icon: "radio", es: "Radio", en: "Radio" },
];
const BASE_COUNT = SECTIONS.length;
/** Sets the sections home.json adds after the base ones (animacion, anime, ...); [] drops them. Mutates SECTIONS in place. */
export function setFeedSections(extra) {
  const ids = new Set(SECTIONS.slice(0, BASE_COUNT).map((s) => s.id));
  SECTIONS.length = BASE_COUNT;
  for (const s of extra || []) if (/^[a-z0-9]+$/.test(s.id) && !ids.has(s.id)) { ids.add(s.id); SECTIONS.push(s); }
}
/** The section a "nav.<section>" event names, or null for any other event. */
export const navSection = (name) => {
  const m = typeof name === "string" ? /^nav\.([a-z0-9]+)$/.exec(name) : null;
  return m && (m[1] === "menu" || SECTIONS.some((s) => s.id === m[1])) ? m[1] : null;
};
/** Whether [id] is a section a screen can be on (the menu included). */
export const isSection = (id) => id === "menu" || SECTIONS.some((s) => s.id === id);

const twin = (es, en, k = "labelText") => ({ [k]: es, [k + "En"]: en });
const searchGo = (c) => (c.searchHere ? { go: { search: { q: "" } } } : { go: { searchScreen: true } });
const mark = (h) => ({ type: "Image", key: "wordmark", url: wordmark(), aspect: WORDMARK_ASPECT, fit: "contain", h, alt: "FYLMOTV", altEn: "FYLMOTV" });
const iconButton = (key, icon, es, en, onPressed) => ({ type: "IconButton", key, icon, ...twin(es, en), ...twin(es, en, "tooltip"), onPressed });

function pill(top, left) {
  return { type: "Row", key: "menuPill", gap: 4, crossAxisAlignment: "center", padding: { top: 0, bottom: 0, start: 12, end: 8 }, h: PILL_H,
    radius: "full", background: "surface", onTap: "nav.menu", ...twin("Menú", "Menu", "tooltip"), positioned: { top, left },
    children: [mark(24), { type: "Icon", key: "pillChevron", name: "expand_more" }] };
}
function searchHolder(top, right, SEARCH) {
  return { type: "Stack", key: "searchHolder", w: PILL_H, h: PILL_H, radius: "full", background: "surface", positioned: { top, right },
    children: [iconButton("searchButton", "search", "Buscar", "Search", SEARCH)] };
}
function tvNav(section, SEARCH) {
  const tabs = SECTIONS.map((s) => ({ value: s.id, ...twin(s.es, s.en, "label") }));
  return { type: "Row", key: "tvNav", gap: 8, crossAxisAlignment: "center", children: [
    { ...mark(32), key: "tvWordmark" },
    { type: "tabs", key: "tvTabs", flex: 1, divider: false, onChange: "nav", tabs, ...(SECTIONS.some((s) => s.id === section) ? { value: section } : {}) },
    iconButton("nav-search", "search", "Buscar", "Search", SEARCH),
  ] };
}

/**
 * The frame around `body` (a node or a list of nodes) for [section]. `inset: false` lets the body run under the floating controls
 * (a hero edge to edge); the default pads the top so the first row clears the pill, Search and the status bar. `root` adds fields to
 * the root Scaffold (timers, onBack).
 */
export function shell(ctx, { section = "home", body, root = {}, inset = true } = {}) {
  const c = caps(ctx);
  const SEARCH = searchGo(c);
  const tv = ctx && ctx.device === "tv";
  const nodes = Array.isArray(body) ? body : [body];
  const { insets } = c;
  const top = insets.top + PILL_TOP;
  const fill = { top: 0, left: 0, right: 0, bottom: 0 };

  if (c.immersive || (tv && !inset)) {
    const head = tv ? PILL_TOP + 56 : top + PILL_H + PILL_TOP;
    const content = inset ? [{ type: "Column", key: "cineBody", positioned: fill, children: [
      { type: "Spacer", key: "cineTop", h: snap(head) },
      { type: "Column", key: "cineContent", flex: 1, padding: { start: sp(insets.left), end: sp(insets.right), bottom: sp(insets.bottom) }, children: nodes }] }] : nodes;
    const floating = tv
      ? [{ ...tvNav(section, SEARCH), positioned: { top: PILL_TOP + insets.top, left: 48 + insets.left, right: TV_RIGHT + insets.right } }]
      : [pill(top, insets.left + 12), searchHolder(top, insets.right + SEARCH_RIGHT, SEARCH)];
    const topScrim = tv ? [{ type: "Image", key: "tvScrimTop", url: scrimTop(), fit: "cover", alt: "", altEn: "", h: snap(140 + insets.top), positioned: { top: 0, left: 0, right: 0, height: snap(140 + insets.top) } }] : [];
    return { type: "Scaffold", ...(c.immersive ? { immersive: true } : {}), ...root, body: { type: "Stack", key: "cine", children: [...topScrim, ...content, ...floating] } };
  }
  if (tv) return { type: "Scaffold", ...root, body: { type: "Column", key: "cine", children: [tvNav(section, SEARCH), { type: "Column", key: "cineContent", flex: 1, children: nodes }] } };
  const appBar = { type: "AppBar", mergeWithKinoBar: true, dense: true, divider: false,
    leading: { type: "IconButton", key: "close", icon: "arrow_back", ...twin("Atrás", "Back"), onPressed: root.onBack || { go: { close: true } } },
    title: mark(32), actions: [iconButton("menuButton", "list", "Menú", "Menu", "nav.menu"), iconButton("searchButton", "search", "Buscar", "Search", SEARCH)] };
  return { type: "Scaffold", ...root, appBar, body: { type: "Column", key: "cine", children: nodes } };
}
