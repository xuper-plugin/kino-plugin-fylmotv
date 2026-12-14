import { test } from "node:test";
import assert from "node:assert/strict";
import { home, screen, screenEvent } from "../src/plugin.js";

const REC = [
  { ref: "tv:pluto:a", kind: "tv", name: "Canal A", category: "Noticias", logo: "https://x/a.png" },
  { ref: "tv:public8934:b", kind: "tv", name: "Canal B", category: "Deportes", logo: null },
  { ref: "radio:r1", kind: "radio", name: "Radio 1", category: "Pop", logo: null },
];
const tmdb = { results: [{ id: 5, title: "Peli", poster_path: "/p.jpg", release_date: "2020-01-01" }], total_pages: 1 };

function mock({ failCatalog = false } = {}) {
  globalThis.kino = {
    secret: () => "k", log() {}, sleep: async () => {},
    storage: { get: () => JSON.stringify({ tag: "tag", checkedAt: Date.now() }), set() {} },
    tmdb: async () => tmdb,
    fetch: async (u) => {
      if (/index-v2/.test(u)) return { ok: true, json: () => ({ schema: 2, base: { id: 1, parts: [] } }) };
      return { ok: true, json: () => tmdb };
    },
    catalog: { count: async () => 1, search: async () => { if (failCatalog) throw new Error("boom"); return { items: REC.map((d) => ({ id: d.ref, title: d.name, data: d })), total: 3 }; } },
  };
}

test("home: filas VOD + TV + Radio con refs validos", async () => {
  mock();
  const rows = await home();
  const refs = rows.flatMap((r) => r.items.map((i) => i.ref));
  assert.ok(refs.some((r) => /^m:\d+$/.test(r)) && refs.some((r) => /^s:\d+$/.test(r)));
  assert.ok(refs.some((r) => r.startsWith("tv:")) && refs.some((r) => r.startsWith("radio:")));
  assert.ok(rows.every((r) => r.items.length && r.items.every((i) => /^[A-Za-z0-9._~-]{1,128}$/.test(i.id))));
});
test("home: una fuente que falla se omite", async () => {
  mock({ failCatalog: true });
  const rows = await home();
  assert.ok(rows.length >= 1);
  assert.ok(rows.every((r) => !r.items.some((i) => /^(tv|radio):/.test(i.ref))));
});
test("screen: 4 entradas de menu y acento #10bd8e", async () => {
  mock();
  const s = JSON.stringify(await screen({ device: "phone", state: {} }));
  for (const k of ["menu-movies", "menu-series", "menu-tv", "menu-radio"]) assert.ok(s.includes(k), k);
  assert.ok(s.includes("#10bd8e"));
  const a = await screenEvent({ name: "nav.tv" });
  assert.equal(a.go.browse.ref, "browse:tv");
});
