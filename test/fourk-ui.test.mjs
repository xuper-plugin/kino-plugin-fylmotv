import { test } from "node:test";
import assert from "node:assert/strict";
import { navSection, isSection } from "../src/ui/shell.js";
import { fourkView } from "../src/fourk/page.js";
import { resolve } from "../src/plugin.js";
import { checkScreenTree } from "../sdk/screen.mjs";

const find = (n, f, out = []) => { if (n && typeof n === "object") { if (f(n)) out.push(n); for (const v of Object.values(n)) find(v, f, out); } return out; };
const view = (state) => fourkView({ state, device: "phone" });
const texts = (t) => find(t, (n) => n.type === "Text").map((n) => n.text);

test("4k: section and nav", () => {
  assert.equal(navSection("nav.4k"), "4k");
  assert.ok(isSection("4k"));
});

test("4k: loading shows the timer, failure and empty show messages", () => {
  const l = view({});
  assert.ok(texts(l).includes("Cargando…"));
  assert.deepEqual(find(l, (n) => n.every && typeof n.every === "object").map((n) => n.every), [{ ms: 1000, event: "fourkTick" }]);
  const f = view({ fourkFailed: true });
  assert.ok(texts(f).includes("No pudimos cargar el contenido 4K."));
  assert.equal(find(f, (n) => n.every && typeof n.every === "object").length, 0);
  assert.ok(texts(view({ fourkItems: [] })).includes("Sin resultados."));
});

test("4k: grid cards open the detail", () => {
  const items = [1, 2, 3, 4].map((i) => ({ id: "i" + i, title: "T" + i, year: 2020, poster: "p" + i, url: "https://x/" + i, kind: "m" }));
  const t = view({ fourkItems: items });
  assert.equal(find(t, (n) => n.type === "GridView")[0].children.length, 4);
  assert.deepEqual(find(t, (n) => n.onTap && n.onTap.event === "fourkOpen").map((n) => n.onTap.arg), items.map((i) => i.url));
  assert.equal(find(t, (n) => n.type === "TextField")[0].onSubmitted, "fourkSearch");
});

test("4k: detail has one go.play row per copy (best resolution, then lightest), and an X that closes it", () => {
  const d = { title: "Peli", kind: "m", poster: "p", items: [{ ref: "4k:a", label: "1080p · 9 GB" }, { ref: "4k:b", label: "2160p · HDR · 50 GB" }, { ref: "4k:c", label: "2160p · HDR · 20 GB" }] };
  const t = view({ fourkDetail: d });
  const rows = find(t, (n) => n.type === "ListTile");
  assert.deepEqual(rows.map((n) => n.onTap.go.play.ref), ["4k:c", "4k:b", "4k:a"]);
  assert.deepEqual(rows.map((n) => [n.title, n.subtitle]), [["2160p · HDR", "20 GB"], ["2160p · HDR", "50 GB"], ["1080p", "9 GB"]]);
  assert.equal(rows[0].onTap.go.play.title, "Peli · 2160p · HDR · 20 GB");
  assert.equal(rows[0].onTap.go.play.kind, "movie");
  const lead = find(t, (n) => n.key === "fourkLeave")[0];
  assert.deepEqual([lead.icon, lead.onPressed], ["close", "fourkBack"]);
  assert.equal(t.onBack, "fourkBack");
});

test("4k: copies known to play go first; a download-only copy is left out; none left says so", () => {
  const d = { title: "Peli", kind: "m", poster: "p", items: [{ ref: "4k:g", label: "2160p · 70 GB", stream: false }, { ref: "4k:r", label: "1080p · 9 GB", stream: true }, { ref: "4k:u", label: "2160p · 20 GB", stream: null }] };
  const rows = find(view({ fourkDetail: d }), (n) => n.type === "ListTile");
  assert.deepEqual(rows.map((n) => n.onTap.go.play.ref), ["4k:r", "4k:u"]);
  const none = view({ fourkDetail: { ...d, items: [d.items[0]] } });
  assert.equal(find(none, (n) => n.type === "ListTile").length, 0);
  assert.ok(texts(none).includes("Este título no tiene copias para ver en línea ahora."));
});

test("4k: a series lists its episodes in order, \"T1 E2\" over the copy", () => {
  const d = { title: "Dark", kind: "s", poster: "p", items: [{ ref: "4k:2", label: "T1 E2 · 2160p · SDR · 9 GB" }, { ref: "4k:1", label: "T1 E1 · 2160p · SDR · 8 GB" }] };
  const rows = find(view({ fourkDetail: d }), (n) => n.type === "ListTile");
  assert.deepEqual(rows.map((n) => [n.title, n.subtitle]), [["T1 E1", "2160p · SDR · 8 GB"], ["T1 E2", "2160p · SDR · 9 GB"]]);
});

