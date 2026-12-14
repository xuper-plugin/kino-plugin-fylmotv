import { test } from "node:test";
import assert from "node:assert/strict";
import { navSection, isSection } from "../src/ui/shell.js";
import { fourkView } from "../src/fourk/page.js";
import { resolve } from "../src/plugin.js";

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

test("4k: detail has one go.play button per copy, and Volver", () => {
  const d = { title: "Peli", kind: "m", poster: "p", items: [{ ref: "4k:a", label: "2160p" }, { ref: "4k:b", label: "HDR" }] };
  const t = view({ fourkDetail: d });
  const plays = find(t, (n) => n.onPressed && n.onPressed.go && n.onPressed.go.play).map((n) => n.onPressed.go.play);
  assert.deepEqual(plays.map((p) => p.ref), ["4k:a", "4k:b"]);
  assert.equal(plays[0].title, "Peli · 2160p");
  assert.equal(plays[0].kind, "movie");
  assert.ok(find(t, (n) => n.onPressed === "fourkBack").length >= 1);
  assert.equal(find(t, (n) => n.onBack)[0].onBack, "fourkBack");
});

test("4k: failed detail", () => {
  const t = view({ fourkDetailFailed: true });
  assert.ok(texts(t).includes("No pudimos abrir este título."));
  assert.ok(find(t, (n) => n.onPressed === "fourkBack").length >= 1);
});

test("4k: resolve with the stub is unavailable", async () => {
  globalThis.kino = { storage: { get: () => undefined, set() {} }, fetch: async () => { throw new Error("net"); }, log() {}, error: (code, msg, o) => Object.assign(new Error(msg), { code, ...(o || {}) }) };
  await assert.rejects(() => resolve("4k:x"), (e) => e.code === "unavailable" || e.code === "permission_denied");
});
