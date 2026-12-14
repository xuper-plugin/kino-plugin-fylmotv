import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "../src/vod/sources/server1.js";

const EMBED = "https://closeload.top/embed/abc";
const search = { data: [{ status: "published", type: "movie", title: "Heat", original_title: "Heat", release_date: "1995-12-15", slug: "heat" },
  { status: "published", type: "tv", title: "Heat", original_title: "Heat", release_date: "1995-01-01", slug: "heat-tv" }] };

const mock = ({ tmdb = { title: "Heat", release_date: "1995-12-15", name: "Heat", first_air_date: "1995-01-01" }, results = search } = {}) => {
  const seen = [];
  globalThis.kino = {
    tmdb: async () => tmdb,
    plugins: { call: async () => ({ streams: [] }) },
    fetch: async (url) => {
      seen.push(url);
      const ok = (text) => ({ ok: true, status: 200, text: () => text });
      if (/\/api\/search/.test(url)) return ok(JSON.stringify(results));
      if (/ridomovie\.to\/movie\/heat$/.test(url)) return ok(`<div data-embed="${EMBED}"></div>`);
      if (/ridomovie\.to\/tv\/heat-tv$/.test(url)) return ok(`<a href="/tv/heat-tv/season-1/episode-2">x</a>`);
      if (/season-1\/episode-2/.test(url)) return ok(`<div data-embed='${EMBED}'></div>`);
      if (url === EMBED) return ok(`jwplayer({file:"https://cdn.x/v/master.m3u8"})`);
      return { ok: false, status: 404, text: () => "" };
    },
  };
  return seen;
};

test("server1: pelicula -> stream con Referer de closeload", async () => {
  mock();
  const r = await resolve({ kind: "movie", id: 949 });
  assert.equal(r.url, "https://cdn.x/v/master.m3u8");
  assert.equal(r.headers.Referer, "https://closeload.top/");
});

test("server1: episodio sigue el href season/episode", async () => {
  const seen = mock();
  const r = await resolve({ kind: "episode", id: 1, season: 1, episode: 2 });
  assert.equal(r.url, "https://cdn.x/v/master.m3u8");
  assert.ok(seen.some((u) => u === "https://ridomovie.to/tv/heat-tv/season-1/episode-2"));
});

test("server1: sin resultados o sin titulo -> null", async () => {
  mock({ results: { data: [] } });
  assert.equal(await resolve({ kind: "movie", id: 1 }), null);
  mock({ tmdb: null });
  assert.equal(await resolve({ kind: "movie", id: 1 }), null);
});
