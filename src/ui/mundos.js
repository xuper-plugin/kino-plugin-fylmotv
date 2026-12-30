// "Los mundos", the phone's Inicio once mundos.json.gz is kept (src/data/mundos.js): a hero of posters with the newest of each world,
// a mosaic of worlds, the collection of the day and a few rows; and the page of a world or of a day collection. Pure views.
import { caps } from "./caps.js";
import { shell, snap, sp, worldsHeader } from "./shell.js";
import { trendingOf } from "./hero.js";
import { railNode, coleccionesNode, moodsNode } from "./rows.js";
import { CLEAR, GLOW, SHADE } from "./worldart.js";
import { dayOf, findWorld, findDay, mundosFromRows } from "../data/mundos.js";
import { readHome } from "../data/home.js";
import { readColecciones } from "../data/colecciones.js";
import { hiddenSet } from "../data/rows.js";
import { channelRail } from "../live/card.js";
import { readLivePreview, liveCards } from "../live/live.js";

const MIN_SLIDES = 3;
const RAIL_MAX = 20;
const LIVE_MAX = 12; // channel cards are real nodes: all 20 of the preview, twice, would come near Kino's 600
const twin = (es, en, k = "text") => ({ [k]: es, [k + "En"]: en });
const FILL = { top: 0, left: 0, right: 0, bottom: 0 };
const titleGo = (c) => ({ go: { title: { ref: c.ref, kind: c.kind, id: c.id, title: c.title } } });
/** A picture that fills a w x h box of the drawing (its own aspect: Kino gives a picture with none 16:9, whatever its place). */
const img = (key, url, alt, w, h, extra) => ({ type: "Image", key, url, fit: "cover", aspect: `${w}:${h}`, alt, altEn: alt, ...extra });
const pct = (v) => `${Math.min(100, Math.round(v * 1e6) / 1e4)}%`;
/** The place x, y, w, h (in the drawing's dp) in a Stack that draws W x H of it: shares, so it scales with the phone's width. */
const place = (x, y, w, h, W, H) => ({ left: pct(x / W), top: pct(y / H), width: pct(w / W), height: pct(h / H) });
/** The cards the person has not seen fail lately. */
export const shown = () => { let h; try { h = hiddenSet(); } catch { h = new Set(); } return (c) => !h.has(c.id.slice(1)); };

