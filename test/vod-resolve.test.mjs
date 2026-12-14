import test from "node:test";
import assert from "node:assert/strict";
import { resolveVod } from "../src/vod/resolve.js";

function install({ addon, resolver }) {
  globalThis.kino = {
    storage: { get: () => undefined },
    tmdb: async () => ({ id: 5, title: "P", external_ids: { imdb_id: "tt9" } }),
    fetch: async (url) => {
      const u = new URL(url);
      assert.equal(u.pathname, "/stream/movie/tt9.json");
      return addon ? { ok: true, status: 200, json: () => ({ streams: addon }) } : { ok: false, status: 404, json: () => null };
    },
    plugins: { call: resolver || (async () => { throw new Error("no"); }) },
  };
}

test("direct stream passes (stream unico)", async () => {
  install({ addon: [{ url: "https://x/a.m3u8", name: "A" }, { infoHash: "abc" }] });
  const r = await resolveVod("m:5");
  assert.equal(r.url, "https://x/a.m3u8");
  assert.equal(r.mime, "application/x-mpegURL");
  assert.equal(r.alternatives, undefined);
});

test("varios streams: mejor + alternatives", async () => {
  install({ addon: [{ url: "https://x/a.m3u8" }, { url: "https://x/b.mp4" }] });
  const r = await resolveVod("m:5");
  assert.equal(typeof r.url, "string");
  assert.equal(r.alternatives.length, 1);
  assert.equal(r.streams, undefined);
});

test("embed goes through resolver", async () => {
  install({ addon: [{ url: "https://host/embed/1" }], resolver: async (_d, _m, a) => ({ streams: [{ url: "https://cdn/v.mp4", kind: "mp4", server: "S", referer: a.url }] }) });
  const r = await resolveVod("m:5");
  assert.deepEqual(r, { url: "https://cdn/v.mp4", mime: "video/mp4", label: "S", headers: { Referer: "https://host/embed/1" } });
});

test("provider_missing does not throw", async () => {
  install({ addon: [{ url: "https://host/embed/1" }, { url: "https://x/b.mp4" }], resolver: async () => { throw Object.assign(new Error("m"), { code: "provider_missing" }); } });
  const r = await resolveVod("m:5");
  assert.equal(r.url, "https://x/b.mp4");
});

test("addon 404 / sin streams -> null", async () => {
  install({ addon: null });
  assert.equal(await resolveVod("m:5"), null);
});

test("tope de 3 streams: no sigue llamando al resolver", async () => {
  let calls = 0;
  install({ addon: [1, 2, 3, 4, 5].map((i) => ({ url: "https://host/embed/" + i })), resolver: async (_d, _m, a) => { calls++; return { streams: [{ url: a.url + ".mp4", kind: "mp4" }] }; } });
  const r = await resolveVod("m:5");
  assert.equal(calls, 3);
  assert.equal(r.alternatives.length, 2);
});
