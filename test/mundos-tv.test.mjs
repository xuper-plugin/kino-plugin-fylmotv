// "Los mundos" on the TV: the screen's order, the focus (autofocus, boxes, keys, the way back), the entry's pages, the mosaic,
// the pages of a world and of a day, no Telegram button on a TV, the limits.
import { test } from "node:test";
import assert from "node:assert/strict";
import { gzipSync, gunzipSync } from "node:zlib";
import { checkScreenTree, countNodes } from "../sdk/screen.mjs";

const store = new Map();
let file = null;
globalThis.kino = {
  fetch: async (u) => { const d = /mundos/.test(u) ? file : /live-/.test(u) ? live : null;
    return d ? { ok: true, base64: () => gzipSync(JSON.stringify(d)).toString("base64") } : { ok: false, status: 404 }; },
  crypto: { gunzip: (b) => gunzipSync(Buffer.from(b, "base64")).toString("utf8") },
  log() {}, storage: { get: (k) => store.get(k) ?? null, set: (k, v) => store.set(k, v) }, config: { get: () => null },
};
const { ensureMundos, clearMundos, readMundos, dayOf } = await import("../src/data/mundos.js");
const { sectionTree, clearTreeCache } = await import("../src/ui/section.js");
const { worldTvView } = await import("../src/ui/mundosTv.js");
const { tgDecorate } = await import("../src/std/telegram.js");
const { screenEvent } = await import("../src/plugin.js");
const { ensureLivePreview } = await import("../src/live/live.js");

const P = "https://image.tmdb.org/t/p/";
const card = (i, o = {}) => ({ id: "m" + i, ref: "m:" + i, title: "Titulo " + i, kind: "movie", year: "2026", poster: P + "w342/" + i + ".jpg", backdrop: P + "w780/" + i + ".jpg", ids: { tmdb: i }, ...o });
const cards = (from, n) => Array.from({ length: n }, (_, i) => card(from + i));
const IDS = ["kdramas", "anime", "ghibli", "marvel", "dc", "pixar", "hbo", "navidad", "corea", "clasicos", "novelas"];
const full = (slides = 8) => ({ v: 1, at: 1,
  worlds: IDS.map((id, w) => ({ id, title: "Mundo " + id, titleEn: "World " + id, sub: "a · b", subEn: "a · b", poster: P + "w342/p.jpg", backdrop: P + "w780/b.jpg",
    rows: [0, 1, 2, 3].map((r) => ({ id: "r" + r, title: "Fila " + r, titleEn: "Row " + r, items: cards(1000 * w + 100 * r, 40) })) })),
  fresh: IDS.slice(0, slides).map((world, i) => ({ world, card: card(9000 + i, i === 0 ? { kind: "series" } : {}), ...(i === 0 ? { badge: "T1 · E2" } : {}) })),
  daily: [0, 1, 2].map((i) => ({ id: "d" + i, title: "Viajes " + i, titleEn: "Trips " + i, backdrop: P + "w780/d.jpg", items: cards(20000 + 100 * i, 40) })) });
const channels = Array.from({ length: 20 }, (_, i) => ({ ref: "tv:" + i, name: "Canal " + i, logo: "https://image.tmdb.org/l.png" }));
const live = { v: 1, tv: channels, radio: [] };
const row = (id) => ({ id, title: id, titleEn: id, items: cards(30000, 20) });
const home = () => ({ at: 1, genre: { m9000: 15 }, fresh: [], rows: ["seen", "home.1", "home.4", "home.5"].map(row) });
const ctx = (state = { worldsTried: true }, device = "tv") => ({ device, state, caps: ["immersive", "focusDetails", "focusLogo"] });
const nodes = (t, out = []) => {
  if (Array.isArray(t)) { for (const x of t) nodes(x, out); return out; }
  if (!t || typeof t !== "object") return out;
  if (typeof t.type === "string") out.push(t);
  for (const [k, v] of Object.entries(t)) if (k !== "go" && v && typeof v === "object") nodes(v, out);
  return out;
};
const find = (t, key) => nodes(t).find((n) => n.key === key);
const depth = (n) => (n && typeof n === "object" ? Math.max(0, ...Object.values(n).map(depth)) + (typeof n.type === "string" ? 1 : 0) : 0);
const stops = (t) => nodes(t).filter((n) => n.onTap);
const load = async (d = full()) => { store.clear(); clearMundos(); clearTreeCache(); file = d; await ensureMundos(); await ensureLivePreview(); };
const draw = (state, data = home()) => sectionTree(ctx(state), data, "home");

