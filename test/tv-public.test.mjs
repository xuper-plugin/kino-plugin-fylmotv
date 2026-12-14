import test from "node:test";
import assert from "node:assert/strict";
import { resolvePublicIptv } from "../src/tv/publicIptv.js";

const mock = (routes) => {
  const calls = [];
  globalThis.kino = { storage: { get() {} }, fetch: async (u) => {
    calls.push(u);
    const r = routes(u);
    if (r instanceof Error) throw r;
    return { ok: r.status === 200, status: r.status, json: async () => r.body };
  } };
  return calls;
};

test("devuelve el primer stream", async () => {
  const calls = mock(() => ({ status: 200, body: { streams: [{ url: "http://x/a.m3u8" }, { url: "http://x/b" }] } }));
  assert.deepEqual(await resolvePublicIptv("public8934:ch1", { public_catalog_id: "ch1" }), { url: "http://x/a.m3u8", mime: "application/x-mpegURL" });
  assert.equal(calls[0], "https://ip-tv.hatip.dev/stream/tv/ch1.json");
});

test("id derivado del mediaId", async () => {
  const calls = mock(() => ({ status: 200, body: { streams: [{ url: "http://x/a" }] } }));
  assert.equal((await resolvePublicIptv("public8934:ch2", {})).url, "http://x/a");
  assert.ok(calls[0].endsWith("/stream/tv/ch2.json"));
});

test("404 / sin streams → null", async () => {
  mock(() => ({ status: 404 }));
  assert.equal(await resolvePublicIptv("public8934:z", {}), null);
  mock(() => ({ status: 200, body: { streams: [] } }));
  assert.equal(await resolvePublicIptv("public8934:z", {}), null);
});

test("quita un public- inicial y no usa el host muerto", async () => {
  const calls = mock(() => ({ status: 404 }));
  assert.equal(await resolvePublicIptv("public8934:public-AndTV.in", {}), null);
  assert.deepEqual(calls, ["https://ip-tv.hatip.dev/stream/tv/AndTV.in.json"]);
});
