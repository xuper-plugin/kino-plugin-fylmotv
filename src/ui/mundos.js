// "Los mundos", the phone's Inicio once mundos.json.gz is kept (src/data/mundos.js): a hero of posters with the newest of each world,
// a mosaic of worlds, the collection of the day and a few rows; and the page of a world or of a day collection. Pure views.
import { caps } from "./caps.js";
import { shell, snap, sp, worldsHeader } from "./shell.js";
import { trendingOf } from "./hero.js";
import { railNode, coleccionesNode } from "./rows.js";
import { GLOW, SHADE } from "./worldart.js";
import { dayOf, findWorld, findDay } from "../data/mundos.js";
import { readColecciones } from "../data/colecciones.js";
import { hiddenSet } from "../data/rows.js";
import { channelRail } from "../live/card.js";
import { readLivePreview, liveCards } from "../live/live.js";

const MIN_SLIDES = 3;
const RAIL_MAX = 20;
const LIVE_MAX = 12; // channel cards are real nodes: all 20 of the preview, twice, would come near Kino's 600
const HERO_H = 352;
const twin = (es, en, k = "text") => ({ [k]: es, [k + "En"]: en });
const FILL = { top: 0, left: 0, right: 0, bottom: 0 };
const titleGo = (c) => ({ go: { title: { ref: c.ref, kind: c.kind, id: c.id, title: c.title } } });
const img = (key, url, alt, extra) => ({ type: "Image", key, url, fit: "cover", alt, altEn: alt, ...extra });
/** A box's own height: Kino's sizes are a scale, so an odd one is the sum of two of them. */
const strut = (key, ...hs) => ({ type: "Column", key, fill: true, children: hs.map((h, i) => ({ type: "SizedBox", key: key + i, h })) });
/** The cards the person has not seen fail lately. */
const shown = () => { let h; try { h = hiddenSet(); } catch { h = new Set(); } return (c) => !h.has(c.id.slice(1)); };

/** `{ card, badge?, label, labelEn }`: the newest of each world, filled up to 3 with Tendencias. */
export function heroItems(m, data) {
  const ok = shown();
  const out = m.fresh.filter((f) => ok(f.card)).map((f) => {
    const w = m.worlds.find((x) => x.id === f.world);
    const low = (s) => s.replace(/^Series /, "series ");
    return { card: f.card, badge: f.badge, label: "Nuevo en " + low(w.title), labelEn: "New in " + w.titleEn };
  });
  for (const c of data ? trendingOf(data) : []) {
    if (out.length >= MIN_SLIDES) break;
    if (c.poster && !out.some((s) => s.card.id === c.id)) out.push({ card: c, label: "En tendencia", labelEn: "Trending" });
  }
  return out;
}

// The pages are 0.52 of the width: on a 412 dp phone the middle poster is 206 wide, its neighbours 166 and they peek at the sides.
function hero(state, slides) {
  const n = slides.length;
  const first = n >= MIN_SLIDES ? 1 : 0; // so there is a neighbour on each side from the first look
  const asked = Math.trunc(Number(state.heroAt ?? first));
  const at = asked >= 0 && asked < n ? asked : first;
  const page = (s, i) => {
    const mid = i === at, side = mid ? 4 : 24;
    return { type: "Stack", key: "wSlide-" + s.card.id, onTap: titleGo(s.card), children: [
      { type: "Stack", key: "wPoster-" + s.card.id, radius: "large", ...(mid ? { border: { width: 2, color: "primary" } } : { opacity: 0.6 }), animate: { duration: 250 },
        positioned: { left: side, right: side, top: mid ? 4 : 36, height: mid ? 309 : 249 },
        children: [img("wImg-" + s.card.id, s.card.poster, s.card.title, { radius: "large", positioned: FILL })] },
    ] };
  };
  const cur = slides[at];
  const name = cur.badge ? `${cur.card.title} · ${cur.badge}` : cur.card.title;
  return { type: "Stack", key: "wHero", fill: true, children: [
    strut("wHeroH", 320, 32),
    img("wGlow", GLOW, "", { positioned: FILL }),
    { type: "PageView", key: "wPages" + n, viewportFraction: 0.52, initialPage: first, ...(n > 1 ? { autoPlayMs: 6000 } : {}), onPageChanged: "wPage",
      positioned: { top: 0, left: 0, right: 0, height: HERO_H }, children: slides.map(page) },
    { type: "Column", key: "wCaption", gap: 8, crossAxisAlignment: "center", positioned: { left: 16, right: 16, top: 292 }, onTap: titleGo(cur.card), children: [
      { type: "Row", key: "wPill", alignSelf: "center", background: "primary", radius: "full", padding: { x: 12, y: 4 }, children: [
        { type: "Text", key: "wPillT", style: "label", bold: true, maxLines: 1, ...twin(cur.label, cur.labelEn) }] },
      { type: "Text", key: "wName", style: "h5", bold: true, textAlign: "center", maxLines: 1, ...twin(name, name) },
    ] },
  ] };
}

