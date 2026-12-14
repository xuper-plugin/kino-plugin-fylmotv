import { test } from "node:test";
import assert from "node:assert/strict";
import { browse } from "../src/plugin.js";

const calls = [];
const D = (i) => ({ ref: `tv:pluto:${i}`, name: `Canal ${i}`, logo: `https://x/${i}.png`, category: "Deportes" });
globalThis.kino = {
  secret: () => "k", log() {}, sleep: async () => {}, storage: { get: () => "tag", set() {} },
  fetch: async () => ({ ok: true, json: () => ({ schema: 2, base: { id: 1, parts: [] } }) }),
  catalog: { search: async (a) => { calls.push(a); const n = a.offset ? 5 : 100; return { items: Array.from({ length: n }, (_, i) => ({ id: "x" + i, title: `Canal ${i} kindtv`, data: D(i) })), total: 105 }; } },
};

test("browse:tv usa tag kindtv, mapea data y pagina", async () => {
  const r = await browse("browse:tv", null);
  assert.ok(calls.at(-1).q.includes("kindtv"));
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
  assert.ok(/kindtv/.test(calls.at(-1).q) && /catdeportes/.test(calls.at(-1).q));
  await browse("browse:radio", null);
  assert.ok(calls.at(-1).q.includes("kindradio"));
});

test("browse resiliente: catalog.search lanza -> vacio", async () => {
  const prev = globalThis.kino.catalog.search;
  globalThis.kino.catalog.search = async () => { throw new Error("boom"); };
  try { assert.deepEqual(await browse("browse:tv", null), { items: [], next: null }); }
  finally { globalThis.kino.catalog.search = prev; }
});
