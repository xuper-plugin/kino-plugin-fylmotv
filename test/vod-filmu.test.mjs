import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "../src/vod/sources/filmu.js";

const mock = (json, ok = true) => {
  globalThis.kino = {
    fetch: async (url) => /singularity/.test(url)
      ? { ok, status: ok ? 200 : 404, json: () => json }
      : { ok: true, status: 200, text: () => "#EXTM3U\n#EXT-X-VERSION:3" },
  };
};

test("filmu: pelicula, une _base, filtra hosts bloqueados y deja alternativas", async () => {
  mock({ _base: "https://cdn.x", sources: [{ url: "/a/master.m3u8" }, { url: "https://rousav.tech/b.m3u8" }, { url: "https://o.y/c.m3u8" }] });
  const r = await resolve({ kind: "movie", id: 680 });
  assert.equal(r.url, "https://cdn.x/a/master.m3u8");
  assert.deepEqual(r.alternatives.map((a) => a.url), ["https://o.y/c.m3u8"]);
});

test("filmu: sin fuentes -> null", async () => {
  mock({ sources: [] });
  assert.equal(await resolve({ kind: "movie", id: 1 }), null);
  mock(null, false);
  assert.equal(await resolve({ kind: "episode", id: 1, season: 1, episode: 2 }), null);
});
