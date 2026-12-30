// "Los mundos" on the TV: a fixed, faint backdrop and, over it, one page that scrolls: the entry (the section bar inside it), the
// mosaic of worlds, the collection of the day and a few rows; and the page of a world or of a day collection. Pure views, in the
// drawing's 960 x 540 dp. Focus is the point: every stop is a box with its own stable key, and what opens a page puts the focus
// back on that key.
import { caps } from "./caps.js";
import { searchGo } from "./shell.js";
import { importingRows, HOME_RETRY } from "./home.js";
import { lineOf, watchAction } from "./hero.js";
import { heroItems, shown, lowerFirst, grey, worldOf, WAITING } from "./mundos.js";
import { moodTiles } from "./rows.js";
import { readColecciones } from "../data/colecciones.js";
import { CLEAR, SHADE } from "./worldart.js";
import { TV_GLOW, TV_VEIL } from "./art.js";
import { nameOf } from "../genres.js";
import { dayOf, findDay } from "../data/mundos.js";
import { readLivePreview, liveCards } from "../live/live.js";

const W = 960, TOP_H = 356, SIDE = 48;
const POSTER_H = 160, WIDE_W = 214, WIDE_H = 120;
// every row draws all it holds: these keep the screen under Kino's 600 nodes
const ROW_MAX = 8, SEEN_MAX = 6, LIVE_MAX = 8, DAY_MAX = 10, PAGE_MAX = 20, PAGE_ROW = 7;
const FILL = { top: 0, left: 0, right: 0, bottom: 0 };

const twin = (es, en, k = "text") => ({ [k]: es, [k + "En"]: en });
const pct = (v) => `${Math.min(100, Math.round(v * 1e6) / 1e4)}%`;
const cut = (s) => (s.length > 80 ? s.slice(0, 79) + "…" : s); // Kino's tooltip limit
const img = (key, url, alt, aspect, extra) => ({ type: "Image", key, url, fit: "cover", aspect, alt, altEn: alt, ...extra });
const label = (key, es, en, extra) => ({ type: "Text", key, style: "caption", bold: true, maxLines: 1, ...twin(es, en), ...extra });
/** A press that opens a page: the focus is put on the pressed box first, so coming back lands on it. */
const open = (key, action) => ({ ui: [{ focus: key }], ...action });
const titleGo = (c) => ({ go: { title: { ref: c.ref, kind: c.kind, id: c.id, title: c.title } } });
/** Where a piece of the entry (W x TOP_H of the drawing) goes. */
const at = (x, width, top, height) => ({ left: pct(x / W), width: pct(width / W), top: pct(top / TOP_H), height: pct(height / TOP_H) });
const focusData = (c, sub = "", subEn = sub) => ({ ...(c.backdrop ? { backdrop: c.backdrop } : {}), title: c.title, titleEn: c.titleEn || c.title, subtitle: sub, subtitleEn: subEn });

/** A focusable box of exactly the picture: the poster alone (its name in Kino's hint), or the wide picture with its name on a shade. */
function card(data, key, c, { wide = false, width } = {}) {
  const art = (wide ? c.backdrop || c.poster : c.poster || c.backdrop) || CLEAR;
  const radius = wide ? "large" : "medium";
  const l = lineOf(data, c);
  const badge = c.badge || (c.badges && c.badges[0]);
  const sub = [l.sub, badge].filter(Boolean).join(" · "), subEn = [l.subEn, badge && badge.replace(/^T(?=\d)/, "S")].filter(Boolean).join(" · ");
  return { type: "Stack", key, radius, onTap: open(key, titleGo(c)), focusData: focusData(c, sub, subEn),
    ...(wide ? {} : { tooltip: cut(`${c.title} · ${sub}`), tooltipEn: cut(`${c.title} · ${subEn}`) }), children: [
      img(key + "-i", art, c.title, wide ? `${WIDE_W}:${WIDE_H}` : "2:3", { radius, ...(wide ? { h: WIDE_H } : width ? { w: width } : { h: POSTER_H }) }),
      ...(wide ? [img(key + "-s", SHADE, "", `${WIDE_W}:${WIDE_H}`, { radius, positioned: FILL }),
        label(key + "-t", c.title, c.title, { positioned: { left: 13, right: 13, bottom: 9 } })] : []),
    ] };
}

