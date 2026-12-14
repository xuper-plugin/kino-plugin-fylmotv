import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "../src/vod/sources/pressplay.js";

const calls = [];
const mock = (byProvider) => {
  calls.length = 0;
  globalThis.kino = {
    fetch: async (url, o) => {
      calls.push({ url, o });
      const j = byProvider[new URL(url).searchParams.get("source")];
      if (j === 429) return { ok: false, status: 429 };
      return j ? { ok: true, status: 200, json: () => j } : { ok: false, status: 404 };
    },
  };
};

test("pressplay: pelicula, una url por proveedor, key en header", async () => {
  mock({ quasar: { sources: [{ url: "https://a/1.m3u8" }] }, fsonic: { sources: [{ url: "https://b/2.m3u8" }] } });
  const r = await resolve({ kind: "movie", id: 680 });
  assert.equal(r.url, "https://a/1.m3u8");
  assert.deepEqual(r.alternatives.map((a) => a.url), ["https://b/2.m3u8"]);
  assert.match(calls[0].url, /\/v1\/movie\/680\?source=quasar$/);
  assert.equal(calls[0].o.headers["x-player-key"].length, 64);
});

test("pressplay: episodio usa tv/id/s/e", async () => {
  mock({ quasar: { sources: [{ url: "https://a/1.m3u8" }] } });
  await resolve({ kind: "episode", id: 1399, season: 2, episode: 3 });
  assert.match(calls[0].url, /\/v1\/tv\/1399\/2\/3\?source=quasar$/);
});

test("pressplay: 429 corta; sin fuentes -> null", async () => {
  mock({ quasar: 429, scrapify: { sources: [{ url: "https://x/y.m3u8" }] } });
  assert.equal(await resolve({ kind: "movie", id: 1 }), null);
  assert.equal(calls.length, 1);
  mock({});
  assert.equal(await resolve({ kind: "movie", id: 1 }), null);
});