/** One tile of the mosaic: its picture, the shade and the title at the bottom left. */
function tile(w, heights, { picture = w.backdrop, big = false, pad } = {}) {
  const k = "w-" + w.id;
  return { type: "Stack", key: k, fill: true, radius: "large", onTap: "world." + w.id, children: [
    pad ? { ...strut(k + "H", ...heights), padding: { bottom: pad } } : strut(k + "H", ...heights),
    img(k + "Img", picture, w.title, { radius: "large", positioned: FILL }),
    img(k + "Shade", SHADE, "", { radius: "large", positioned: FILL }),
    { type: "Column", key: k + "Text", positioned: { left: 13, right: 8, bottom: 10 }, children: [
      { type: "Text", key: k + "T", style: big ? "h3" : "h5", bold: true, maxLines: 2, ...twin(w.title, w.titleEn) },
      ...(w.sub ? [{ type: "Text", key: k + "S", style: "label", color: "primary", maxLines: 1, ...twin(w.sub, w.subEn) }] : []),
    ] },
  ] };
}

const flexed = (n) => ({ ...n, flex: 1 });
const half = (w) => flexed(tile(w, [96], { pad: 4 })); // 100 dp

/** The first world across, the second tall beside two, the rest two by two. */
function mosaic(worlds) {
  const [a, b, c, d, ...rest] = worlds;
  const pair = (l, i) => ({ type: "Row", key: "wRow" + i, gap: 8, children: [half(l[0]), l[1] ? half(l[1]) : { type: "Spacer", key: "wOdd", flex: 1 }] });
  const rows = [];
  if (a) rows.push(tile(a, [120, 32], { big: true }));
  if (b) {
    rows.push({ type: "Row", key: "wRowTall", gap: 8, crossAxisAlignment: "start", children: [
      flexed(tile(b, [200], { picture: b.poster || b.backdrop, pad: 8 })), // two tiles and their gap
      { type: "Column", key: "wCol", flex: 1, gap: 8, children: [c, d].filter(Boolean).map((w) => tile(w, [96], { pad: 4 })) },
    ] });
  }
  for (let i = 0; i < rest.length; i += 2) rows.push(pair(rest.slice(i, i + 2), i));
  return { type: "Column", key: "wMosaic", gap: 8, children: [
    { type: "Text", key: "wMosaicT", style: "h4", bold: true, ...twin("¿A qué mundo entramos hoy?", "Which world today?") }, ...rows] };
}

const lowerFirst = (s) => (s.length > 1 && s[1] === s[1].toLowerCase() ? s[0].toLowerCase() + s.slice(1) : s);
/** The collection of the day: its picture, and its posters mounted 58 dp over it. */
function daily(c, ok) {
  const poster = (t) => ({ type: "Stack", key: "wDay-" + t.id, radius: "medium", border: { width: 2, color: "onPrimary" }, onTap: titleGo(t), children: [
    img("wDayImg-" + t.id, t.poster, t.title, { aspect: "2:3", h: 160, radius: "medium" })] });
  return { type: "Column", key: "wDaily", gap: 8, children: [
    { type: "Text", key: "wDayT", style: "h5", bold: true, ...twin("Colección del día: " + lowerFirst(c.title), "Today's collection: " + lowerFirst(c.titleEn)) },
    { type: "Stack", key: "wDayBox", fill: true, children: [
      strut("wDayH", 240, 32), // 170 of picture + the 104 of poster under it
      img("wDayBg", c.backdrop, c.title, { radius: "large", onTap: "day." + c.id, positioned: { top: 0, left: 0, right: 0, height: 170 } }),
      { type: "SingleChildScrollView", key: "wDayRow", direction: "horizontal", gap: 8, positioned: { top: 112, left: 14, right: 0, height: 164 },
        children: c.items.filter(ok).slice(0, 10).map(poster) },
    ] },
  ] };
}