test("4k: its own bar, no section pills: an arrow home, and an X that closes a search", () => {
  const t = view({ fourkItems: [] });
  assert.equal(find(t, (n) => n.key === "navChips").length, 0);
  assert.deepEqual(find(t, (n) => n.type === "IconButton").map((n) => [n.icon, n.onPressed]), [["arrow_back", "nav.home"]]);
  const s = view({ fourkItems: [], fourkQuery: "dune" });
  assert.deepEqual(find(s, (n) => n.type === "IconButton").map((n) => [n.icon, n.onPressed]), [["close", "fourkClear"]]);
  assert.ok(texts(s).includes("Resultados para «dune»"));
});

test("4k: «Cargar más» while the site has more, «Reintentar» after a failed page", () => {
  const items = [{ id: "a", title: "A", year: 2020, poster: "p", url: "https://x/a", kind: "m" }];
  const btn = (s) => find(view(s), (n) => n.key === "fourkMoreBtn")[0];
  assert.equal(btn({ fourkItems: items }), undefined);
  assert.deepEqual([btn({ fourkItems: items, fourkMore: true }).labelText, btn({ fourkItems: items, fourkMore: true }).onPressed], ["Cargar más", "fourkMore"]);
  assert.equal(btn({ fourkItems: items, fourkMore: true, fourkMoreFailed: true }).labelText, "Reintentar");
});

test("4k: fourkMore loads the next page after the titles on show", async () => {
  const card = (s) => `<a href="/${s}/" class="movie-card"><img src="https://i/${s}.jpg"><h3 class="movie-card-title">${s}</h3><p class="movie-card-meta">2024</p></a>`;
  const urls = [];
  globalThis.kino = { storage: { get: () => undefined, set() {} }, log() {}, error: (c, m) => Object.assign(new Error(m), { code: c }),
    fetch: async (u) => { urls.push(u); const body = u.includes("domains.json") ? JSON.stringify({ "4khdhub": "https://4khdhub.one" }) : card("b") + card("c") + '<a class="pagination-next">';
      return { ok: true, status: 200, text: () => body, json: () => JSON.parse(body) }; } };
  const { screenEvent } = await import("../src/plugin.js");
  const prev = [{ id: "b", title: "b", year: 2024, poster: "https://i/b.jpg", url: "https://4khdhub.one/b/", kind: "m" }];
  const out = await screenEvent({ name: "fourkMore", state: { fourkQuery: "x", fourkPage: 1, fourkItems: prev } });
  assert.ok(urls.includes("https://4khdhub.one/page/2/?s=x"));
  assert.deepEqual(out.state.fourkItems.map((i) => i.title), ["b", "c"]);
  assert.deepEqual([out.state.fourkPage, out.state.fourkMore], [2, true]);
  globalThis.kino.fetch = async () => { throw new Error("net"); };
  assert.deepEqual((await screenEvent({ name: "fourkMore", state: { fourkPage: 2, fourkItems: prev } })).state, { fourkMoreFailed: true });
});

for (const device of ["phone", "tv"]) {
  test(`4k ${device}: the list, the detail and a failed detail are valid trees with no drops`, () => {
    const items = [1, 2].map((i) => ({ id: "i" + i, title: "T" + i, year: 2020, poster: "https://x/p" + i + ".jpg", url: "https://x/" + i, kind: "m" }));
    const d = { title: "Peli", kind: "m", poster: "https://x/p.jpg", items: [{ ref: "4k:https://a", label: "2160p · DV HDR · 20 GB", stream: true }, { ref: "4k:https://b", label: "2160p · 70 GB", stream: false }] };
    for (const state of [{}, { fourkItems: items }, { fourkItems: items, fourkQuery: "x", fourkMore: true }, { fourkItems: items, fourkMore: true, fourkMoreFailed: true }, { fourkDetail: d }, { fourkDetailFailed: true }]) {
      const r = checkScreenTree(fourkView({ state, device }), "es", undefined, { apiVersion: 35 });
      assert.deepEqual(r.dropped, [], JSON.stringify(state));
    }
  });
}

test("4k: failed detail", () => {
  const t = view({ fourkDetailFailed: true });
  assert.ok(texts(t).includes("No pudimos abrir este título."));
  assert.ok(find(t, (n) => n.onPressed === "fourkBack").length >= 1);
});

test("4k: resolve with the stub is unavailable", async () => {
  globalThis.kino = { storage: { get: () => undefined, set() {} }, fetch: async () => { throw new Error("net"); }, log() {}, error: (code, msg, o) => Object.assign(new Error(msg), { code, ...(o || {}) }) };
  await assert.rejects(() => resolve("4k:x"), (e) => e.code === "unavailable" || e.code === "permission_denied");
});