/** Valid, within the limits, every picture sized, every size on Kino's scale, every stop a box with a radius and its own key. */
function check(t, name) {
  const r = checkScreenTree(t, "es", undefined, { apiVersion: 35 });
  assert.deepEqual(r.dropped, [], name);
  assert.ok(countNodes(r.tree) <= 560, "nodes " + countNodes(r.tree));
  assert.ok(depth(t) <= 10, "depth " + depth(t));
  console.log(`${name}: ${countNodes(r.tree)} nodes, depth ${depth(t)}`);
  for (const n of nodes(t)) {
    if (n.type === "Image") { assert.ok(n.aspect || n.h, "aspect or h: " + n.key); assert.ok(!n.onTap, "Image with onTap: " + n.key); }
    for (const k of ["w", "h"]) if (n[k] !== undefined) assert.ok([16, 24, 32, 40, 48, 64, 80, 96, 120, 160, 200, 240].includes(n[k]), n.key + "." + k);
  }
  const keys = stops(t).map((n) => n.key);
  assert.equal(new Set(keys).size, keys.length, name);
  for (const n of stops(t)) {
    assert.ok(["Stack", "Row", "Column"].includes(n.type) && n.radius && n.key, n.type + " " + n.key);
    if (typeof n.onTap === "object") { assert.deepEqual(n.onTap.ui, [{ focus: n.key }], n.key); assert.ok(n.focusData?.title || n.key === "tvNav-search", "focusData " + n.key); }
    else assert.match(n.onTap, /^(nav\.|searchWait)/, n.key);
  }
  // the stops of a sideways row are children of a real Row
  for (const s of nodes(t).filter((n) => n.type === "SingleChildScrollView" && n.direction === "horizontal")) {
    assert.ok(s.children.length === 1 && s.children[0].type === "Row", s.key);
    assert.ok(s.children[0].children.every((n) => n.onTap), s.key);
  }
}

test("order, one autofocus on the entry's button, valid and within the limits with everything full", async () => {
  await load();
  const t = draw({ worldsTried: true, importing: true, importPct: 23 });
  assert.equal(t.immersive, true);
  assert.ok(!t.every && !t.floatingActionButton);
  assert.deepEqual(find(t, "tvPage").children.map((n) => n.key), ["wEntry", "wtSeen-title", "wtSeen-row", "wMosaicT", "wMosaic", "wDay-title", "wDay-row",
    "wtTv-title", "wtTv-row", "wtEps-title", "wtEps-row", "wt-kdramas-title", "wt-kdramas-row", "wt-anime-title", "wt-anime-row", "wt-ghibli-title", "wt-ghibli-row",
    "wtNew-title", "wtNew-row", "tvEnd"]);
  assert.deepEqual(nodes(t).filter((n) => n.autofocus).map((n) => n.key), ["wWatch-m9000"]);
  assert.deepEqual(find(t, "tvNav").children.map((n) => n.key.slice(6)), ["search", "home", "movies", "series", "anime", "live", "menu"]);
  assert.equal(find(t, "tvNav").type, "Row");
  assert.equal(find(t, "importing").type, "Row");
  assert.deepEqual(nodes(t).filter((n) => n.focusSlot).map((n) => n.key), ["tvBackdrop"]);
  check(t, "tv home");
  check(draw({ worldsTried: true }, null), "tv home loading");
  assert.ok(draw({}, null).every);
});

test("the mosaic: nested Rows and Columns, a world a stop with its own focus key", async () => {
  await load();
  const t = find(draw(), "wMosaic");
  assert.deepEqual(t.children.map((n) => [n.type, n.children.length]), [["Row", 3], ["Row", 4], ["Row", 4]]);
  assert.deepEqual(t.children[0].children.map((n) => n.key), ["w-kdramas", "w-anime", "wStack"]);
  assert.deepEqual(find(t, "wStack").children.map((n) => n.key), ["w-ghibli", "w-marvel"]);
  assert.ok(!nodes(t).some((n) => n.type === "Stack" && n.positioned));
  assert.deepEqual(find(t, "w-anime").onTap, { ui: [{ focus: "w-anime" }], event: "world.anime" });
  assert.equal(stops(t).length, 11);
});