/** A live channel as a wide card: its logo whole on a surface, its name under it. */
function channel(ch) {
  const key = "wtLive-" + String(ch.id || ch.ref).replace(/[^A-Za-z0-9_-]/g, "_");
  const name = ch.title || "";
  return { type: "Stack", key, radius: "large", background: "surface", focusData: { title: name, titleEn: name, subtitle: "En vivo", subtitleEn: "Live" },
    onTap: open(key, { go: { title: { ref: ch.ref, kind: "live", id: ch.id, title: name } } }), children: [
      img(key + "-b", CLEAR, "", `${WIDE_W}:${WIDE_H}`, { h: WIDE_H }),
      ...(ch.poster ? [img(key + "-i", ch.poster, name, "2:1", { fit: "contain", positioned: { top: 16, left: 16, right: 16, height: 64 } })] : []),
      label(key + "-t", name, name, { textAlign: "center", positioned: { left: 8, right: 8, bottom: 9 } }),
    ] };
}

/** A sideways row: its cells are children of a real Row, the only way Kino keeps the column going Up and Down. */
const strip = (key, cells) => ({ type: "SingleChildScrollView", key: key + "-row", direction: "horizontal", children: [
  { type: "Row", key: key + "-strip", gap: 12, padding: { start: SIDE, end: SIDE }, children: cells }] });
const heading = (key, es, en, style = "h4") => ({ type: "Text", key, style, bold: true, padding: { top: 8, bottom: 8, start: SIDE, end: SIDE }, ...twin(es, en) });
const section = (key, es, en, cells) => (cells.length ? [heading(key + "-title", es, en), strip(key, cells)] : []);

/** The section bar, inside the entry so it scrolls away with it: the name left, the sections as text right. */
function bar(c) {
  const search = searchGo(c);
  const items = [
    ["search", "Buscar", "Search", typeof search === "string" ? search : open("tvNav-search", search)],
    ["home", "Inicio", "Home", "nav.home"],
    ["movies", "Películas", "Movies", "nav.kind.m"],
    ["series", "Series", "Series", "nav.kind.s"],
    ["anime", "Anime", "Anime", "nav.cat.1"],
    ["live", "En vivo", "Live", "nav.tv"],
    ["menu", "Menú", "Menu", "nav.menu"],
  ];
  const word = (key, text, extra) => ({ type: "Text", key, style: "h4", bold: true, text, textEn: text, ...extra });
  return [
    { type: "Row", key: "tvMark", positioned: { top: 20, left: SIDE }, children: [word("tvMarkA", "FYLMO"), word("tvMarkB", "TV", { color: "primary" })] },
    // a Row, for the same reason as the strips
    { type: "Row", key: "tvNav", gap: 4, positioned: { top: 18, right: SIDE - 8 }, children: items.map(([id, es, en, onTap]) => ({ type: "Stack", key: "tvNav-" + id, radius: "medium", onTap, children: [
      { type: "Row", key: `tvNav-${id}-b`, padding: { x: 8, y: 8 }, children: [label(`tvNav-${id}-t`, es, en, id === "home" ? {} : { opacity: 0.7 })] },
      ...(id === "home" ? [{ type: "Row", key: "tvNavLine", background: "primary", positioned: { left: 8, right: 8, bottom: 2, height: 3 } }] : []),
    ] })) },
  ];
}

/** "Temporada 1, capítulo 2 · Fantasía": the episode (or the type and year) and the genre the home knows. */
function entryLine(data, s) {
  const c = s.card, m = /^T(\d+)\s*·\s*E(\d+)$/.exec(s.badge || "");
  const g = data && data.genre && data.genre[c.id];
  const first = m ? [`Temporada ${m[1]}, capítulo ${m[2]}`, `Season ${m[1]}, episode ${m[2]}`]
    : s.badge ? [s.badge, s.badge]
      : [[c.kind === "series" ? "Serie" : "Película", c.year].filter(Boolean).join(" · "), [c.kind === "series" ? "Series" : "Movie", c.year].filter(Boolean).join(" · ")];
  return [[first[0], g && nameOf(g, true)].filter(Boolean).join(" · "), [first[1], g && nameOf(g, false)].filter(Boolean).join(" · ")];
}

