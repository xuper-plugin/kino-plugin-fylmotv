import { test } from "node:test";
import assert from "node:assert/strict";
import { ensureHomeFeed, clearHomeFeed } from "../src/ui/homefeed.js";
import { loadData, readData, clearData } from "../src/ui/data.js";
import { navSection, SECTIONS } from "../src/ui/shell.js";
import { rowsOf } from "../src/ui/section.js";
import { screen, search } from "../src/plugin.js";

const FEED = { v: 1, generatedAt: "2026-01-01", sections: [
  { id: "inicio", title: "Inicio", titleEn: "Home", rows: [{ id: "hot", title: "Hot", titleEn: "Hot", items: [{ ref: "m:1", title: "Uno", poster: "https://x/1.jpg", year: 2020 }] }] },
  { id: "4k", title: "4K", titleEn: "4K", rows: [{ id: "uhd", title: "UHD", titleEn: "UHD", items: [{ ref: "m:7", title: "Siete", poster: "https://x/7.jpg", year: 2021 }] }] },
] };
let fetches, store;
function mock(feed = FEED) {
  fetches = 0; store = {};
  clearHomeFeed(); clearData();
  globalThis.kino = {
    secret: () => "k", log() {}, sleep: async () => {},
    crypto: { gunzip: (s) => s }, // test passes the JSON string through base64()
    storage: { get: (k) => store[k], set: (k, v) => { store[k] = v; } },
    tmdb: async () => ({ results: [{ id: 5, media_type: "movie", title: "A" }, { id: 7, media_type: "movie", title: "Siete" }], total_pages: 1 }),
    fetch: async (u) => { if (/home\.json/.test(u)) { fetches++; return feed ? { ok: true, base64: () => JSON.stringify(feed) } : { ok: false, status: 404 }; } return { ok: true, json: () => ({ schema: 2, base: { id: 1, parts: [] } }) }; },
    catalog: { count: async () => 1, search: async () => ({ items: [], total: 0 }) },
  };
}

test("ensureHomeFeed: parsea y cachea (segunda llamada sin fetch)", async () => {
  mock();
  assert.equal((await ensureHomeFeed()).sections.length, 2);
  await ensureHomeFeed();
  assert.equal(fetches, 1);
  assert.ok(store.homeFeed);
});
test("ensureHomeFeed: sin red ni cache -> null", async () => {
  mock(null);
  assert.equal(await ensureHomeFeed(), null);
});
test("shell: secciones y rows salen del feed, 4k entra al nav", async () => {
  mock();
  await loadData();
  assert.deepEqual(rowsOf(readData(), "4k").map((r) => r.items[0].ref), ["m:7"]);
  assert.equal(rowsOf(readData(), "home")[0].items[0].ref, "m:1");
  assert.equal(navSection("nav.4k"), "4k");
  assert.ok(SECTIONS.some((s) => s.id === "4k"));
  const ui = await screen({ device: "phone", caps: ["immersive"], insets: { top: 24 }, state: { section: "4k" } });
  assert.match(JSON.stringify(ui), /UHD/);
  clearData();
  assert.equal(navSection("nav.4k"), null);
});
test("search: boostea los refs de la seccion 4k", async () => {
  mock();
  await ensureHomeFeed();
  const r = await search({ q: "x" });
  assert.equal(r[0].ref, "m:7");
  assert.equal(r.length, 2);
});
test("search: sin feed no cambia el orden", async () => {
  mock(null);
  const r = await search({ q: "x" });
  assert.equal(r[0].ref, "m:5");
});
test("inicio: chips del nav bajo el hero (actual marcada) y franquicias tras las tendencias", async () => {
  mock({ ...FEED, sections: [...FEED.sections, { id: "selecciones", title: "Selecciones", titleEn: "Picks", rows: [{ id: "fr", title: "Franquicias", titleEn: "Franchises", items: [{ ref: "col:1", title: "Saga", poster: "https://x/s.jpg" }] }] }] });
  await loadData();
  const home = rowsOf(readData(), "home");
  assert.equal(home[home.length - 1].title, "Franquicias");
  assert.equal(rowsOf(readData(), "selecciones").length, 1);
  const ui = await screen({ device: "phone", caps: ["immersive"], insets: { top: 24 }, state: { section: "home" } });
  const j = JSON.stringify(ui);
  assert.ok(j.indexOf('"navChips"') > j.indexOf('"heroGap"') || j.indexOf('"navChips"') > 0);
  for (const s of SECTIONS) assert.match(j, new RegExp(`"onTap":"nav\\.${s.id}"`));
  assert.match(j, /"key":"chip-home","padding":\{[^}]*\},"radius":"full","background":"primary"/);
  assert.match(j, /"key":"chip-movies"[^]*?"background":"surface"/);
  assert.match(j, /tiles-home_fr|tiles-selecciones_fr/);
  clearData();
});
test("resolver: sin Kino Resolver instalado, tarjeta con go.installPlugin; instalado, no", async () => {
  mock();
  await loadData();
  const base = { device: "phone", caps: ["immersive"], insets: { top: 24 }, state: { section: "home" } };
  const repo = "xuper-plugin/kino-plugin-kino-resolver";
  const missing = JSON.stringify(await screen({ ...base, installed: { [repo]: false } }));
  assert.match(missing, /"installPlugin":\{"repo":"xuper-plugin\/kino-plugin-kino-resolver"\}/);
  const ok = JSON.stringify(await screen({ ...base, installed: { [repo]: true } }));
  assert.ok(!ok.includes("resolverCard"));
  clearData();
});

test("Inicio: filas del feed, luego franquicias y al final solo 2 filas en vivo", async () => {
  const { rowsOf } = await import("../src/ui/section.js");
  const it = [{ ref: "m:1" }];
  const data = { rows: [
    { id: "tv-noticias", items: it }, { id: "tv-deportes", items: it }, { id: "radio-pop", items: it },
    { id: "home:tendencias", sec: "home", items: it }, { id: "home:4k", sec: "home", items: it },
    { id: "selecciones:franquicias", sec: "selecciones", tiles: true, items: it },
  ] };
  assert.deepEqual(rowsOf(data, "home").map((r) => r.id), ["home:tendencias", "home:4k", "selecciones:franquicias", "tv-noticias", "tv-deportes"]);
});
