import test from "node:test";
import assert from "node:assert/strict";
import { ensureLive, clearLive } from "../src/live/live.js";
import { liveView } from "../src/live/livepage.js";
import { screenEvent } from "../src/plugin.js";
import { checkScreenTree } from "../sdk/screen.mjs";

// a big list, like the real ones (TV 13k channels and 54 categories, Radio 29k): the page must stay under Kino's 600 nodes
const CATS = Array.from({ length: 55 }, (_, i) => ({ id: `tv-c${i}`, title: `TV · Categoría ${i}` }));
const DATA = { v: 1, kind: "tv", categories: [...CATS, { id: "tv-adultos", title: "TV · Adultos" }], channels: [
  ...Array.from({ length: 3000 }, (_, i) => ({ ref: `tv:direct:https://x/${i}.m3u8`, name: `Canal ${i}`, logo: "https://l/x.png", cat: `c${i % 55}` })),
  ...Array.from({ length: 700 }, (_, i) => ({ ref: `tv:direct:https://a/${i}.m3u8`, name: `Adulto ${i}`, logo: "https://l/a.png", cat: "adultos" })),
] };
const nodes = (n, out = []) => { if (n && typeof n === "object") { if (n.type) out.push(n); for (const v of Object.values(n)) if (Array.isArray(v)) v.forEach((c) => nodes(c, out)); else if (v && typeof v === "object") nodes(v, out); } return out; };
const view = (state) => liveView({ device: "phone", state, caps: ["immersive"], insets: { top: 24, bottom: 24, left: 0, right: 0 } }, "tv");

test("en vivo: una lista enorme no pasa del límite de nodos de Kino y se pagina", async () => {
  clearLive();
  globalThis.kino = { fetch: async () => ({ ok: true, base64: () => "x" }), crypto: { gunzip: () => JSON.stringify(DATA) }, storage: { get: () => null, set() {} } };
  await ensureLive("tv");

  const first = view({});
  assert.equal(first.type, "Scaffold");
  assert.equal(first.body.type, "SingleChildScrollView", "toda la página hace scroll");
  assert.equal(first.appBar.title, "TV en vivo", "barra propia con título");
  assert.equal(first.appBar.leading.icon, "arrow_back");
  assert.ok(!nodes(first).some((n) => /^(headerLogo|navChips|nav\.)/.test(String(n.key || ""))), "sin logo ni pills del header");
  assert.equal(view({ liveQuery: "espn" }).appBar.leading.icon, "close", "buscando: la X limpia la búsqueda");
  assert.deepEqual(checkScreenTree(first).dropped, [], "Todas: nada descartado por Kino");
  const titles = (t) => nodes(t).filter((n) => String(n.key || "").endsWith("-name")).map((n) => n.text);
  assert.equal(titles(first)[0], "Canal 0");
  const next = nodes(first).find((n) => n.key === "liveNext");
  assert.equal(next.onPressed, "livePageNext");
  assert.ok(!nodes(first).some((n) => n.key === "livePrev"), "en la primera página no hay Anterior");

  const second = view({ livePage: 1 });
  assert.deepEqual(checkScreenTree(second).dropped, []);
  assert.notEqual(titles(second)[0], "Canal 0", "la página 2 muestra otros canales");
  assert.ok(nodes(second).some((n) => n.key === "livePrev"));

  const adult = view({ liveCat: "tv-adultos" });
  assert.deepEqual(checkScreenTree(adult).dropped, [], "+18: dentro de los límites");
  assert.ok(nodes(adult).find((n) => n.key === "liveGridAdult").items.length <= 500, "titleGrid de Kino: 500 items como mucho");
});

test("en vivo: Siguiente/Anterior mueven la página; buscar o cambiar de categoría vuelve a la primera", async () => {
  const ev = (name, state = {}, value) => screenEvent({ name, state, ...(value !== undefined ? { value } : {}) });
  assert.equal((await ev("livePageNext", { livePage: 2 })).state.livePage, 3);
  assert.equal((await ev("livePagePrev", { livePage: 0 })).state.livePage, 0);
  assert.equal((await ev("liveSearch", { livePage: 4 }, "espn")).state.livePage, 0);
  assert.equal((await ev("liveCat.tv-c3", { livePage: 4 })).state.livePage, 0);
  assert.equal((await ev("liveClear", { livePage: 4 })).state.livePage, 0);
});