/** Sections 4 to 7: under the invite, in order. `data` is the home's (null while it loads). */
function rows(m, data, ok) {
  const by = (id) => (data ? data.rows.find((r) => r.id === id) : null);
  const rail = (id, opts) => { const r = by(id); return r && r.items.length ? [railNode(r, opts)] : []; };
  const pv = readLivePreview();
  const live = (id, es, en, l, more) => { const i = pv ? liveCards(l).slice(0, LIVE_MAX) : []; return i.length ? [channelRail(id, es, en, i, more)] : []; };
  const worldRail = (w) => {
    const r = w.rows[0], items = r.items.filter(ok).slice(0, RAIL_MAX);
    const name = (t, row) => (row && row !== t ? `${t} · ${row}` : t);
    return items.length ? [railNode({ id: "world_" + w.id, title: name(w.title, r.title), titleEn: name(w.titleEn, r.titleEn), items })] : [];
  };
  const day = dayOf(m);
  const cols = (readColecciones() || []).filter((c) => c.poster);
  return [
    ...rail("seen", { wide: true }),
    mosaic(m.worlds),
    ...(day ? [daily(day, ok)] : []),
    ...live("rail-live_tv", "TV en vivo", "Live TV", pv && pv.tv, "nav.tv"),
    ...rail("home.4"),
    ...m.worlds.slice(0, 3).flatMap(worldRail),
    ...(cols.length ? [coleccionesNode(cols, ["Sagas", "Sagas"])] : []),
    ...live("rail-live_radio", "Radio", "Radio", pv && pv.radio, "nav.radio"),
    ...rail("home.5"),
  ];
}

const sides = (c) => ({ top: 0, bottom: 0, start: sp(16 + c.insets.left), end: sp(16 + c.insets.right) });
const scroll = (c, key, children) => ({ type: "SingleChildScrollView", key, ...(c.immersive ? { positioned: FILL } : { flex: 1 }), children: [
  ...children, { type: "Spacer", key: key + "End", h: snap(c.insets.bottom + 16) }] });

/**
 * The body of Inicio. `top`: what goes between the hero and the rows (the import line, the invite); `tail`: what stands for the
 * rows that are not in yet.
 */
export function worldsBody(ctx, m, data, { top = [], tail = [] } = {}) {
  const c = caps(ctx);
  const slides = heroItems(m, data);
  return scroll(c, "home-scroll", [
    ...(c.immersive ? [worldsHeader(ctx)] : []),
    ...(slides.length ? [hero((ctx && ctx.state) || {}, slides)] : []),
    { type: "Column", key: "homeRows", gap: 16, padding: { ...sides(c), top: 16 }, crossAxisAlignment: "stretch",
      children: [...top, ...rows(m, data, shown()), ...tail] },
  ]);
}

/** The page of a world (state.world) or of a day collection (state.day): its picture with the title, then its rows, or a grid. */
export function worldView(ctx) {
  const state = (ctx && ctx.state) || {};
  const c = caps(ctx);
  const w = state.day ? findDay(state.day) : findWorld(state.world);
  const root = { onBack: "nav.home" };
  if (!w) {
    return shell(ctx, { section: "world", root, body: { type: "Column", key: "wMiss", flex: 1, padding: 16, children: [
      { type: "Text", key: "wMissT", color: "muted", ...twin("No encontramos esta colección.", "We could not find this collection.") }] } });
  }
  const ok = shown();
  const head = { type: "Stack", key: "wTop", fill: true, children: [
    { ...strut("wTopH", 200), padding: { top: 4, bottom: 16 } }, // 220 dp
    img("wTopImg", w.backdrop, w.title, { positioned: FILL }),
    img("wTopShade", SHADE, "", { positioned: FILL }),
    { type: "Column", key: "wTopText", positioned: { left: sp(16 + c.insets.left), right: 16, bottom: 12 }, children: [
      { type: "Text", key: "wTitle", style: "h3", bold: true, maxLines: 2, ...twin(w.title, w.titleEn) },
      ...(w.sub ? [{ type: "Text", key: "wSub", style: "caption", color: "primary", ...twin(w.sub, w.subEn) }] : []),
    ] },
  ] };
  const list = w.rows || [{ items: w.items }];
  let body;
  if (list.length === 1) {
    body = { type: "Column", key: "wPage", gap: 12, ...(c.immersive ? { positioned: FILL } : { flex: 1 }), children: [
      head, { type: "titleGrid", key: "wGrid", items: list[0].items.filter(ok), columns: 3, flex: 1, done: true }] };
  } else {
    body = scroll(c, "wPage", [head, { type: "Column", key: "wRows", gap: 16, padding: { ...sides(c), top: 12 }, crossAxisAlignment: "stretch",
      children: list.map((r) => ({ type: "titleRail", key: "wr-" + r.id, title: r.title, titleEn: r.titleEn, items: r.items.filter(ok) })) }]);
  }
  return shell(ctx, { section: "world", body, root, inset: false, bare: true });
}