/** `{ card, badge?, label, labelEn }`: the newest of each world, filled up to 3 with Tendencias. */
export function heroItems(m, data) {
  const ok = shown();
  if (m.hero) return m.hero.filter((s) => ok(s.card));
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

const HERO_W = 412, HERO_H = 364; // the drawing's
/** The drawing is a phone's and grows with its width: on a tablet, or a phone on its side, it stays a phone wide, in the middle. */
const PHONE = { fill: true, alignSelf: "center", maxWidth: { medium: 480, expanded: 480 } };
/**
 * The hero: a page a title, each drawing the whole picture (its poster in the middle, the one before and the one after peeking at
 * the sides, its label and name), so it is centred on any phone. Kino's own peeking pages (viewportFraction) are not: it takes the
 * fraction twice. A side poster is cropped to the 74 dp that show.
 */
function hero(slides) {
  const n = slides.length;
  const page = (s, i) => {
    const k = s.card.id, name = s.badge ? `${s.card.title} · ${s.badge}` : s.card.title;
    const side = (c, x, end) => ({ type: "Stack", key: `wSide${end ? "R" : "L"}-${k}`, opacity: 0.6, onTap: titleGo(c), positioned: place(x, 36, 74, 249, HERO_W, HERO_H),
      borderRadius: end ? { topStart: "large", bottomStart: "large", topEnd: "none", bottomEnd: "none" } : { topStart: "none", bottomStart: "none", topEnd: "large", bottomEnd: "large" },
      children: [img(`wSideImg${end ? "R" : "L"}-${k}`, c.poster, c.title, 74, 249)] });
    return { type: "Stack", key: "wSlide-" + k, fill: true, children: [
      img("wPage-" + k, GLOW, "", HERO_W, HERO_H),
      ...(n > 1 ? [side(slides[(i + n - 1) % n].card, 0, false), side(slides[(i + 1) % n].card, HERO_W - 74, true)] : []),
      { type: "Stack", key: "wPoster-" + k, radius: "large", border: { width: 2, color: "primary" }, onTap: titleGo(s.card), positioned: place(103, 4, 206, 309, HERO_W, HERO_H),
        children: [img("wImg-" + k, s.card.poster, s.card.title, 2, 3)] },
      { type: "Column", key: "wCaption-" + k, gap: 4, crossAxisAlignment: "center", positioned: { left: 16, right: 16, top: pct(297 / HERO_H) }, onTap: titleGo(s.card), children: [
        { type: "Row", key: "wPill-" + k, alignSelf: "center", background: "primary", radius: "full", padding: { x: 12, y: 4 }, children: [
          { type: "Text", key: "wPillT-" + k, style: "p", bold: true, maxLines: 1, ...twin(s.label, s.labelEn) }] },
        { type: "Text", key: "wName-" + k, style: "h4", bold: true, textAlign: "center", maxLines: 1, ...twin(name, name) },
      ] },
    ] };
  };
  if (n === 1) return { ...page(slides[0], 0), ...PHONE };
  // the pager's place is one page high: Kino's dots fall past it
  return { type: "Stack", key: "wHero", ...PHONE, children: [img("wHeroBox", GLOW, "", HERO_W, HERO_H),
    { type: "PageView", key: "wPages" + n, autoPlayMs: 6000, positioned: { top: 0, left: 0, right: 0, bottom: 0 }, children: slides.map(page) }] };
}

/** A world of the plain rows' page too: its id (`p_…`) is in no file. */
export const worldOf = (id) => findWorld(id) || mundosFromRows(readHome()).worlds.find((w) => w.id === id) || null;
/** A grey block where a picture or a line will be; it needs an `h` of Kino's scale (else it is drawn 80 dp high). */
export const grey = (key, positioned, h) => ({ type: "Skeleton", key, shape: "block", h, positioned });
/** The mosaic while nothing is known: six grey tiles in the design's places. */
export const WAITING = Array.from({ length: 6 }, (_, wait) => ({ wait }));

/** One tile of the mosaic, w x h of the drawing: its picture, the shade and the title at the bottom left. */
function tile(w, box, width, height, { picture = w.backdrop, big = false } = {}) {
  if (w.wait !== undefined) return grey("wWait" + w.wait, box, height >= 150 ? 160 : 96);
  const k = "w-" + w.id;
  return { type: "Stack", key: k, radius: "large", onTap: "world." + w.id, positioned: box, children: [
    img(k + "Img", picture, w.title, width, height),
    img(k + "Shade", SHADE, "", width, height, { positioned: FILL }),
    { type: "Column", key: k + "Text", positioned: { left: 13, right: 8, bottom: 10 }, children: [
      { type: "Text", key: k + "T", style: big ? "h2" : "h4", bold: true, maxLines: 2, ...twin(w.title, w.titleEn) },
      ...(w.sub ? [{ type: "Text", key: k + "S", style: "caption", color: "primary", maxLines: 1, ...twin(w.sub, w.subEn) }] : []),
    ] },
  ] };
}

const FULL = 380, HALF = 185, GAP = 10, WIDE_H = 150, SMALL_H = 100, TALL_H = SMALL_H * 2 + GAP;
/** The first world across, the second tall beside two, the rest two by two (a last one alone, across). */
function mosaic(worlds) {
  const [first, tall, ...rest] = worlds;
  const spots = [[first, 0, 0, FULL, WIDE_H, { big: true }]];
  let y = WIDE_H + GAP;
  if (tall) {
    spots.push([tall, 0, y, HALF, TALL_H, { picture: tall.poster || tall.backdrop }]);
    rest.splice(0, 2).forEach((w, i) => spots.push([w, HALF + GAP, y + i * (SMALL_H + GAP), HALF, SMALL_H]));
    y += TALL_H + GAP;
  }
  for (let i = 0; i < rest.length; i += 2, y += SMALL_H + GAP) {
    if (!rest[i + 1]) spots.push([rest[i], 0, y, FULL, SMALL_H]);
    else [rest[i], rest[i + 1]].forEach((w, j) => spots.push([w, j * (HALF + GAP), y, HALF, SMALL_H]));
  }
  const H = y - GAP;
  return { type: "Column", key: "wMosaic", gap: 12, children: [
    { type: "Text", key: "wMosaicT", style: "h3", bold: true, ...twin("¿A qué mundo entramos hoy?", "Which world today?") },
    { type: "Stack", key: "wTiles", ...PHONE, children: [img("wTilesBox", CLEAR, "", FULL, H),
      ...spots.map(([w, x, top, width, height, opts]) => tile(w, place(x, top, width, height, FULL, H), width, height, opts))] }] };
}

export const lowerFirst = (s) => (s.length > 1 && s[1] === s[1].toLowerCase() ? s[0].toLowerCase() + s.slice(1) : s);
/** The collection of the day: its picture (380 x 170), and its posters mounted 58 dp over it. */
function daily(c, ok) {
  const poster = (t) => ({ type: "Stack", key: "wDay-" + t.id, radius: "medium", border: { width: 2, color: "onPrimary" }, onTap: titleGo(t), children: [
    img("wDayImg-" + t.id, t.poster, t.title, 2, 3, { h: 160, radius: "medium" })] });
  return { type: "Column", key: "wDaily", gap: 12, children: [
    { type: "Text", key: "wDayT", style: "h3", bold: true, ...twin("Colección del día: " + lowerFirst(c.title), "Today's collection: " + lowerFirst(c.titleEn)) },
    { type: "Stack", key: "wDayBox", ...PHONE, children: [
      img("wDayH", CLEAR, "", FULL, 286),
      // the press is on a box around the picture: Kino takes none on an Image
      { type: "Stack", key: "wDayBgBox", radius: "large", onTap: "day." + c.id, positioned: { top: 0, left: 0, right: 0 },
        children: [img("wDayBg", c.backdrop, c.title, FULL, 170, { radius: "large" })] },
      { type: "SingleChildScrollView", key: "wDayRow", direction: "horizontal", gap: 8, padding: { start: 12, end: 12 }, positioned: { top: pct(112 / 286), left: 0, right: 0 },
        children: c.items.filter(ok).slice(0, 10).map(poster) },
    ] },
  ] };
}

/** What goes under the hero, in order. `data` is the home's (null while it loads). */
function rows(m, data, ok, notes) {
  const by = (id) => (data ? data.rows.find((r) => r.id === id) : null);
  const rail = (id, opts) => { const r = by(id); return r && r.items.length ? [railNode(r, opts)] : []; };
  const pv = readLivePreview();
  const live = (id, es, en, l, more) => { const i = pv ? liveCards(l).slice(0, LIVE_MAX) : []; return i.length ? [channelRail(id, es, en, i, more)] : []; };
  const worldRail = (w) => {
    const r = w.rows[0], items = r.items.filter(ok).slice(0, RAIL_MAX);
    const name = (t, row) => (row && row !== t ? `${t} · ${row}` : t);
    return items.length ? [railNode({ id: "world_" + w.id, title: name(w.title, r.title), titleEn: name(w.titleEn, r.titleEn), ref: r.ref, items })] : [];
  };
  const day = dayOf(m);
  const cols = (readColecciones() || []).filter((c) => c.poster);
  return [
    ...rail("seen", { wide: true }),
    ...(m.worlds.length ? [mosaic(m.worlds)] : []),
    ...notes,
    // from the plain rows: its mood tiles, and the rows no world could take
    ...(m.plain && data ? [moodsNode()] : []),
    ...(m.loose || []).map((r) => railNode(r)),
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
 * The body of Inicio. `line`: the import's thin line, under the hero; `top`: what goes under the mosaic (the invite); `tail`: what stands for the
 * rows that are not in yet.
 */
export function worldsBody(ctx, m, data, { line = [], top = [], tail = [] } = {}) {
  const c = caps(ctx);
  const slides = m ? heroItems(m, data) : [];
  const { start, end } = sides(c);
  const head = !m ? (tail.length ? [] : [waitingHero()]) : slides.length ? [hero(slides)] : [];
  const under = m ? rows(m, data, shown(), top) : tail.length ? [] : [mosaic(WAITING)];
  // a list: Kino draws only what shows. It loads four pictures at a time, first come first served: with every row drawn at once the
  // hero stayed grey for seconds. A list places no item across itself: a Column does it for the hero.
  return { type: "ListView", key: "home-scroll", ...(c.immersive ? { positioned: FILL } : { flex: 1 }), items: [
    ...(c.immersive ? [worldsHeader(ctx)] : []),
    ...(head.length ? [{ type: "Column", key: "wHeroRow", fill: true, children: head }] : []),
    ...[...line, ...under, ...tail].map((n) => ({ ...n, fill: true, margin: { top: 16, start, end } })),
    { type: "Spacer", key: "home-scrollEnd", h: snap(c.insets.bottom + 16) },
  ] };
}

/** The hero's own shape while it loads: the poster in the middle, its pill and its name. */
const waitingHero = () => ({ type: "Stack", key: "wWaitHero", ...PHONE, children: [img("wHeroBox", GLOW, "", HERO_W, HERO_H),
  grey("wWaitPoster", place(103, 4, 206, 309, HERO_W, HERO_H), 320), grey("wWaitPill", place(146, 300, 120, 24, HERO_W, HERO_H), 24),
  grey("wWaitName", place(106, 332, 200, 24, HERO_W, HERO_H), 24)] });

/** The page of a world (state.world) or of a day collection (state.day): its picture with the title, then its rows, or a grid. */
export function worldView(ctx) {
  const state = (ctx && ctx.state) || {};
  const c = caps(ctx);
  const w = state.day ? findDay(state.day) : worldOf(state.world);
  const root = { onBack: "nav.home" };
  if (!w) {
    return shell(ctx, { section: "world", root, body: { type: "Column", key: "wMiss", flex: 1, padding: 16, children: [
      { type: "Text", key: "wMissT", color: "muted", ...twin("No encontramos esta colección.", "We could not find this collection.") }] } });
  }
  const ok = shown();
  const head = { type: "Stack", key: "wTop", ...PHONE, children: [
    img("wTopImg", w.backdrop, w.title, 412, 220),
    img("wTopShade", SHADE, "", 412, 220, { positioned: FILL }),
    { type: "Column", key: "wTopText", positioned: { left: sp(16 + c.insets.left), right: 16, bottom: 12 }, children: [
      { type: "Text", key: "wTitle", style: "h3", bold: true, maxLines: 2, ...twin(w.title, w.titleEn) },
      ...(w.sub ? [{ type: "Text", key: "wSub", style: "caption", color: "primary", ...twin(w.sub, w.subEn) }] : []),
    ] },
  ] };
  const list = w.rows || [{ items: w.items }];
  let body;
  if (list.length === 1 && !list[0].ref) {
    body = { type: "Column", key: "wPage", gap: 12, ...(c.immersive ? { positioned: FILL } : { flex: 1 }), children: [
      head, { type: "titleGrid", key: "wGrid", items: list[0].items.filter(ok), columns: 3, flex: 1, done: true }] };
  } else {
    body = scroll(c, "wPage", [head, { type: "Column", key: "wRows", gap: 16, padding: { ...sides(c), top: 12 }, crossAxisAlignment: "stretch",
      children: list.map((r) => ({ type: "titleRail", key: "wr-" + r.id, title: r.title, titleEn: r.titleEn, ...(r.ref ? { ref: r.ref } : {}), items: r.items.filter(ok) })) }]);
  }
  return shell(ctx, { section: "world", body, root, inset: false, bare: true });
}
