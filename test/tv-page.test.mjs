import { test } from "node:test";
import assert from "node:assert/strict";
import { screen, screenEvent } from "../src/plugin.js";

const qs = [];
const D = (n) => ({ ref: `tv:pluto:${n}`, name: `Canal ${n}`, logo: null, category: "Noticias" });
globalThis.kino = {
  secret: () => "k", log() {}, sleep: async () => {},
  storage: { get: () => JSON.stringify({ tag: "tag", checkedAt: Date.now() }), set() {} },
  fetch: async () => ({ ok: true, json: () => ({ schema: 2, base: { id: 1, parts: [] } }) }),
  catalog: { count: async () => 1, search: async (a) => { qs.push(a.q); const none = /zzz/.test(a.q); return { items: none ? [] : [D(1), D(2)].map((d) => ({ id: d.ref, title: d.name, data: d })), total: 2 }; } },
};
const walk = (n, out = []) => { if (n && typeof n === "object") { out.push(n); for (const v of Object.values(n)) walk(v, out); } return out; };
const nodes = async (state) => walk(await screen({ device: "phone", state: { section: "tv", ...state } }));
const keys = (ns) => ns.filter((n) => n.key).map((n) => n.key);

test("TV: buscador y chips (Todas + categorías sin prefijo)", async () => {
  const ns = await nodes({});
  const f = ns.find((n) => n.type === "TextField");
  assert.equal(f.onSubmitted, "tvSearch");
  assert.equal(f.trailingIcon, "close");
  assert.equal(f.onTrailingTap, "tvClear");
  assert.equal(ns.find((n) => n.key === "tvChip-all").background, "primary");
  const chip = ns.find((n) => /^tvChip-tv-/.test(n.key || ""));
  assert.ok(chip && chip.onTap === "tvCat." + chip.key.slice(7));
  assert.ok(!ns.some((n) => n.type === "Text" && /^TV · /.test(n.text || "")));
});

test("TV: búsqueda por nombre devuelve canales; sin resultados avisa; limpiar vuelve", async () => {
  const r = await screenEvent({ name: "tvSearch", value: "  Canál 1 ", state: {} });
  assert.deepEqual(r.state, { tvQuery: "Canál 1", tvCat: "" });
  assert.equal(qs.at(-1), "kindtvz canal 1");
  const rail = (await nodes(r.state)).find((n) => n.key === "tvResults");
  assert.deepEqual(rail.items.map((i) => i.ref), ["tv:pluto:1", "tv:pluto:2"]);
  const none = await screenEvent({ name: "tvSearch", value: "zzz", state: {} });
  assert.ok((await nodes(none.state)).some((n) => n.text === "Sin canales para «zzz»"));
  const clear = await screenEvent({ name: "tvClear", state: none.state });
  assert.deepEqual(clear.state, { tvQuery: "", tvCat: "" });
  assert.ok(!keys(await nodes(clear.state)).includes("tvResults"));
});

test("TV: chip de categoría carga sus canales y queda resaltado", async () => {
  const r = await screenEvent({ name: "tvCat.tv-deportes", state: {} });
  assert.deepEqual(r.state, { tvQuery: "", tvCat: "tv-deportes" });
  assert.equal(qs.at(-1), "kindtvz catdeportesz");
  const ns = await nodes(r.state);
  assert.equal(ns.find((n) => n.key === "tvChip-tv-deportes").background, "primary");
  assert.equal(ns.find((n) => n.key === "tvChip-all").background, "surface");
  assert.equal(ns.find((n) => n.key === "tvResults").items.length, 2);
  assert.ok((await nodes({ tvCat: "tv-noticias" })).some((n) => n.text === "Cargando…"));
});
