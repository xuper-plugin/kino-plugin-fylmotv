import { test } from "node:test";
import assert from "node:assert/strict";
import { browse, liveCategories, liveChannels, section } from "../src/plugin.js";

const calls = [];
const D = (i) => ({ ref: `tv:pluto:${i}`, name: `Canal ${i}`, logo: `https://x/${i}.png`, category: "Deportes" });
globalThis.kino = {
  secret: () => "k", log() {}, sleep: async () => {}, storage: { get: () => JSON.stringify({ tag: "tag", checkedAt: Date.now() }), set() {} },
  fetch: async () => ({ ok: true, json: () => ({ schema: 2, base: { id: 1, parts: [] } }) }),
  catalog: { count: async () => 1, search: async (a) => { calls.push(a); const n = a.offset ? 5 : 100; return { items: Array.from({ length: n }, (_, i) => ({ id: "x" + i, title: `Canal ${i} kindtv`, data: D(i) })), total: 105 }; } },
};

test("browse:tv usa tag kindtvz, mapea data y pagina", async () => {
  const r = await browse("browse:tv", null);
  assert.ok(calls.at(-1).q.includes("kindtvz"));
  assert.equal(calls.at(-1).offset, 0);
  assert.equal(r.items[0].title, "Canal 0");
  assert.equal(r.items[0].ref, "tv:pluto:0");
  assert.equal(r.items[0].poster, "https://x/0.png");
  assert.equal(r.next, "100");
  const r2 = await browse("browse:tv", r.next);
  assert.equal(calls.at(-1).offset, 100);
  assert.equal(r2.next, null);
});
test("browse:tv:deportes y browse:radio", async () => {
  await browse("browse:tv:deportes", null);
  assert.ok(/kindtvz/.test(calls.at(-1).q) && /catdeportesz/.test(calls.at(-1).q));
  await browse("browse:radio", null);
  assert.ok(calls.at(-1).q.includes("kindradioz"));
});

test("browse resiliente: catalog.search lanza -> vacio", async () => {
  const prev = globalThis.kino.catalog.search;
  globalThis.kino.catalog.search = async () => { throw new Error("boom"); };
  try { assert.deepEqual(await browse("browse:tv", null), { items: [], next: null }); }
  finally { globalThis.kino.catalog.search = prev; }
});

test("liveCategories: lista real tv + radio", async () => {
  const c = await liveCategories();
  assert.ok(c.length > 0 && c.length <= 200);
  assert.ok(c.every((x) => /^(tv|radio):[a-z0-9]+$/.test(x.id) && /^(TV|Radio) · /.test(x.title)));
  assert.ok(c.some((x) => x.id.startsWith("tv:")) && c.some((x) => x.id.startsWith("radio:")));
});
test("liveChannels: consulta con z, mapea y pagina; errores -> vacío", async () => {
  const r = await liveChannels({ categoryId: "tv:deportes", cursor: null });
  assert.equal(calls.at(-1).q, "kindtvz catdeportesz");
  assert.equal(calls.at(-1).limit, 100);
  assert.deepEqual(r.items[0], { id: "tv-pluto-0", title: "Canal 0", ref: "tv:pluto:0", logo: "https://x/0.png", categoryId: "tv:deportes" });
  assert.equal(r.next, "100");
  assert.equal((await liveChannels({ categoryId: "radio:pop", cursor: "100" })).next, null);
  assert.equal(calls.at(-1).offset, 100);
  assert.deepEqual(await liveChannels({ categoryId: "bad" }), { items: [], next: null });
  const prev = globalThis.kino.catalog.search;
  globalThis.kino.catalog.search = async () => { throw new Error("boom"); };
  try { assert.deepEqual(await liveChannels({ categoryId: "tv:deportes" }), { items: [], next: null }); }
  finally { globalThis.kino.catalog.search = prev; }
});
test("section devuelve { rows }", async () => {
  globalThis.kino.tmdb = async () => ({ results: [], total_pages: 1 });
  const s = await section();
  assert.ok(Array.isArray(s.rows));
});
