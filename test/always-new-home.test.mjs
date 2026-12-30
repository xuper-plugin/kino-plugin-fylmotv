// Inicio is always "Los mundos": every state of the file and of the home data, through the real screen(), phone and TV, in both
// languages; the page built from the plain rows; Retry and the timers that ask again.
import { test } from "node:test";
import assert from "node:assert/strict";
import { gzipSync, gunzipSync } from "node:zlib";
import { checkScreenTree, countNodes } from "../sdk/screen.mjs";

const store = new Map();
let file = null, hits = [], offline = false;
const gz = (d) => ({ ok: true, base64: () => gzipSync(JSON.stringify(d)).toString("base64") });
globalThis.kino = {
  lang: "es",
  fetch: async (u) => { hits.push(u); if (offline) throw new Error("no network"); if (/mundos/.test(u) && file) return gz(file); return { ok: false, status: 404 }; },
  crypto: { gunzip: (b) => gunzipSync(Buffer.from(b, "base64")).toString("utf8") },
  log() {}, storage: { get: (k) => store.get(k) ?? null, set: (k, v) => store.set(k, v) }, config: { get: () => null },
};
const { screen, screenEvent } = await import("../src/plugin.js");
const { clearMundos, ensureMundos, mundosStale, mundosFromRows } = await import("../src/data/mundos.js");
const { resetHome } = await import("../src/data/home.js");
const { clearTreeCache } = await import("../src/ui/section.js");

const RESOLVER = "xuper-plugin/kino-plugin-kino-resolver";
const P = "https://image.tmdb.org/t/p/";
const card = (i, o = {}) => ({ id: "m" + i, ref: "m:" + i, title: "Titulo " + i, kind: "movie", year: "2026", poster: P + "w342/" + i + ".jpg", backdrop: P + "w780/" + i + ".jpg", ids: { tmdb: i }, ...o });
const cards = (from, n, o) => Array.from({ length: n }, (_, i) => card(from + i, o));
const row = (id, title, items, ref = "browse:" + id) => ({ id, title, titleEn: title + " (en)", ...(id === "seen" ? {} : { ref }), items });
const data = () => ({ at: Date.now(), seenAt: 0, hidden: 0, genre: {}, lang: {}, fresh: cards(900, 8), rows: [
  row("seen", "Seguir viendo", cards(100, 12, { badges: ["T1 · E2"] })),
  row("home.1", "Tendencias", cards(200, 12)),
  row("home.4", "Nuevos capítulos este mes", cards(300, 12, { badges: ["T2 · E5"] })),
  row("home.5", "Estrenos", cards(400, 12)),
  row("recent", "Películas recién agregadas", cards(500, 12)),
  row("recentTv", "Series recién agregadas", cards(600, 12)),
  ...[1, 2, 3, 4, 5].map((c) => row("cat." + c, "Categoria " + c, cards(700 + 20 * c, 12))),
] });
const IDS = ["kdramas", "anime", "ghibli", "marvel", "dc", "pixar", "hbo", "navidad", "corea", "clasicos", "novelas"];
const full = () => ({ v: 1, at: 1,
  worlds: IDS.map((id, w) => ({ id, title: "Mundo " + id, titleEn: "World " + id, sub: "a", subEn: "a", poster: P + "w342/p.jpg", backdrop: P + "w780/b.jpg",
    rows: [{ id: "r0", title: "Fila", titleEn: "Row", items: cards(1000 * w, 40) }] })),
  fresh: IDS.slice(0, 8).map((world, i) => ({ world, card: card(9000 + i) })),
  daily: [{ id: "d0", title: "Viajes", titleEn: "Trips", backdrop: P + "w780/d.jpg", items: cards(20000, 40) }] });
const channels = Array.from({ length: 20 }, (_, i) => ({ ref: "tv:" + i, name: "Canal " + i, logo: "https://image.tmdb.org/l.png" }));