/** One page of the entry: its pill, title, line and button on the left; its poster between the one before and the one after. */
function page(data, slides, i) {
  const s = slides[i], c = s.card, k = c.id, n = slides.length;
  const key = "wWatch-" + k;
  const [line, lineEn] = entryLine(data, s);
  const episode = c.kind === "series" && s.badge;
  const side = (name, other, x) => img(`${name}-${k}`, other.card.poster, "", "2:3", { radius: "large", opacity: 0.55, positioned: at(x, 150, 96, 225) });
  return { type: "Stack", key: "wSlide-" + k, children: [
    img("wPage-" + k, CLEAR, "", `${W}:${TOP_H}`),
    { type: "Column", key: "wText-" + k, gap: 8, positioned: { left: pct(SIDE / W), width: pct(440 / W), top: pct(112 / TOP_H) }, children: [
      { type: "Row", key: "wPill-" + k, alignSelf: "start", background: "primary", radius: "full", padding: { x: 16, y: 4 }, children: [
        label("wPillT-" + k, s.label, s.labelEn)] },
      { type: "Text", key: "wName-" + k, style: "h1", bold: true, maxLines: 2, ...twin(c.title, c.title) },
      { type: "Text", key: "wLine-" + k, style: "p", color: "muted", maxLines: 1, ...twin(line, lineEn) },
      { type: "Row", key, alignSelf: "start", w: 160, h: 40, radius: "full", background: "primary", justify: "center", crossAxisAlignment: "center",
        onTap: open(key, watchAction(c)), focusData: focusData(c, line, lineEn), ...(i === 0 ? { autofocus: true } : {}),
        children: [label(key + "-t", episode ? "\u25b6\ufe0e Ver capítulo" : "\u25b6\ufe0e Ver ahora", episode ? "\u25b6\ufe0e Watch episode" : "\u25b6\ufe0e Watch now")] },
    ] },
    ...(n > 1 ? [side("wPrev", slides[(i + n - 1) % n], 506), side("wNext", slides[(i + 1) % n], 798)] : []),
    { type: "Stack", key: "wPoster-" + k, radius: "large", border: { width: 2, color: "primary" }, positioned: at(626, 192, 66, 288), children: [
      img("wImg-" + k, c.poster, c.title, "2:3", { radius: "large" })] },
  ] };
}

/** The entry's own shape while it loads: the pill, the title, the button and the poster. */
const waitingEntry = () => [grey("tvWaitPill", at(SIDE, 160, 112, 24), 24), grey("tvWaitName", at(SIDE, 400, 152, 40), 40),
  grey("tvWaitLine", at(SIDE, 280, 208, 16), 16), grey("tvWaitWatch", at(SIDE, 160, 240, 40), 40), grey("tvWaitPoster", at(626, 192, 66, 288), 240)];

function entry(c, data, slides, notice, waiting = false) {
  const n = slides.length;
  // the pager's place is one page high: Kino's own dots fall past it. No autoPlayMs: with a remote nothing moves on its own.
  const pages = n > 1 ? [{ type: "PageView", key: "wPages" + n, positioned: FILL, children: slides.map((_, i) => page(data, slides, i)) }]
    : n ? [{ ...page(data, slides, 0), positioned: FILL }] : [];
  return { type: "Stack", key: "wEntry", children: [
    n ? img("wGlow", TV_GLOW, "", "240:89") : img("wGlow", CLEAR, "", `${W}:${waiting ? TOP_H : 192}`), ...pages, ...(waiting ? waitingEntry() : []), ...notice, ...bar(c)] };
}