test("entry: no autoplay, posters wrapping round, the button by what there is to see; keys stable with a newer file", async () => {
  for (const n of [8, 3]) {
    await load(full(n));
    const pager = find(draw(), "wPages" + n);
    assert.equal(pager.autoPlayMs, undefined);
    assert.equal(pager.children.length, n);
    pager.children.forEach((p, i) => {
      const k = p.key.slice(7);
      assert.deepEqual([find(p, "wPrev-" + k).url, find(p, "wImg-" + k).url, find(p, "wNext-" + k).url],
        [n - 1, 0, 1].map((d) => `${P}w342/${9000 + ((i + d) % n)}.jpg`));
      assert.equal(stops(p).length, 1);
    });
  }
  const t = draw();
  assert.match(find(t, "wWatch-m9000-t").text, /Ver capítulo/);
  assert.match(find(t, "wLine-m9000").text, /^Temporada 1, capítulo 2 · /);
  assert.match(find(t, "wLine-m9000").textEn, /^Season 1, episode 2 · /);
  assert.equal(find(t, "wPillT-m9000").textEn, "New in World kdramas");
  assert.match(find(t, "wWatch-m9001-t").textEn, /Watch now/);
  assert.equal(find(t, "wWatch-m9000").onTap.go.play.ref, "m:9000");
  assert.equal(find(t, "wtNew-m30000").tooltip, "Titulo 30000 · Película · 2026");
  assert.equal(find(t, "wtSeen-m30000").tooltip, undefined);
  const keys = stops(t).map((n) => n.key);
  await load({ ...full(3), at: 2 });
  assert.deepEqual(stops(draw()).map((n) => n.key), keys);
});

test("the pages of a world and of a day: the same cards; Back returns to Home with the focus on what was open", async () => {
  await load();
  const open = await screenEvent({ name: "world.anime", state: {}, device: "tv" });
  const w = worldTvView(ctx(open.state));
  assert.equal(w.onBack, "nav.home");
  assert.equal(find(w, "wTitle").textEn, "World anime");
  assert.equal(nodes(w).filter((n) => n.autofocus).length, 1);
  assert.equal(nodes(w).filter((n) => n.type === "SingleChildScrollView" && n.direction === "horizontal").length, 4);
  check(w, "tv world");
  const d = worldTvView(ctx((await screenEvent({ name: "day.d1", state: {}, device: "tv" })).state));
  assert.equal(stops(d).length, 40);
  check(d, "tv day");
  const back = await screenEvent({ name: "nav.home", state: open.state, device: "tv" });
  assert.equal(back.state.section, "home");
  assert.equal(back.focus, "w-anime");
  assert.deepEqual(nodes(draw({ worldsTried: true, ...back.state })).filter((n) => n.autofocus).map((n) => n.key), ["w-anime"]);
  assert.equal((await screenEvent({ name: "nav.home", state: { section: "world", day: "d1" }, device: "tv" })).focus, "wDayAll");
  assert.equal((await screenEvent({ name: "nav.home", state: open.state, device: "phone" })).focus, undefined);
  assert.equal(find(draw(), "wDayAll").onTap.event, "day." + dayOf(readMundos()).id);
  assert.ok(find(worldTvView(ctx({ section: "world", world: "nope" })), "wMissT"));
});

test("no Telegram button on a TV, still on the phone", () => {
  const tg = { fab: true, welcome: false, url: "https://t.me/Kinoapptv", img: "https://raw.githubusercontent.com/a/b.jpg" };
  const tree = { type: "Scaffold", body: { type: "Column", key: "x", children: [] } };
  assert.equal(tgDecorate(tree, ctx({ tg })), tree);
  assert.equal(tgDecorate(tree, ctx({ tg }, "phone")).floatingActionButton.key, "tgFab");
  assert.equal(tgDecorate(tree, ctx({ tg: { ...tg, welcome: true } })).body.key, "tgWelcome");
});

test("without the file the TV's home is the design from the rows, with the timer that asks for it", async () => {
  store.clear(); clearMundos(); clearTreeCache(); file = null;
  const t = draw({});
  assert.ok(find(t, "tvPage") && find(t, "w-p_home_1") && !find(t, "tvRows") && t.every);
  assert.equal(draw().every.event, "homeFileRetry");
  file = full();
  assert.equal((await screenEvent({ name: "homeTick", state: {}, device: "tv" })).state.worldsTried, true);
  assert.ok(find(draw(), "tvPage"));
});
