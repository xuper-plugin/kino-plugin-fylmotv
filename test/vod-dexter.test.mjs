import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "../src/vod/sources/dexter.js";

const M = (r) => `#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1,RESOLUTION=${r}\nv.m3u8`;
function install(pages) {
  const seen = [];
  globalThis.kino = {
    fetch: async (url, o) => {
      seen.push(url);
      const body = pages[url];
      return body === undefined
        ? { ok: false, status: 404, headers: {}, text: async () => "" }
        : { ok: true, status: 200, headers: {}, text: async () => body };
    },
  };
  return seen;
}

test("dexter: pelicula, toma el primer server con master y la mayor calidad", async () => {
  install({
    "https://dexter.pw/api/s/1/movie/680?v=3": M("1280x720") + "\n" + M("1920x800"),
    "https://dexter.pw/api/s/2/movie/680?v=3": M("3840x1600"),
  });
  const r = await resolve({ kind: "movie", id: 680 });
  assert.equal(r.url, "https://dexter.pw/api/s/1/movie/680?v=3");
  assert.equal(r.label, "Dexter 1080p");
  assert.equal(r.headers.Referer, "https://dexter.pw/");
});

test("dexter: episodio usa /tv/<id>/<s>/<e>", async () => {
  const seen = install({ "https://dexter.pw/api/s/21/tv/1399/2/3?v=3": M("3840x1600") });
  const r = await resolve({ kind: "episode", id: 1399, season: 2, episode: 3 });
  assert.equal(r.label, "Dexter 2160p");
  assert.ok(seen.includes("https://dexter.pw/api/s/5/tv/1399/2/3?v=3"));
});

test("dexter: null si <1080p o sin servers", async () => {
  install({ "https://dexter.pw/api/s/21/movie/1?v=3": M("1280x720") });
  assert.equal(await resolve({ kind: "movie", id: 1 }), null);
  install({});
  assert.equal(await resolve({ kind: "movie", id: 2 }), null);
});
