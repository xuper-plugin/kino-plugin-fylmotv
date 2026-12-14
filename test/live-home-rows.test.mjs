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
const { homeRows } = await import("../src/ui/rows.js");
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

const card = (i) => ({ id: "m" + i, ref: "m:" + i, title: "T" + i, kind: "movie", poster: "p", backdrop: "b" });
const data = { rows: [{ id: "home.1", title: "Tendencias", titleEn: "Trending", items: Array.from({ length: 12 }, (_, i) => card(i + 1)) }] };

test("homeRows: TV en vivo right before the Top 10, Radio right after; absent without preview", async () => {
  clearLive();
  assert.ok(!homeRows(data, "all").some((n) => n.key === "rail-live_tv"));
  await ensureLivePreview();
  const keys = homeRows(data, "all").map((n) => n.key);
  assert.deepEqual(keys.slice(0, 3), ["rail-live_tv", "top10", "rail-live_radio"]);
  const tv = homeRows(data, "all")[0];
  const flat = (n) => [n, ...(n.children || []).flatMap(flat)];
  const cardOf = (n) => flat(n).find((x) => x.onTap);
  assert.equal(flat(tv).find((x) => x.type === "Text").text, "TV en vivo");
  assert.equal(cardOf(tv).onTap.go.title.ref, "tv:a");
  assert.equal(flat(tv).find((x) => x.type === "Image").fit, "contain");
  assert.equal(cardOf(homeRows(data, "all")[2]).onTap.go.title.ref, "radio:b");
  const none = homeRows({ rows: [] }, "all").map((n) => n.key);
  assert.deepEqual(none.slice(0, 2), ["rail-live_tv", "rail-live_radio"]);
  clearLive();
});