/** One tile of the mosaic: its share of the row, its picture, the shade and the name at the bottom left. */
function tile(w, aspect, { weight, picture = w.backdrop, big = false, autofocus = false } = {}) {
  if (w.wait !== undefined) {
    const k = "wWait" + w.wait;
    return { type: "Stack", key: k, ...(weight ? { weight } : {}), children: [img(k + "-b", CLEAR, "", aspect), grey(k + "-g", FILL, 96)] };
  }
  const k = "w-" + w.id;
  return { type: "Stack", key: k, radius: "large", ...(weight ? { weight } : {}), ...(autofocus ? { autofocus: true } : {}),
    onTap: open(k, { event: "world." + w.id }), focusData: focusData(w, w.sub, w.subEn), children: [
      img(k + "Img", picture, w.title, aspect, { radius: "large" }),
      img(k + "Shade", SHADE, "", aspect, { radius: "large", positioned: FILL }),
      { type: "Column", key: k + "Text", positioned: { left: 13, right: 8, bottom: 8 }, children: [
        { type: "Text", key: k + "T", style: big ? "h3" : "h4", bold: true, maxLines: 2, ...twin(w.title, w.titleEn) },
        ...(w.sub ? [{ type: "Text", key: k + "S", style: "caption", color: "primary", maxLines: 1, ...twin(w.sub, w.subEn) }] : []),
      ] },
    ] };
}

/** The first world big, the second tall, two stacked beside them; under them, rows of four. Nested Rows and Columns: the arrows go to the neighbour. */
function mosaic(worlds, autofocus) {
  const [first, tall, ...rest] = worlds;
  const stacked = rest.splice(0, 2);
  const line = (key, children) => ({ type: "Row", key, gap: 12, padding: { start: SIDE, end: SIDE }, children });
  // weights 8 + 3 + 5 of 836 dp: 418, 157 and 261 (the drawing's 420, 150 and 266)
  const lines = [line("wTop", [
    tile(first, "418:232", { weight: 8, big: true, autofocus }),
    ...(tall ? [tile(tall, "157:232", { weight: 3, picture: tall.poster || tall.backdrop })] : []),
    ...(stacked.length ? [{ type: "Column", key: "wStack", weight: 5, gap: 12, children: stacked.map((w) => tile(w, "261:110")) }] : []),
  ])];
  for (let i = 0; i < rest.length; i += 4) {
    const four = rest.slice(i, i + 4);
    lines.push(line("wLine" + i / 4, [...four.map((w) => tile(w, "207:108", { weight: 1 })),
      ...Array.from({ length: 4 - four.length }, (_, j) => ({ type: "SizedBox", key: "wGap" + j, weight: 1 }))]));
  }
  return [heading("wMosaicT", "¿A qué mundo entramos hoy?", "Which world today?", "h3"), { type: "Column", key: "wMosaic", gap: 12, children: lines }];
}

/** The collection of the day: its posters, and at the end the way into its page. */
function daily(data, d, ok) {
  return section("wDay", "Colección del día: " + lowerFirst(d.title), "Today's collection: " + lowerFirst(d.titleEn), [
    ...d.items.filter(ok).slice(0, DAY_MAX).map((t) => card(data, "wDay-" + t.id, t, { width: 96 })),
    { type: "Stack", key: "wDayAll", radius: "medium", background: "surfaceVariant", onTap: open("wDayAll", { event: "day." + d.id }),
      focusData: focusData(d), children: [img("wDayAll-b", CLEAR, "", "2:3", { w: 96 }),
        label("wDayAll-t", "Ver todo", "See all", { textAlign: "center", positioned: { left: 8, right: 8, top: 64 } })] },
  ]);
}

/** The screen's frame: the fixed backdrop under its veil and the page over it. */
function frame(c, root, picture, children) {
  return { type: "Scaffold", ...(c.immersive ? { immersive: true } : {}), ...root, body: { type: "Stack", key: "mundosTv", children: [
    ...(picture ? [img("tvBackdrop", picture, "", "16:9", { opacity: 0.22, focusSlot: "backdrop", positioned: FILL })] : []),
    img("tvVeil", TV_VEIL, "", "16:9", { positioned: FILL }),
    { type: "SingleChildScrollView", key: "tvPage", gap: 0, positioned: FILL, children: [...children, { type: "Spacer", key: "tvEnd", h: 24 }] },
  ] } };
}

/** [tree] with its one autofocus moved to the box [key] (the world just left), when it is there. */
function openOn(key, tree) {
  const all = [];
  const walk = (n) => { all.push(n); for (const x of n.children || []) walk(x); if (n.body) walk(n.body); };
  walk(tree);
  const target = key && all.find((n) => n.key === key && n.onTap);
  if (target) { for (const n of all) delete n.autofocus; target.autofocus = true; }
  return tree;
}

