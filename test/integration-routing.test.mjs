import { test } from "node:test";
import assert from "node:assert/strict";
import { resolve, search } from "../src/plugin.js";

function mock() {
  const urls = [];
  globalThis.kino = {
    secret: () => "k",
    storage: { get: () => null, set() {} },
    log() {},
    fetch: async (u) => { urls.push(String(u)); return { ok: false, status: 500, text: () => "", json: () => ({}) }; },
  };
  return urls;
}

test("radio -> TuneIn", async () => {
  const u = mock();
  await resolve("radio:s1");
  assert.ok(u.some((x) => /radiotime|tunein/.test(x)), u.join());
});
test("tv:pluto -> boot.pluto.tv", async () => {
  const u = mock();
  await resolve("tv:pluto:ch1");
  assert.ok(u.some((x) => /pluto\.tv/.test(x)), u.join());
});
test("tv:public8934 -> public iptv (not pluto)", async () => {
  const u = mock();
  await resolve("tv:public8934:x");
  assert.ok(!u.some((x) => /pluto\.tv/.test(x)));
});
test("tv unknown provider -> null, VOD -> streams list", async () => {
  mock();
  assert.equal(await resolve("tv:zzz:1"), null);
  assert.ok(Array.isArray((await resolve("m:123")).streams));
});
test("search -> TMDB", async () => {
  const u = mock();
  await search("q");
  assert.ok(u.some((x) => /themoviedb/.test(x)), u.join());
});
