// "Los mundos": the file and its thresholds, the day's pick, the hero, Inicio's order, a world's page, the fallback and the limits.
import { test } from "node:test";
import assert from "node:assert/strict";
import { gzipSync, gunzipSync } from "node:zlib";
import { checkScreenTree, countNodes } from "../sdk/screen.mjs";

const store = new Map();
let file = null, hits = [];
globalThis.kino = {
  fetch: async (u) => { hits.push(u); if (/mundos/.test(u) && file) return { ok: true, base64: () => gzipSync(JSON.stringify(file)).toString("base64") };
    if (/colecciones/.test(u)) return { ok: true, base64: () => gzipSync(JSON.stringify(cols)).toString("base64") };
    if (/live-/.test(u)) return { ok: true, base64: () => gzipSync(JSON.stringify(live)).toString("base64") };
    return { ok: false, status: 404 }; },
  crypto: { gunzip: (b) => gunzipSync(Buffer.from(b, "base64")).toString("utf8") },
  log() {}, storage: { get: (k) => store.get(k) ?? null, set: (k, v) => store.set(k, v) }, config: { get: () => null },
};
const { cleanMundos, readMundos, ensureMundos, mundosStale, dayOf, clearMundos } = await import("../src/data/mundos.js");
const { preItem } = await import("../src/data/home.js");
const { heroItems, worldView } = await import("../src/ui/mundos.js");
const { homeView } = await import("../src/ui/home.js");
const { menuView } = await import("../src/ui/menu.js");
const { rawOf } = await import("../src/catalog/release.js");
const { screenEvent } = await import("../src/plugin.js");
const { ensureLivePreview } = await import("../src/live/live.js");
const { ensureColecciones } = await import("../src/data/colecciones.js");

const P = "https://image.tmdb.org/t/p/";
const card = (i, o = {}) => ({ id: "m" + i, ref: "m:" + i, title: "Titulo " + i, kind: "movie", year: "2026", poster: P + "w342/" + i + ".jpg", backdrop: P + "w780/" + i + ".jpg", ids: { tmdb: i }, ...o });
const cards = (from, n) => Array.from({ length: n }, (_, i) => card(from + i));
const IDS = ["kdramas", "anime", "ghibli", "marvel", "dc", "pixar", "hbo", "navidad", "corea", "clasicos", "novelas"];
const full = () => ({ v: 1, at: 1,
  worlds: IDS.map((id, w) => ({ id, title: id === "hbo" ? "Series de HBO" : "Mundo " + id, titleEn: "World " + id, sub: "a · b", subEn: "a · b", poster: P + "w342/p.jpg", backdrop: P + "w780/b.jpg",
    rows: [0, 1, 2, 3].map((r) => ({ id: "r" + r, title: "Fila " + r, titleEn: "Row " + r, items: cards(1000 * w + 100 * r, 40) })) })),
  fresh: IDS.slice(0, 8).map((world, i) => ({ world, card: card(9000 + i), ...(i === 1 ? { badge: "T1 · E2" } : {}) })),
  daily: [0, 1, 2].map((i) => ({ id: "d" + i, title: "Viajes " + i, titleEn: "Trips " + i, backdrop: P + "w780/d.jpg", items: cards(20000 + 100 * i, 40) })) });
