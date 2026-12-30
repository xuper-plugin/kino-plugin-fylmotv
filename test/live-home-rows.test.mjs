import { test } from "node:test";
import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
const pv = { v: 1, tv: [{ ref: "tv:a", name: "A", logo: "l" }], radio: [{ ref: "radio:b", name: "B", logo: "l" }] };
globalThis.kino = {
  fetch: async () => ({ ok: true, base64: () => gzipSync(JSON.stringify(pv)).toString("base64") }),
  crypto: { gunzip: (b) => require_gunzip(b) },
};
const require_gunzip = (b) => JSON.stringify(JSON.parse(globalThis.__x = require("node:zlib").gunzipSync(Buffer.from(b, "base64")).toString("utf8")));
const { ensureLivePreview, clearLive } = await import("../src/live/live.js");
const { homeView } = await import("../src/ui/home.js");
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

const card = (i) => ({ id: "m" + i, ref: "m:" + i, title: "T" + i, kind: "movie", poster: "p", backdrop: "b" });
const data = { rows: [{ id: "home.1", title: "Tendencias", titleEn: "Trending", items: Array.from({ length: 12 }, (_, i) => card(i + 1)) }] };

const flat = (n) => [n, ...(n.children || []).flatMap(flat)];
const inicio = (d) => homeView({ device: "phone", state: { worldsTried: true } }, d).body.children.find((n) => n.key === "home-scroll").items;

test("Inicio: TV en vivo before Radio, a tap plays the channel; absent without preview", async () => {
  clearLive();
  assert.ok(!inicio(data).some((n) => n.key === "rail-live_tv"));
  await ensureLivePreview();
  const rows = inicio(data), keys = rows.map((n) => n.key);
  assert.ok(keys.indexOf("rail-live_tv") >= 0 && keys.indexOf("rail-live_tv") < keys.indexOf("rail-live_radio"), keys.join(","));
  const tv = rows.find((n) => n.key === "rail-live_tv");
  const cardOf = (n) => flat(n).find((x) => x.onTap);
  assert.equal(flat(tv).find((x) => x.type === "Text").text, "TV en vivo");
  assert.equal(cardOf(tv).onTap.go.title.ref, "tv:a");
  assert.equal(flat(tv).find((x) => x.type === "Image").fit, "contain");
  assert.equal(cardOf(rows.find((n) => n.key === "rail-live_radio")).onTap.go.title.ref, "radio:b");
  const none = inicio({ rows: [] }).map((n) => n.key);
  assert.ok(none.includes("rail-live_tv") && none.includes("rail-live_radio"));
  clearLive();
});