/** A cell of the mood row and of the collections: a box with its name, or its poster. */
const moodCell = (m) => {
  const key = "wtMood-" + m.code;
  return { type: "Stack", key, radius: "large", background: "surface", focusData: { title: m.label, titleEn: m.labelEn, subtitle: "", subtitleEn: "" },
    onTap: open(key, { go: { browse: { ref: "browse:g:a:" + m.code, title: nameOf(m.code, true), titleEn: nameOf(m.code, false) } } }), children: [
      img(key + "-b", CLEAR, "", "2:1", { h: 80 }), label(key + "-t", m.label, m.labelEn, { textAlign: "center", positioned: { left: 8, right: 8, top: 32 } })] };
};
const collectionCell = (col) => {
  const id = String(col.id).replace(/[^A-Za-z0-9_-]/g, "_"), key = "wtCol-" + id, en = col.titleEn || col.title;
  return { type: "Stack", key, radius: "medium", tooltip: cut(col.title), tooltipEn: cut(en), focusData: { title: col.title, titleEn: en, subtitle: "", subtitleEn: "" },
    onTap: open(key, { event: "col." + id }), children: [img(key + "-i", col.poster, col.title, "2:3", { radius: "medium", w: 96 })] };
};
/** The last box of a plain row: the whole list. */
function moreCell(key, r) {
  return { type: "Stack", key, radius: "medium", background: "surfaceVariant", focusData: { title: r.title, titleEn: r.titleEn || r.title, subtitle: "", subtitleEn: "" },
    onTap: open(key, { go: { browse: { ref: r.ref, title: r.title, titleEn: r.titleEn || r.title } } }), children: [img(key + "-b", CLEAR, "", "2:3", { w: 96 }),
      label(key + "-t", "Ver más", "See more", { textAlign: "center", positioned: { left: 8, right: 8, top: 64 } })] };
}

/**
 * The TV's Inicio from [m] (the file, else the plain rows; null: nothing yet, or it failed) and [data] (today's home, null while
 * it loads); `root`: its timers.
 */
export function mundosTvView(ctx, m, data, { root = {} } = {}) {
  const c = caps(ctx);
  const state = (ctx && ctx.state) || {};
  const failed = !data && state.homeFailed === true;
  const notice = importingRows(state, { slim: true }).map((x) => ({ ...x, positioned: at(248, 298, 320, 24) }));
  if (!m) {
    return frame(c, root, "", [entry(c, data, [], notice, !failed), ...(failed ? [{ type: "Column", key: "homeFailed", gap: 16, padding: 48, crossAxisAlignment: "center", children: [
      { type: "Text", key: "homeFailedText", style: "p", textAlign: "center", ...twin("No pudimos cargar el catálogo.", "We could not load the catalog.") },
      { type: "ElevatedButton", key: "homeFailedRetry", icon: "refresh", autofocus: true, ...twin("Reintentar", "Retry", "labelText"), onPressed: HOME_RETRY }] }]
      : mosaic(WAITING, false))]);
  }
  const ok = shown();
  const slides = heroItems(m, data);
  const row = (id) => (data && data.rows.find((r) => r.id === id && r.items.length)) || null;
  const rail = (key, r, wide, max, title = r.title, titleEn = r.titleEn || r.title) => {
    const cells = r.items.filter(ok).slice(0, max).map((x) => card(data, `${key}-${x.id}`, x, { wide }));
    // only the plain rows: the file's design has no such box
    return section(key, title, titleEn, m.plain && r.ref && cells.length ? [...cells, moreCell(key + "-more", { ...r, title, titleEn })] : cells);
  };
  const seen = row("seen"), episodes = row("home.4"), premieres = row("home.5");
  const pv = readLivePreview();
  const day = dayOf(m);
  // the file's design has no moods or collections on a TV; the page from the plain rows keeps the plain Home's
  const cols = m.plain ? (readColecciones() || []).filter((x) => x.poster) : [];
  const picture = slides[0] ? slides[0].card.backdrop || slides[0].card.poster : (m.worlds[0] && m.worlds[0].backdrop) || "";
  return openOn(state.backTo, frame(c, root, picture, [
    entry(c, data, slides, notice),
    ...(seen ? rail("wtSeen", seen, true, SEEN_MAX, "Seguir viendo", "Continue watching") : []),
    ...(m.worlds.length ? mosaic(m.worlds, !slides.length) : []),
    ...(day ? daily(data, day, ok) : []),
    ...section("wtTv", "TV en vivo", "Live TV", pv ? liveCards(pv.tv).slice(0, LIVE_MAX).map(channel) : []),
    ...(episodes ? rail("wtEps", episodes, true, ROW_MAX) : []),
    ...m.worlds.slice(0, 3).flatMap((w) => {
      const r = w.rows[0], name = (t, own) => (own && own !== t ? `${t} · ${own}` : t);
      return rail("wt-" + w.id, r, false, ROW_MAX, name(w.title, r.title), name(w.titleEn, r.titleEn));
    }),
    ...(premieres ? rail("wtNew", premieres, false, ROW_MAX) : []),
    // the plain Home had a Radio row
    ...(m.plain && pv ? section("wtRadio", "Radio", "Radio", liveCards(pv.radio).slice(0, LIVE_MAX).map(channel)) : []),
    ...(m.plain && data ? section("wtMoods", "¿Qué te provoca?", "What are you in the mood for?", moodTiles().map(moodCell)) : []),
    ...(m.loose || []).flatMap((r) => rail("wt-" + r.id, r, false, ROW_MAX)),
    ...section("wtCols", "Colecciones", "Collections", cols.map(collectionCell)),
    ...(failed ? [{ type: "MaterialBanner", key: "loadFailed", role: "error", text: "No pudimos cargar el catálogo.", textEn: "We could not load the catalog.",
      action: { label: "Reintentar", labelEn: "Retry", onTap: HOME_RETRY } }] : []),
  ]));
}