const cols = { v: 1, collections: Array.from({ length: 20 }, (_, i) => ({ id: "c" + i, title: "Saga " + i, titleEn: "Saga " + i, poster: "https://image.tmdb.org/s.jpg", items: [] })) };
const channels = Array.from({ length: 20 }, (_, i) => ({ ref: "tv:" + i, name: "Canal " + i, logo: "https://image.tmdb.org/l.png" }));
const live = { v: 1, tv: channels, radio: channels.map((c, i) => ({ ...c, ref: "radio:" + i })) };
const rows = (ids) => ids.map((id) => ({ id, title: id, titleEn: id, items: cards(30000, 20) }));
const home = () => ({ at: 1, genre: {}, fresh: [], rows: rows(["seen", "home.1", "home.4", "home.5", "recent", "cat.1"]) });
const ctx = (state = {}, on = true) => ({ device: "phone", state, ...(on ? { caps: ["immersive"], insets: { top: 37, bottom: 24, left: 0, right: 0 } } : {}) });
const nodes = (t, out = []) => {
  if (Array.isArray(t)) { for (const x of t) nodes(x, out); return out; }
  if (!t || typeof t !== "object") return out;
  if (typeof t.type === "string") out.push(t);
  for (const v of Object.values(t)) if (v && typeof v === "object") nodes(v, out);
  return out;
};
const find = (t, key) => nodes(t).find((n) => n.key === key);
const depth = (n) => (n && typeof n === "object" ? Math.max(0, ...Object.values(n).map(depth)) + (typeof n.type === "string" ? 1 : 0) : 0);
/** Valid with nothing dropped; answers the count. */
const valid = (tree, label) => {

  const r = checkScreenTree(tree, "es", undefined, { apiVersion: 35 });
  assert.deepEqual(r.dropped.filter((l) => !/avatar image/.test(l)), []); // the pin card's data: avatar, as before
  assert.ok(countNodes(r.tree) <= 600, "nodes " + countNodes(r.tree));
  assert.ok(depth(tree) <= 10, "depth " + depth(tree));
  console.log(`${label}: ${countNodes(r.tree)} nodes, depth ${depth(tree)}`);
};
const reset = () => { store.clear(); clearMundos(); file = null; hits = []; };

test("thresholds: short rows, worlds and collections go; bad cards and repeated fresh titles too", () => {
  const d = full();
  d.worlds[1].rows[0].items = cards(1, 5);
  d.worlds[2].rows[1].items = cards(1, 5);
  d.worlds[3].id = "no vale";
  d.daily[0].items = cards(1, 7);
  d.fresh = [{ world: "kdramas", card: card(1) }, { world: "kdramas", card: card(2) }, { world: "ghibli", card: card(1) }, { world: "anime", card: card(3) }, { world: "pixar", card: { id: "x" } }];
  const m = cleanMundos(d);
  assert.ok(!m.worlds.some((w) => w.id === "anime" || w.id === "no vale"));
  assert.equal(m.worlds.find((w) => w.id === "ghibli").rows.length, 3);
  assert.equal(m.daily.length, 2);
  assert.deepEqual(m.fresh.map((f) => f.card.id), ["m1"]);
  assert.equal(m.worlds[0].rows[0].items[0].year, "2026", "text: Kino drops a numeric year");
  assert.equal(cleanMundos({ v: 1, tv: [] }), null);
});

test("a title of a world opens while the catalog has not got it yet", async () => {
  reset(); file = full(); await ensureMundos();
  const c = readMundos().worlds[0].rows[0].items[0];
  assert.equal(preItem(c.ref).title, c.title);
  assert.equal(preItem("m:none"), null);
});

test("the day's collection turns with the local day", () => {
  const m = cleanMundos(full());
  const day = (n) => dayOf(m, new Date(2026, 0, n, 0, 30)).id;
  assert.notEqual(day(1), day(2));
  assert.equal(day(1), day(4));
  assert.equal(dayOf(m, new Date(2026, 0, 1, 23, 30)).id, day(1));
});

test("the file: raw copy, kept in storage, stale after 6 h, a failed read leaves the copy", async () => {
  reset();
  assert.ok(rawOf("https://github.com/xuper-plugin/kino-plugin-fylmotv/releases/download/catalog/mundos.json.gz"));
  assert.equal(await ensureMundos(), null);
  assert.equal(mundosStale(), true);
  file = full();
  assert.equal((await ensureMundos()).worlds.length, 11);
  assert.equal(mundosStale(), false);
  assert.equal(mundosStale(Date.now() + 7 * 3600e3), true);
  clearMundos(); file = null; hits = [];
  assert.equal(readMundos().worlds.length, 11, "the stored copy, no network");
  assert.equal(hits.length, 0);
  assert.equal((await ensureMundos()).worlds.length, 11, "offline");
});

test("without the file Inicio is the design from the rows; the tick asks for it, on the phone and on the TV", async () => {
  reset();
  const t = homeView(ctx(), home());
  assert.ok(!find(t, "navChips") && find(t, "wMosaic") && find(t, "w-p_recent"));
  assert.equal(t.every.event, "homeTick");
  assert.equal(homeView(ctx({ worldsTried: true }), home()).every.event, "homeFileRetry", "the file alone, after a while");
  reset();
  for (const device of ["phone", "tv"]) {
    hits = [];
    const out = await screenEvent({ name: "homeTick", state: {}, device });
    assert.equal(out.state.worldsTried, true);
    assert.ok(hits.some((u) => /mundos/.test(u)), device);
    reset();
  }
});

