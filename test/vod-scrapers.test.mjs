import test from "node:test";
import assert from "node:assert/strict";
import { scraperSource } from "../src/vod/scrapers/adapt.js";
import * as hackstore from "../src/vod/scrapers/sources/hackstore.js";
import * as seriesmetro from "../src/vod/scrapers/sources/seriesmetro.js";

// A kino with fetch scripted by url-regex, TMDB details, and a resolver that echoes the embed it was handed. The
// adapter builds `title` from TMDB, calls the scraper's list(), and passes each embed to the resolver via ../door.js.
function install({ routes, tmdb, onResolve } = {}) {
  const resolved = [];
  globalThis.kino = {
    log: () => {},
    sleep: async () => {},
    fetchAnyHost: true,
    error: (code, message) => Object.assign(new Error(message), { code }),
    tmdb: async (path) => tmdb(path),
    fetch: async (url, opts = {}) => {
      for (const [re, make] of routes) if (re.test(url)) { const b = make(url, opts); return { ok: true, status: 200, url, headers: {}, text: () => b }; }
      return { ok: false, status: 404, url, headers: {}, text: () => "" };
    },
    plugins: {
      call: async (_alias, _method, args) => {
        resolved.push(args.url);
        return onResolve ? onResolve(args) : { streams: [{ url: args.url + "#play.m3u8", kind: "hls" }] };
      },
    },
  };
  return resolved;
}

const FIGHT = { id: 550, title: "El club de la pelea", original_title: "Fight Club", release_date: "1999-10-15", external_ids: { imdb_id: "tt0137523" } };
const BB = { id: 1396, title: "Breaking Bad", original_title: "Breaking Bad", first_air_date: "2008-01-20", external_ids: { imdb_id: "tt0903747" } };

test("hackstore: adapter builds title from TMDB, calls list, embed -> resolver -> stream", async () => {
  const resolved = install({
    tmdb: () => FIGHT,
    routes: [
      [/\/api\/rest\/single\?post_name=el-club-de-la-pelea-1999&/, () => JSON.stringify({ data: { _id: "42", release_date: "1999-10-15" } })],
      [/\/api\/rest\/player\?post_id=42/, () => JSON.stringify({ data: [{ url: "https://streamwish.to/e/abc", lang: "Latino", quality: "1080p", server: "streamwish" }] })],
    ],
  });
  const src = scraperSource(hackstore);
  assert.equal(src.id, "hackstore");
  assert.deepEqual(src.kinds, ["movie", "episode"]);
  const s = await src.resolve({ kind: "movie", id: 550 });
  assert.ok(resolved.includes("https://streamwish.to/e/abc")); // the embed from list() reached the resolver
  assert.equal(s.url, "https://streamwish.to/e/abc#play.m3u8");
});

test("seriesmetro: episode title (kind tv + s/e), list -> trembed -> embed -> resolver -> stream", async () => {
  const seriePage = '<div data-post="123"></div>';
  const seasonList = '<a href="https://www3.seriesmetro.net/capitulo/breaking-bad-temporada-1-capitulo-1/">E1</a>';
  const episodePage = '<span class="year fa-calendar">2008</span>'
    + '<a href="#options-1"><span class="server">Fastream -Latino</span></a>'
    + '<div id="options-1"><iframe data-src="https://www3.seriesmetro.net/?trembed=1&id=9"></iframe></div>';
  const trembedPage = '<iframe src="https://streamwish.to/e/xyz"></iframe>';
  const resolved = install({
    tmdb: () => BB,
    routes: [
      [/\/serie\/breaking-bad\/$/, () => seriePage],
      [/admin-ajax\.php/, () => seasonList],
      [/\/capitulo\/breaking-bad-temporada-1-capitulo-1\//, () => episodePage],
      [/\?trembed=1/, () => trembedPage],
    ],
  });
  const s = await scraperSource(seriesmetro).resolve({ kind: "episode", id: 1396, season: 1, episode: 1 });
  assert.ok(resolved.includes("https://streamwish.to/e/xyz"));
  assert.equal(s.url, "https://streamwish.to/e/xyz#play.m3u8");
});

test("adapter never throws and returns null when TMDB knows nothing", async () => {
  install({ tmdb: () => ({}), routes: [] });
  assert.equal(await scraperSource(hackstore).resolve({ kind: "movie", id: 999 }), null);
});
