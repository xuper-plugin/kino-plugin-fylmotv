import test from "node:test";
import assert from "node:assert/strict";
import { resolve, id } from "../src/vod/sources/watched.js";

const mock = (capture) => { globalThis.kino = { browser: { capture }, log() {} }; };

test("movie: captures the page and prefers the manifest", async () => {
  let seen;
  mock(async (url, opts) => {
    seen = { url, opts };
    return {
      media: [{ url: "https://cdn.x/seg1.ts" }, { url: "https://cdn.x/a.mp4" }, { url: "https://cdn.x/master.m3u8", headers: { Referer: "https://watched.cx/", Range: "x" } }],
      subtitles: [{ url: "https://s.x/es.vtt", lang: "es" }],
    };
  });
  const s = await resolve({ kind: "movie", id: 603 });
  assert.equal(id, "watched");
  assert.equal(seen.url, "https://watched.cx/movie/603");
  assert.equal(s.url, "https://cdn.x/master.m3u8");
  assert.equal(s.headers.Referer, "https://watched.cx/");
  assert.equal(s.headers.Range, undefined);
  assert.equal(s.alternatives[0].url, "https://cdn.x/a.mp4");
  assert.deepEqual(s.subtitles, [{ lang: "es", url: "https://s.x/es.vtt" }]);
});

test("episode: tv url with s and e", async () => {
  let url;
  mock(async (u) => { url = u; return { requests: [{ method: "GET", url: "https://cdn.x/v.m3u8" }] }; });
  const s = await resolve({ kind: "episode", id: 1399, season: 2, episode: 5 });
  assert.equal(url, "https://watched.cx/tv/1399?s=2&e=5");
  assert.equal(s.url, "https://cdn.x/v.m3u8");
});

test("null when nothing playable or capture throws", async () => {
  mock(async () => ({ media: [{ url: "https://cdn.x/seg.ts" }] }));
  assert.equal(await resolve({ kind: "movie", id: 1 }), null);
  mock(async () => { throw Object.assign(new Error("t"), { code: "timeout" }); });
  assert.equal(await resolve({ kind: "movie", id: 1 }), null);
});