test("hero: fresh with its pill and badge; fewer than 3 are filled with Tendencias; each page draws its poster between the two beside it", async () => {
  reset(); file = full(); await ensureMundos();
  const m = readMundos();
  assert.equal(heroItems(m, home()).length, 8);
  assert.equal(heroItems(m, home())[6].label, "Nuevo en series de HBO");
  const short = heroItems({ ...m, fresh: m.fresh.slice(0, 1) }, home());
  assert.deepEqual(short.map((s) => s.label), ["Nuevo en Mundo kdramas", "En tendencia", "En tendencia"]);
  assert.equal(heroItems({ ...m, fresh: [] }, null).length, 0);
  const t = homeView(ctx({ worldsTried: true }), home());
  // the page of each title: its poster half the width in the middle, the one before and the one after at the sides, its own name
  assert.equal(find(t, "wPages8").autoPlayMs, 6000);
  assert.equal(find(t, "wName-m9001").text, "Titulo 9001 · T1 · E2");
  assert.deepEqual(find(t, "wPoster-m9001").positioned, { left: "25%", top: "1.0989%", width: "50%", height: "84.8901%" });
  const beside = (id) => ["L", "R"].map((x) => find(t, `wSide${x}-${id}`).onTap.go.title.id);
  assert.deepEqual([beside("m9001"), beside("m9000")], [["m9000", "m9002"], ["m9007", "m9001"]], "the first one has the last beside it");
  assert.equal(find(t, "wSideL-m9001").opacity, 0.6);
});

test("Inicio's order, no chips, and within the limits with everything full", async () => {
  reset(); file = full(); await ensureMundos(); await ensureLivePreview(); await ensureColecciones();
  const state = { worldsTried: true, importing: true, importTotal: 10 };
  globalThis.__realPin = true;
  const t = homeView(ctx(state), home());
  assert.equal(find(t, "home-scroll").type, "ListView");
  assert.deepEqual(find(t, "home-scroll").items.map((n) => n.key), ["wBar", "wHeroRow", "importing", "rail-seen", "wMosaic", "home-pin", "wDaily", "rail-live_tv",
    "rail-home_4", "rail-world_kdramas", "rail-world_anime", "rail-world_ghibli", "colecciones", "rail-live_radio", "rail-home_5", "home-scrollEnd"]);
  assert.ok(!nodes(t).some((n) => n.type === "Image" && n.onTap), "Kino takes no press on an Image");
  assert.equal(find(t, "wDayBgBox").onTap, "day." + dayOf(readMundos()).id);
  assert.ok(!find(t, "navChips") && !find(t, "headerLogo"));
  assert.equal(find(t, "w-anime").onTap, "world.anime");
  valid(t, "home immersive");
  valid(homeView(ctx(state, false), home()), "home with Kino's bar");
  valid(homeView(ctx({ worldsTried: true }), null), "home loading");
  assert.ok(find(menuView(ctx()), "menu-refresh"));
  assert.ok(find(menuView({ device: "tv" }), "menu-refresh"));
});

test("a world's page and a day's: rails, or a grid when there is one row; Back to Inicio", async () => {
  reset(); file = full(); await ensureMundos();
  const open = await screenEvent({ name: "world.anime", state: {} });
  assert.equal(open.state.section, "world");
  for (const on of [true, false]) {
    const t = worldView(ctx(open.state, on));
    assert.equal(t.onBack, "nav.home");
    assert.equal(find(t, "wTitle").text, "Mundo anime");
    assert.equal(nodes(t).filter((n) => n.type === "titleRail").length, 4);
    valid(t, "world page " + on);
    const d = worldView(ctx((await screenEvent({ name: "day.d1", state: {} })).state, on));
    assert.equal(find(d, "wGrid").items.length, 40);
    valid(d, "day page " + on);
  }
  assert.ok(find(worldView(ctx({ section: "world", world: "nope" })), "wMissT"));
});
