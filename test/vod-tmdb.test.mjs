import test from "node:test";
import assert from "node:assert/strict";
import { tmdbSearch, tmdbBrowse, tmdbDetails, tmdbEpisodes } from "../src/vod/tmdb.js";

const FIX = {
  "/search/multi": { results: [{ id: 5, media_type: "movie", title: "Peli", release_date: "2020-01-01", poster_path: "/p.jpg" }, { id: 7, media_type: "tv", name: "Serie", first_air_date: "2019-05-05" }, { id: 9, media_type: "person", name: "X" }] },
  "/movie/5": { id: 5, title: "Peli", genres: [{ name: "Drama" }], external_ids: { imdb_id: "tt1" } },
  "/tv/123": { id: 123, name: "S", seasons: [{ season_number: 0 }, { season_number: 1 }] },
  "/tv/123/season/1": { episodes: [{ episode_number: 1, name: "Uno" }, { episode_number: 2, name: "Dos" }] },
  "/trending/movie/week": { results: [{ id: 1, title: "A" }], total_pages: 3 },
};
function install(status = 200) {
  globalThis.kino = {
    storage: { get: () => undefined },
    secret: () => "FAKEKEY",
    fetch: async (url) => {
      const u = new URL(url);
      assert.equal(u.hostname, "api.themoviedb.org");
      const body = FIX[u.pathname.replace("/3", "")];
      const ok = status === 200 && !!body;
      return { ok, status: ok ? 200 : status === 200 ? 404 : status, json: () => body };
    },
  };
}

test("search maps refs", async () => {
  install();
  const r = await tmdbSearch({ q: "x" });
  assert.deepEqual(r.map((c) => c.ref), ["m:5", "s:7"]);
  assert.equal(r[0].year, 2020);
  assert.deepEqual(r.map((c) => c.kind), ["movie", "series"]);
  for (const c of r) assert.match(c.id, /^[A-Za-z0-9._~-]{1,128}$/);
});

test("search usa query.q (no [object Object])", async () => {
  install();
  const seen = [];
  const f = globalThis.kino.fetch;
  globalThis.kino.fetch = async (u) => { seen.push(u); return f(u); };
  await tmdbSearch({ q: "batman" });
  assert.ok(seen.some((u) => new URL(u).searchParams.get("query") === "batman"), seen.join());
  assert.deepEqual(await tmdbSearch({ q: "  " }), []);
});

test("browse and details", async () => {
  install();
  const b = await tmdbBrowse("movies");
  assert.equal(b.items[0].ref, "m:1");
  assert.equal(b.items[0].kind, "movie");
  assert.match(b.items[0].id, /^[A-Za-z0-9._~-]{1,128}$/);
  assert.equal(b.next, "2");
  assert.equal((await tmdbDetails("m:5")).imdb_id, "tt1");
});

test("episodes", async () => {
  install();
  const { episodes } = await tmdbEpisodes("s:123");
  assert.deepEqual(episodes.map((e) => e.ref), ["e:123:1:1", "e:123:1:2"]);
});

test("401 returns empty without throwing", async () => {
  install(401);
  assert.deepEqual(await tmdbSearch({ q: "x" }), []);
  assert.deepEqual(await tmdbBrowse("movies"), { items: [], next: null });
  assert.deepEqual(await tmdbDetails("m:5"), {});
  assert.deepEqual((await tmdbEpisodes("s:123")).episodes, []);
});
