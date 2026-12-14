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
  assert.ok(c.every((x) => /^(tv|radio)-[a-z0-9]+$/.test(x.id) && /^(TV|Radio) · /.test(x.title)));
  assert.ok(c.some((x) => x.id.startsWith("tv-")) && c.some((x) => x.id.startsWith("radio-")));
});
test("liveChannels: consulta con z, mapea y pagina; errores -> vacío", async () => {
  const r = await liveChannels({ categoryId: "tv-deportes", cursor: null });
  assert.equal(calls.at(-1).q, "kindtvz catdeportesz");
  assert.equal(calls.at(-1).limit, 100);
  assert.deepEqual(r.items[0], { id: "tv-pluto-0", title: "Canal 0", ref: "tv:pluto:0", logo: "https://x/0.png", categoryId: "tv-deportes" });
  assert.equal(r.next, "100");
  assert.equal((await liveChannels({ categoryId: "radio-pop", cursor: "100" })).next, null);
  assert.equal(calls.at(-1).offset, 100);
  assert.deepEqual(await liveChannels({ categoryId: "bad" }), { items: [], next: null });
  const prev = globalThis.kino.catalog.search;
  globalThis.kino.catalog.search = async () => { throw new Error("boom"); };
  try { assert.deepEqual(await liveChannels({ categoryId: "tv-deportes" }), { items: [], next: null }); }
  finally { globalThis.kino.catalog.search = prev; }
});
test("section devuelve { rows }", async () => {
  globalThis.kino.tmdb = async () => ({ results: [], total_pages: 1 });
  const s = await section();
  assert.ok(Array.isArray(s.rows));
});

test("browse col:/qf: devuelven peliculas m:<id> (col ordenada por fecha)", async () => {
  const seen = [];
  globalThis.kino.tmdb = async (path, params) => {
    seen.push([path, params]);
    if (path === "/collection/10") return { parts: [{ id: 2, title: "B", release_date: "2002-01-01" }, { id: 1, title: "A", release_date: "2001-01-01" }] };
    return { results: [{ id: 5, title: "Iron Man", poster_path: "/i.jpg", release_date: "2008-05-01" }], total_pages: 1 };
  };
  const c = await browse("col:10");
  assert.deepEqual(c.items.map((i) => i.ref), ["m:1", "m:2"]);
  assert.equal(c.items[0].kind, "movie");
  assert.equal(c.next, null);
  const q = await browse("qf:Los%20Simpson");
  assert.equal(seen.at(-1)[0], "/search/movie");
  assert.equal(seen.at(-1)[1].query, "Los Simpson");
  assert.equal(q.items[0].ref, "m:5");
  assert.equal((await browse("qf:Marvel")).items.length, 1);
});
