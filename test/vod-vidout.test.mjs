import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "../src/vod/sources/vidout.js";

const mock = (json, ok = true) => {
  globalThis.kino = {
    fetch: async (url) => /\/movie\//.test(url)
      ? { ok, status: ok ? 200 : 404, json: () => json }
      : { ok: true, status: 200, text: () => "#EXTM3U" },
  };
};

test("vidout: pelicula -> url HLS validada", async () => {
  mock({ url: "https://cdn.x/master.m3u8" });
  const r = await resolve({ kind: "movie", id: 680 });
  assert.equal(r.url, "https://cdn.x/master.m3u8");
  assert.equal(r.label, "Vidout");
});

test("vidout: respuesta sin url -> null", async () => {
  mock({});
  assert.equal(await resolve({ kind: "movie", id: 1 }), null);
  mock(null, false);
  assert.equal(await resolve({ kind: "movie", id: 1 }), null);
});