const nodes = (t, out = []) => {
  if (Array.isArray(t)) { for (const x of t) nodes(x, out); return out; }
  if (!t || typeof t !== "object") return out;
  if (typeof t.type === "string") out.push(t);
  for (const [k, v] of Object.entries(t)) if (k !== "go" && v && typeof v === "object") nodes(v, out);
  return out;
};
const find = (t, key) => nodes(t).find((n) => n.key === key);
const timers = (t) => [].concat(t.every || []);
const ctx = (device, state = {}) => ({ device, state, route: { name: "main", params: {} }, installed: { [RESOLVER]: true },
  caps: ["immersive", "focusDetails", "focusLogo"], insets: { top: device === "tv" ? 0 : 37, bottom: 0, left: 0, right: 0 } });
const reset = () => { store.clear(); clearMundos(); resetHome(); clearTreeCache(); file = null; hits = []; offline = false; };
const keepData = (d = data()) => { store.set("ui1:home", JSON.stringify(d)); resetHome(); };
const keepFile = async (d = full()) => { file = d; await ensureMundos(); file = null; clearMundos(); };

/** The design (its root key), valid, within the limit, every text in both languages, nothing of the plain Home. */
function design(tree, device, label) {
  assert.ok(find(tree, device === "tv" ? "mundosTv" : "home-scroll")?.type === (device === "tv" ? "Stack" : "ListView"), label + ": the design");
  for (const key of ["navChips", "searchHolder", "headerLogo", "tvRows", "tvTabs", "heroSkeleton", "heroGap", "homeRows"]) assert.ok(!find(tree, key), label + ": " + key);
  for (const lang of ["es", "en"]) {
    const r = checkScreenTree(tree, lang, undefined, { apiVersion: 35 });
    assert.deepEqual(r.dropped, [], label);
    assert.ok(countNodes(r.tree) <= 590, label + ": nodes " + countNodes(r.tree));
  }
  for (const n of nodes(tree)) for (const k of ["text", "labelText", "title", "tooltip"]) if (typeof n[k] === "string" && n[k] && n.type !== "titleCard") assert.equal(typeof n[k + "En"], "string", `${label}: ${n.key} ${k}`);
  return countNodes(checkScreenTree(tree, "es", undefined, { apiVersion: 35 }).tree);
}

const STATES = {
  "first run, before any answer": async () => ({}),
  "the file answered 404": async () => { keepData(); return (await screenEvent({ name: "homeTick", state: {} })).state; },
  "no network": async () => { offline = true; return (await screenEvent({ name: "homeTick", state: {} })).state; },
  "no network, nothing loaded": async () => ({ worldsTried: true, homeFailed: true }),
  "a refused file": async () => { keepData(); file = { v: 1, worlds: [] }; await ensureMundos(); return { worldsTried: true }; },
  "a damaged copy": async () => { keepData(); store.set("mundos", "nope"); store.set("mundosAt", String(Date.now())); return { worldsTried: true }; },
  "a copy a year old": async () => { keepData(); await keepFile(); store.set("mundosAt", String(Date.now() - 365 * 86400e3)); return { worldsTried: true }; },
  "the rows alone": async () => { keepData(); return { worldsTried: true }; },
  "the rows with no wide picture": async () => { const d = data(); for (const r of d.rows) r.items = r.items.map(({ backdrop, ...c }) => c); keepData(d); return { worldsTried: true }; },
  "the view throwing": async () => { const d = data(); delete d.rows[1].id; keepData(d); return { worldsTried: true }; },
};

for (const [name, arrange] of Object.entries(STATES)) {
  for (const device of ["phone", "tv"]) {
    test(`always the design, ${device}: ${name}`, async () => {
      reset();
      const state = await arrange();
      const t = await screen(ctx(device, state));
      console.log(`${device} ${name}: ${design(t, device, name)} nodes`);
      if (name === "the view throwing") assert.match(find(t, "homeFailedText")?.text || "", /No pudimos/, "the failure page");
    });
  }
}

test("loading: grey blocks with a height, the header's search and menu, a load timer", async () => {
  for (const device of ["phone", "tv"]) {
    reset();
    const t = await screen(ctx(device));
    const grey = nodes(t).filter((n) => n.type === "Skeleton");
    assert.ok(grey.length >= 5 && grey.every((n) => n.h), device);
    assert.ok(find(t, device === "tv" ? "tvNav-menu" : "menuButton"), device);
    assert.equal(timers(t)[0].event, "homeTick", device);
  }
});

