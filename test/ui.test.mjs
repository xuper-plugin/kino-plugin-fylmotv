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
const walk = (n, out = []) => { if (n && typeof n === "object") { out.push(n); for (const v of Object.values(n)) walk(v, out); } return out; };
const IMM = { device: "phone", caps: ["immersive"], insets: { top: 24 }, state: {} };

test("screen: sin datos, esqueleto con timer de carga y pildora inmersiva", async () => {
  const { clearData } = await import("../src/ui/data.js");
  clearData(); mock();
  const t = await screen(IMM);
  const all = walk(t);
  assert.equal(t.immersive, true);
  assert.equal(t.every.event, "homeTick");
  assert.ok(all.some((n) => n.key === "menuPill") && all.some((n) => n.key === "searchHolder") && all.some((n) => n.key === "heroSkeleton"));
});
test("screen: homeTick carga y pinta hero + rows con acento #10bd8e; nav cambia de seccion", async () => {
  const { clearData } = await import("../src/ui/data.js");
  clearData(); mock();
  assert.deepEqual((await screenEvent({ name: "homeTick" })).state, { homeLoad: false, homeFailed: false });
  const all = walk(await screen(IMM));
  assert.ok(all.some((n) => n.type === "PageView" || (n.key || "").startsWith("slide-")), "hero");
  assert.ok(all.some((n) => n.type === "Image" && n.key === "wordmark"), "wordmark en el header");
  assert.ok(all.filter((n) => n.type === "titleRail").length >= 2);
  const w = all.find((n) => n.key && n.key.startsWith("watch-"));
  assert.equal(w.onPressed.go.play.ref, "m:5");
  const ev = await screenEvent({ name: "nav.tv", state: { section: "home" } });
  assert.equal(ev.state.section, "tv");
  const tv = walk(await screen({ ...IMM, state: ev.state }));
  const rails = tv.filter((n) => n.type === "titleRail");
  assert.ok(rails.length && rails.every((r) => /^tv-/.test(r.key.slice(5))));
  assert.ok(!tv.some((n) => (n.key || "").startsWith("slide-")), "TV sin hero");
});
test("menu: 5 destinos y nav.menu recuerda de donde vino; sin caps, AppBar fusionada", async () => {
  mock();
  const ev = await screenEvent({ name: "nav.menu", state: { section: "series" } });
  assert.equal(ev.state.from, "series");
  const s = JSON.stringify(await screen({ device: "phone", state: ev.state }));
  for (const k of ["menu-home", "menu-movies", "menu-series", "menu-tv", "menu-radio"]) assert.ok(s.includes(k), k);
  const deg = await screen({ device: "phone", state: {} });
  assert.ok(!deg.immersive && deg.appBar.mergeWithKinoBar);
  assert.equal(await screenEvent({ name: "otra" }), null);
});
