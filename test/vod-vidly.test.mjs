import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "../src/vod/sources/vidly.js";

function install(pages) {
  const seen = [];
  globalThis.kino = {
    fetch: async (url, o) => {
      seen.push({ url, o });
      const body = pages[url];
      return body === undefined
        ? { ok: false, status: 404, url, headers: {}, text: async () => "" }
        : { ok: true, status: 200, url, headers: {}, text: async () => body };
    },
  };
  return seen;
}
const html = (h) => `<html><link rel="preload" href="${h}" as="fetch" crossorigin></html>`;

test("vidly: pelicula -> /movie/<id>, preload href (&amp; decodificado), probe y headers", async () => {
  const seen = installAndRun();
  function installAndRun() {
    return install({
      "https://vidly.pro/movie/680": html("https://cdn.x/master.m3u8?a=1&amp;b=2"),
      "https://cdn.x/master.m3u8?a=1&b=2": "#EXTM3U",
    });
  }
  const r = await resolve({ kind: "movie", id: 680 });
  assert.equal(r.url, "https://cdn.x/master.m3u8?a=1&b=2");
  assert.equal(r.mime, "application/x-mpegURL");
  assert.equal(r.headers.Origin, "https://vidly.pro");
  assert.equal(r.headers.Referer, "https://vidly.pro/movie/680");
  assert.equal(seen[0].o.headers.Referer, "https://vidly.pro/");
});

test("vidly: episodio -> /tv/<id>/<s>/<e>", async () => {
  install({
    "https://vidly.pro/tv/1399/2/3": html("https://cdn.x/v/stream"),
    "https://cdn.x/v/stream": "x",
  });
  const r = await resolve({ kind: "episode", id: 1399, season: 2, episode: 3 });
  assert.equal(r.url, "https://cdn.x/v/stream");
  assert.equal(r.mime, undefined);
});

test("vidly: sin resultado -> null (404, sin preload, href no http, probe falla, throw)", async () => {
  install({});
  assert.equal(await resolve({ kind: "movie", id: 1 }), null);
  install({ "https://vidly.pro/movie/2": "<html></html>" });
  assert.equal(await resolve({ kind: "movie", id: 2 }), null);
  install({ "https://vidly.pro/movie/3": html("/rel/path") });
  assert.equal(await resolve({ kind: "movie", id: 3 }), null);
  install({ "https://vidly.pro/movie/4": html("https://cdn.x/dead.m3u8") });
  assert.equal(await resolve({ kind: "movie", id: 4 }), null);
  globalThis.kino = { fetch: async () => { throw new Error("boom"); } };
  assert.equal(await resolve({ kind: "movie", id: 5 }), null);
});
