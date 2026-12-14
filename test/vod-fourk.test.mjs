import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "../src/vod/sources/fourk.js";

const b64 = (s) => Buffer.from(s).toString("base64");
const rot13 = (s) => s.replace(/[a-z]/gi, (c) => { const b = c <= "Z" ? 65 : 97; return String.fromCharCode(((c.charCodeAt(0) - b + 13) % 26) + b); });
// inverse of unwrap(): s('o', b64(b64(rot13(b64(JSON{o: b64(url)})))))
const redirectPage = (url) => `<script>s('o','${b64(b64(rot13(b64(JSON.stringify({ o: b64(url) })))))}',1)</script>`;

const SEARCH = `<a href="/m-movie-1/" class="x movie-card" id="a"><h3 class="movie-card-title">The Movie</h3></a>` +
  `<a href="/m-movie-1/" class="movie-card"><div></div><h3 class="movie-card-title">The Movie</h3><p class="movie-card-meta">2020</p>`;
const SEARCH_TV = `<a href="/s-series-2/" class="movie-card"><h3 class="movie-card-title">Show</h3><p class="movie-card-meta">2019</p>`;
const item = (t, gb, href) => `download-item"><div class="file-title">${t}</div><span class="badge-size">${gb} GB</span><a href="${href}"><span>Download HubCloud</span></a>`;
const MOVIE = `junk Download Links ${item("Movie.2020.1080p.WEB", "3.1", "https://r/a")} ${item("Movie.2020.2160p.DV.WEB", "9", "https://r/dv")} ${item("Movie.2020.2160p.HDR.WEB", "8", "https://r/b")} ${item("Movie.2020.2160p.zip", "1", "https://r/z")}`;
const EP = (t, gb, href) => `<div class="episode-file-title">${t}</div><span class="badge-size">${gb} GB</span><a href="${href}">Download HubCloud</a>`;
const TV = EP("Show.S01E01.1080p", "1", "https://r/e1") + EP("Show.S01E02.1080p", "1.5", "https://r/e2");

function install({ tmdb, seen = [] } = {}) {
  globalThis.kino = {
    log: () => {},
    tmdb: async () => tmdb ?? null,
    fetch: async (url) => {
      const ok = (body) => ({ ok: true, status: 200, url, headers: {}, text: async () => body });
      if (url.includes("/?s=")) return ok(url.includes("Show") ? SEARCH_TV : SEARCH);
      if (url.endsWith("/m-movie-1/")) return ok(MOVIE);
      if (url.endsWith("/s-series-2/")) return ok(TV);
      const m = /^https:\/\/r\/(\w+)$/.exec(url);
      if (m) return ok(redirectPage(`https://hubcloud.foo/drive/${m[1]}`));
      return { ok: false, status: 404, url, headers: {}, text: async () => "" };
    },
    plugins: { call: async (_a, _m, a) => { seen.push(a.url); return { streams: [{ url: "https://cdn/v.m3u8", kind: "hls" }] }; } },
  };
}

test("fourk: pelicula -> 2160p sin DV primero -> hubcloud al resolver", async () => {
  const seen = [];
  install({ seen, tmdb: { title: "The Movie", release_date: "2020-05-01" } });
  const r = await resolve({ kind: "movie", id: 1 });
  assert.equal(seen[0], "https://hubcloud.foo/drive/b");
  assert.equal(r.url, "https://cdn/v.m3u8");
  assert.equal(r.label, "4KHDHub 2160p");
});

test("fourk: episodio elige SxxExx", async () => {
  const seen = [];
  install({ seen, tmdb: { name: "Show", first_air_date: "2019-01-01" } });
  const r = await resolve({ kind: "episode", id: 2, season: 1, episode: 2 });
  assert.equal(seen[0], "https://hubcloud.foo/drive/e2");
  assert.ok(r.url);
});

test("fourk: sin coincidencia, anio lejano o sin tmdb -> null", async () => {
  install({ tmdb: { title: "Other", release_date: "2020-01-01" } });
  assert.equal(await resolve({ kind: "movie", id: 3 }), null);
  install({ tmdb: { title: "The Movie", release_date: "1990-01-01" } });
  assert.equal(await resolve({ kind: "movie", id: 3 }), null);
  install({});
  assert.equal(await resolve({ kind: "movie", id: 3 }), null);
  assert.equal(await resolve({ kind: "episode", id: 3 }), null);
});