test("the page from the rows: worlds with their own picture, a title from the first section, every plain row and Ver más", async () => {
  for (const device of ["phone", "tv"]) {
    reset(); keepData();
    const t = await screen(ctx(device, { worldsTried: true }));
    const first = find(t, "w-p_home_1");
    assert.deepEqual(first.onTap.event || first.onTap, "world.p_home_1", device);
    for (const id of ["p_recent", "p_recentTv", "p_cat_1", "p_cat_2", "p_cat_3", "p_cat_4"]) assert.ok(find(t, "w-" + id), device + " " + id);
    assert.ok(!find(t, "w-p_cat_5"), "Donghua rides with Anime");
    const moods = device === "tv" ? "wtMood-13" : "mood-13";
    assert.ok(find(t, moods), device + " moods");
    // the four rows of the page, each opening whole
    for (const ref of ["browse:home.4", "browse:home.5", "browse:recent"]) assert.ok(JSON.stringify(t).includes(`"${ref}"`), device + " " + ref);
    const open = await screenEvent({ name: "world.p_cat_1", state: {}, device });
    const page = await screen(ctx(device, open.state));
    assert.equal(find(page, "wTitle").text, "Categoria 1");
    const text = JSON.stringify(page);
    assert.ok(text.includes('"m:720"') && text.includes('"m:800"'), device + ": Anime and Donghua titles");
    assert.ok(text.includes('"browse:cat.1"') && text.includes('"browse:cat.5"'), device + ": Ver más");
  }
});

test("a file takes the rows' place", async () => {
  reset(); keepData(); await keepFile();
  const t = await screen(ctx("phone", { worldsTried: true }));
  assert.ok(find(t, "w-kdramas") && !find(t, "w-p_home_1"));
});

test("no thresholds, and a row with no wide picture joins a world instead of being lost", () => {
  const d = data();
  d.rows.find((r) => r.id === "cat.2").items = [card(1, { backdrop: undefined })];
  const m = mundosFromRows(d);
  assert.ok(!m.worlds.some((w) => w.id === "p_cat_2"));
  assert.ok(m.worlds[0].rows.some((r) => r.id === "cat_2"));
  assert.equal(mundosFromRows({ rows: [row("recent", "Una", cards(1, 1))] }).worlds.length, 1);
});

test("an unreadable copy with a recent stamp is asked for again", async () => {
  reset(); store.set("mundos", "nope"); store.set("mundosAt", String(Date.now()));
  assert.equal(mundosStale(), true);
});

test("nothing at all: one sentence and Retry, which asks the file again; it also asks by itself", async () => {
  for (const device of ["phone", "tv"]) {
    reset();
    const state = { worldsTried: true, homeFailed: true };
    const t = await screen(ctx(device, state));
    assert.match(find(t, "homeFailedText").text, /No pudimos/);
    assert.equal(find(t, "homeFailedRetry").onPressed, "homeRetry");
    assert.ok(timers(t)[0].event === "homeRetry" && timers(t)[0].ms >= 60000);
    const again = { ...state, ...(await screenEvent({ name: "homeRetry", state, device })).state };
    assert.equal(again.worldsTried, false);
    file = full();
    await screenEvent({ name: "homeTick", state: again, device });
    assert.ok(hits.some((u) => /mundos/.test(u)));
    assert.equal((await screenEvent({ name: "nav.home", state, device })).state.worldsTried, false);
    assert.equal((await screenEvent({ name: "open", state, device, route: { name: "main" } })).state.worldsTried ?? false, false);
  }
});

test("the phone's menu keeps Recargar with no file", async () => {
  reset();
  assert.ok(find(await screen(ctx("phone", { section: "menu" })), "menu-refresh"));
});