/** The TV's page of a world (state.world) or of a day collection (state.day): its picture with the title, then its rows. */
export function worldTvView(ctx) {
  const state = (ctx && ctx.state) || {};
  const c = caps(ctx);
  const w = state.day ? findDay(state.day) : worldOf(state.world);
  const root = { onBack: "nav.home" };
  if (!w) {
    return frame(c, root, "", [{ type: "Text", key: "wMissT", color: "muted", padding: 48, ...twin("No encontramos esta colección.", "We could not find this collection.") }]);
  }
  const ok = shown();
  let lists;
  if (w.rows && (w.rows.length > 1 || w.rows[0].ref)) lists = w.rows.map((r) => ({ key: "wp-" + r.id, row: r, items: r.items.filter(ok).slice(0, PAGE_MAX) }));
  else { // one list: rows of seven, as a grid a remote can walk
    const all = (w.rows ? w.rows[0].items : w.items).filter(ok);
    lists = Array.from({ length: Math.ceil(all.length / PAGE_ROW) }, (_, i) => ({ key: "wp" + i, items: all.slice(i * PAGE_ROW, (i + 1) * PAGE_ROW) }));
  }
  const rows = lists.filter((l) => l.items.length).flatMap((l, i) => {
    const cells = l.items.map((x) => card(null, `${l.key}-${x.id}`, x));
    if (i === 0) cells[0].autofocus = true;
    if (l.row && l.row.ref) cells.push(moreCell(l.key + "-more", l.row));
    return l.row ? [heading(l.key + "-title", l.row.title, l.row.titleEn), strip(l.key, cells)] : [{ ...strip(l.key, cells), padding: { bottom: 12 } }];
  });
  return frame(c, root, w.backdrop, [
    { type: "Stack", key: "wHead", children: [
      img("wHeadBox", CLEAR, "", `${W}:220`),
      img("wHeadImg", w.backdrop, w.title, `${W}:220`, { positioned: FILL }),
      img("wHeadShade", SHADE, "", `${W}:220`, { positioned: FILL }),
      { type: "Column", key: "wHeadText", positioned: { left: SIDE, right: SIDE, bottom: 12 }, children: [
        { type: "Text", key: "wTitle", style: "h2", bold: true, maxLines: 2, ...twin(w.title, w.titleEn) },
        ...(w.sub ? [{ type: "Text", key: "wSub", style: "caption", color: "primary", ...twin(w.sub, w.subEn) }] : []),
      ] },
    ] },
    ...rows,
  ]);
}
