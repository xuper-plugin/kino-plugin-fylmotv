import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "../src/vod/sources/moviesdrive.js";

const POST_MOVIE = `<a href="https://x.beer/archive/11/">Movie 720p [1GB]</a><a href="https://x.beer/archive/12/">Movie 1080p [2GB]</a><a href="https://x.beer/archive/13/">Movie 1080p ZIP</a>`;
const POST_TV = `(Season 1)<a href="https://x.beer/archive/21/">S01 Episode 1080p</a>(Season 2)<a href="https://x.beer/archive/22/">S02 Episode 720p</a>`;
const ARCH = { 12: "<b>x</b> https://hubcloud.foo/drive/MOVIE1", 22: "EP1 https://hubcloud.foo/drive/E1 EP2 https://hubcloud.foo/drive/E2" };

function install({ hits = [], tmdb, resolverUrl = "https://cdn/v.m3u8", seen = [] } = {}) {
  globalThis.kino = {
    log: () => {},
    tmdb: async () => tmdb ?? null,
    fetch: async (url) => {
      const ok = (body) => ({ ok: true, status: 200, url, headers: {}, text: async () => body });
      if (url.includes("/search.php")) return ok(JSON.stringify({ hits }));
      if (url.endsWith("/m1")) return ok(POST_MOVIE);
      if (url.endsWith("/t1")) return ok(POST_TV);
      const n = /archive\/(\d+)/.exec(url);
      if (n && ARCH[n[1]]) return ok(ARCH[n[1]]);
      return { ok: false, status: 404, url, headers: {}, text: async () => "" };
    },
    plugins: { call: async (_a, _m, a) => { seen.push(a.url); return { streams: [{ url: resolverUrl, kind: "hls" }] }; } },
  };
}

test("moviesdrive: pelicula -> mejor archive -> hubcloud al resolver", async () => {
  const seen = [];
  install({ seen, tmdb: { title: "The Movie", release_date: "2020-05-01" }, hits: [
    { document: { post_title: "The Movie Season 1", permalink: "/bad/" } },
    { document: { post_title: "The Movie (2020) 1080p", permalink: "/m1" } },
  ] });
  const r = await resolve({ kind: "movie", id: 1 });
  assert.equal(seen[0], "https://hubcloud.foo/drive/MOVIE1");
  assert.equal(r.url, "https://cdn/v.m3u8");
  assert.equal(r.label, "MoviesDrive");
});

test("moviesdrive: episodio usa la temporada y el EP", async () => {
  const seen = [];
  install({ seen, tmdb: { name: "Show" }, hits: [{ document: { post_title: "Show Season 1 2", permalink: "/t1" } }] });
  const r = await resolve({ kind: "episode", id: 2, season: 2, episode: 2 });
  assert.equal(seen[0], "https://hubcloud.foo/drive/E2");
  assert.ok(r.url);
});

test("moviesdrive: sin coincidencia o sin tmdb -> null", async () => {
  install({ tmdb: { title: "Zzz" }, hits: [{ document: { post_title: "Other", permalink: "/m1" } }] });
  assert.equal(await resolve({ kind: "movie", id: 3 }), null);
  install({});
  assert.equal(await resolve({ kind: "movie", id: 3 }), null);
});