test("the fullest page from the rows", async () => {
  const cols = { v: 1, collections: Array.from({ length: 20 }, (_, i) => ({ id: "c" + i, title: "Saga " + i, titleEn: "Saga " + i, poster: "https://image.tmdb.org/s.jpg", items: [] })) };
  const { ensureColecciones } = await import("../src/data/colecciones.js");
  const { ensureLivePreview } = await import("../src/live/live.js");
  reset(); keepData();
  const was = globalThis.kino.fetch;
  globalThis.kino.fetch = async (u) => (/colecciones/.test(u) ? gz(cols) : /live-/.test(u) ? gz({ v: 1, tv: channels, radio: channels.map((c, i) => ({ ...c, ref: "radio:" + i })) }) : { ok: false, status: 404 });
  await ensureColecciones(); await ensureLivePreview();
  globalThis.kino.fetch = was;
  globalThis.__realPin = true;
  for (const device of ["phone", "tv"]) {
    const t = await screen(ctx(device, { worldsTried: true, importing: true, importPct: 3, tg: { fab: true, welcome: false, url: "https://t.me/a", img: P + "a.jpg" } }));
    console.log(`fullest ${device}: ${design(t, device, "fullest")} nodes`);
    assert.ok(find(t, device === "tv" ? "wtCol-c0" : "col-c0"), device + " colecciones");
  }
});

test("only the file failed: the 3 minute timer asks for the file alone; a failed Home read is loaded again", async () => {
  for (const device of ["phone", "tv"]) {
    reset(); keepData();
    const state = { worldsTried: true };
    const t = await screen(ctx(device, state));
    assert.equal(timers(t)[0].event, "homeFileRetry", device);
    const again = { ...state, ...(await screenEvent({ name: "homeFileRetry", state, device })).state };
    assert.ok(!again.homeLoad, device + ": the rows are not read again");
    assert.equal(again.worldsTried, false);
    assert.equal(timers(await screen(ctx(device, again)))[0].event, "homeTick.1");
    const kept = store.get("ui1:home");
    const out = await screenEvent({ name: "homeTick.1", state: again, device });
    assert.deepEqual(out.state, { worldsTried: true });
    assert.equal(store.get("ui1:home"), kept);
    assert.ok(hits.some((u) => /mundos/.test(u)));
    const failed = await screen(ctx(device, { worldsTried: true, homeFailed: true }));
    assert.equal(timers(failed)[0].event, "homeRetry", device);
    assert.equal((await screenEvent({ name: "homeRetry", state: {}, device })).state.homeLoad, true);
  }
});

test("Recargar is in the TV's menu too", async () => {
  reset();
  assert.equal(find(await screen(ctx("tv", { section: "menu" })), "menu-refresh")?.onTap, "refreshCatalog");
});

test("TV, rows page: Back from a collection lands on its tile", async () => {
  const cols = { v: 1, collections: [{ id: "bond", title: "Bond", titleEn: "Bond", poster: "https://image.tmdb.org/s.jpg", items: [{ id: "m1", ref: "m:1", title: "No", kind: "movie", poster: "p" }] }] };
  const { ensureColecciones, clearColecciones } = await import("../src/data/colecciones.js");
  reset(); keepData(); clearColecciones();
  const was = globalThis.kino.fetch;
  globalThis.kino.fetch = async (u) => (/colecciones/.test(u) ? gz(cols) : { ok: false, status: 404 });
  await ensureColecciones();
  const open = await screenEvent({ name: "col.bond", state: {}, device: "tv" });
  const back = await screenEvent({ name: "nav.home", state: open.state, device: "tv" });
  globalThis.kino.fetch = was;
  assert.equal(back.focus, "wtCol-bond");
  const t = await screen(ctx("tv", { worldsTried: true, ...back.state }));
  assert.deepEqual(nodes(t).filter((n) => n.autofocus).map((n) => n.key), ["wtCol-bond"]);
  clearColecciones();
});

test("a damaged copy is unpacked once, not on every read", async () => {
  reset(); store.set("mundos", "nope");
  const was = globalThis.kino.crypto.gunzip;
  let n = 0;
  globalThis.kino.crypto.gunzip = (b) => { n++; return was(b); };
  for (let i = 0; i < 3; i++) assert.equal(mundosStale(), true);
  assert.equal(n, 1);
  globalThis.kino.crypto.gunzip = was;
});
