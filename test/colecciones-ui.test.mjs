import { test } from "node:test";
import assert from "node:assert/strict";
import { gzipSync, gunzipSync } from "node:zlib";
const pv = { v: 1, tv: [{ ref: "tv:a", name: "A", logo: "l" }], radio: [{ ref: "radio:b", name: "B", logo: "l" }] };
const cols = { v: 1, collections: [
  { id: "bond", title: "James Bond", titleEn: "James Bond", poster: "https://image.tmdb.org/b.jpg", items: [{ id: "m1", ref: "m:1", title: "Dr. No", kind: "movie", poster: "p", year: 1962 }, { id: "m2", ref: "m:2", title: "Goldfinger", kind: "movie", poster: "p", year: 1964 }] },
  { id: "padrino", title: "El Padrino", titleEn: "The Godfather", poster: "https://image.tmdb.org/p.jpg", items: [{ id: "m3", ref: "m:3", title: "El Padrino", kind: "movie", poster: "p", year: 1972 }] },
] };
globalThis.kino = {
  fetch: async (u) => ({ ok: true, base64: () => gzipSync(JSON.stringify(/colecciones/.test(u) ? cols : pv)).toString("base64") }),
  crypto: { gunzip: (b) => gunzipSync(Buffer.from(b, "base64")).toString("utf8") },
  log() {}, storage: { get: () => null, set() {} }, config: { get: () => null },
};
const { ensureLivePreview, clearLive } = await import("../src/live/live.js");
const { ensureColecciones, readColecciones, findColeccion, clearColecciones } = await import("../src/data/colecciones.js");
const { homeRows } = await import("../src/ui/rows.js");
const { coleccionView } = await import("../src/ui/coleccion.js");
const { screenEvent } = await import("../src/plugin.js");

const flat = (n) => [n, ...(n.children || []).flatMap(flat), ...(n.body ? flat(n.body) : [])];
const card = (i) => ({ id: "m" + i, ref: "m:" + i, title: "T" + i, kind: "movie", poster: "p", backdrop: "b" });
const data = { rows: [{ id: "home.1", title: "Tendencias", titleEn: "Trending", items: Array.from({ length: 12 }, (_, i) => card(i + 1)) }] };

test("colecciones: sin cargar no hay fila; cargadas van justo despues de Radio, un tile por coleccion", async () => {
  clearLive(); clearColecciones();
  assert.ok(!homeRows(data, "all").some((n) => n.key === "colecciones"));
  await ensureLivePreview(); await ensureColecciones();
  assert.equal(readColecciones().length, 2);
  assert.equal(findColeccion("bond").title, "James Bond");
  const rows = homeRows(data, "all");
  assert.deepEqual(rows.map((n) => n.key).slice(0, 4), ["rail-live_tv", "top10", "rail-live_radio", "colecciones"]);
  const tiles = flat(rows[3]).filter((x) => x.onTap);
  assert.deepEqual(tiles.map((x) => x.onTap), ["col.bond", "col.padrino"]);
  const img = flat(rows[3]).find((x) => x.type === "Image");
  assert.equal(img.aspect, "2:3");
  assert.equal(img.h, 160);
  clearLive(); clearColecciones();
});

test("colecciones: col.<id> pone section col y la vista tiene el titleGrid con los items", async () => {
  clearColecciones();
  const out = await screenEvent({ name: "col.bond", state: {} });
  assert.equal(out.state.section, "col");
  assert.equal(out.state.col, "bond");
  for (const device of ["phone", "tv"]) {
    const grid = flat(coleccionView({ device, state: out.state })).find((x) => x.type === "titleGrid");
    assert.deepEqual(grid.items.map((i) => i.ref), ["m:1", "m:2"]);
    assert.equal(grid.columns, device === "tv" ? 6 : 3);
    assert.equal(grid.done, true);
  }
  const miss = coleccionView({ device: "phone", state: { section: "col", col: "nope", colFailed: true } });
  assert.ok(flat(miss).some((x) => x.text === "No encontramos esta colección."));
  clearColecciones();
});
