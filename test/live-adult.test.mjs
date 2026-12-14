import test from "node:test";
import assert from "node:assert/strict";
import { ensureLive, liveList, liveCats, clearLive } from "../src/live/live.js";
import { liveView } from "../src/live/livepage.js";

const DATA = {
  v: 1, kind: "tv",
  categories: [{ id: "tv-noticias", title: "TV · Noticias" }, { id: "tv-adultos", title: "TV · Adultos" }],
  channels: [
    { ref: "tv:direct:https://x/1.m3u8", name: "Canal Uno", logo: "l1", cat: "noticias" },
    { ref: "tv:direct:https://x/2.m3u8", name: "Canal XXX", logo: "l2", cat: "adultos" },
    { ref: "tv:direct:https://x/3.m3u8", name: "Canal Tag", logo: "l3", cat: "noticias", adult: true },
  ],
};
const nodes = (n, out = []) => { if (n && typeof n === "object") { if (n.type) out.push(n); for (const v of Object.values(n)) if (Array.isArray(v)) v.forEach((c) => nodes(c, out)); else if (v && typeof v === "object") nodes(v, out); } return out; };

test("en vivo +18: nunca en Todas ni en búsquedas; solo en su categoría, como items adult de Kino", async () => {
  clearLive();
  globalThis.kino = { fetch: async () => ({ ok: true, base64: () => "x" }), crypto: { gunzip: () => JSON.stringify(DATA) }, storage: { get: () => null, set() {} } };
  await ensureLive("tv");
  assert.deepEqual(liveList("tv").map((c) => c.title), ["Canal Uno"], "Todas");
  assert.deepEqual(liveList("tv", { query: "canal" }).map((c) => c.title), ["Canal Uno"], "búsqueda");
  assert.deepEqual(liveList("tv", { cat: "tv-noticias" }).map((c) => c.title), ["Canal Uno"], "otra categoría");
  const adult = liveList("tv", { cat: "tv-adultos" });
  assert.deepEqual(adult.map((c) => [c.title, c.adult]), [["Canal XXX", true]]);
  assert.equal(liveCats("tv").find((c) => c.id === "tv-adultos").title, "TV · Adultos +18");

  const page = liveView({ device: "phone", state: { liveCat: "tv-adultos" }, caps: ["immersive"], insets: { top: 0, bottom: 0, left: 0, right: 0 } }, "tv");
  const grid = nodes(page).find((n) => n.key === "liveGridAdult");
  assert.equal(grid.type, "titleGrid", "Kino's own grid (its 18+ lock applies)");
  assert.equal(grid.items[0].adult, true);
  assert.ok(!nodes(page).some((n) => String(n.key || "").startsWith("chan-")), "no custom cards for 18+");
});
