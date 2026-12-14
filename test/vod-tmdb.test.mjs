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
let seen;
function install(status = 200, extra = {}) {
  seen = [];
  globalThis.kino = {
    storage: { get: () => undefined },
    tmdb: async (path, params) => {
      seen.push([path, params]);
      if (extra.tmdb) return extra.tmdb(path, params);
      const body = FIX[path];
      if (status !== 200 || !body) throw Object.assign(new Error("tmdb"), { code: status === 200 ? "not_found" : "bad_key" });
      return body;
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

test("search usa query.q y params como objeto sin api_key", async () => {
  install();
  await tmdbSearch({ q: "batman" });
  assert.deepEqual(seen[0], ["/search/multi", { language: "es-MX", query: "batman" }]);
  assert.deepEqual(await tmdbSearch({ q: "  " }), []);
});

test("browse and details", async () => {
  install();
  const b = await tmdbBrowse("movies");
  assert.equal(b.items[0].ref, "m:1");
  assert.equal(b.items[0].kind, "movie");
  assert.match(b.items[0].id, /^[A-Za-z0-9._~-]{1,128}$/);
  assert.equal(b.next, "2");
  assert.deepEqual(b.items[0].ids, { tmdb: 1 });
  const d = await tmdbDetails("m:5");
  assert.equal(d.imdb_id, "tt1");
  assert.deepEqual(d.ids, { tmdb: 5 }); // "tt1" no cumple ^tt\d{5,10}$
  install(200, { tmdb: async () => ({ id: 5, title: "P", external_ids: { imdb_id: "tt1234567" } }) });
  const d2 = await tmdbDetails("m:5");
  assert.deepEqual(d2.ids, { tmdb: 5, imdb: "tt1234567" });
  assert.equal(d2.imdb_id, "tt1234567");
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

test("episodes: 10 temporadas en paralelo (máx 6), mismo orden", async () => {
  let active = 0, peak = 0;
  install(200, { tmdb: async (path) => {
    if (path === "/tv/9") return { id: 9, seasons: Array.from({ length: 10 }, (_, i) => ({ season_number: i + 1 })) };
    const n = Number(path.split("/").pop());
    active++; peak = Math.max(peak, active);
    await new Promise((r) => setTimeout(r, 5 * (11 - n)));
    active--;
    return { episodes: [{ episode_number: 1 }] };
  } });
  const { episodes } = await tmdbEpisodes("s:9");
  assert.deepEqual(episodes.map((e) => e.season), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.equal(peak, 6);
});
