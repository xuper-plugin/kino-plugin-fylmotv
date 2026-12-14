import test from "node:test";
import assert from "node:assert/strict";
import { buildHome } from "../scripts/build-home.mjs";
import { catalog4k } from "../src/vod/catalog4k.js";

const res = (n, off = 0) => ({ results: Array.from({ length: n }, (_, i) => ({ id: off + i + 1, title: `T${off + i}`, poster_path: `/p${i}.jpg`, release_date: "2020-05-01" })) });
const tmdb = async (path, params) => {
  if (path === "search/movie") return params.query === "Nope" ? { results: [] } : { results: [{ id: 900 + params.query.length, title: params.query, poster_path: "/s.jpg", release_date: `${params.year}-01-01` }] };
  if (path === "search/collection") return params.query === "Rocky" ? { results: [] } : { results: [{ id: 77, name: params.query, poster_path: "/c.jpg" }] };
  return res(25);
};

test("buildHome: schema, sections, 4k mapping", async () => {
  const h = await buildHome({ tmdb, catalog4k: async () => [{ title: "Dune", year: 2021 }, { title: "Nope", year: 2000 }] });
  assert.equal(h.v, 1);
  assert.deepEqual(h.sections.map((s) => s.id), ["inicio", "peliculas", "series", "animacion", "anime", "kzone", "minidramas", "selecciones", "4k"]);
  const it = h.sections[0].rows[0].items;
  assert.equal(it.length, 20);
  assert.deepEqual(it[0], { ref: "m:1", title: "T0", poster: "https://image.tmdb.org/t/p/w342/p0.jpg", year: 2020 });
  assert.match(h.sections[0].rows[1].items[0].ref, /^s:/);
  assert.deepEqual(h.sections[8].rows[0].items, [{ ref: "m:904", title: "Dune", poster: "https://image.tmdb.org/t/p/w342/s.jpg", year: 2021 }]);
});

test("catalog4k parses movie-cards, dedups", async () => {
  const card = (t, y) => `<a href="/${t}-movie-1/" class="movie-card"><h3 class="movie-card-title">${t}</h3><p class="movie-card-meta">${y}</p>`;
  let calls = 0;
  const f = async () => ({ ok: true, text: async () => (calls++ ? "" : card("A", 2020) + card("A", 2020) + card("B", 2021)) });
  assert.deepEqual(await catalog4k(f), [{ title: "A", year: 2020 }, { title: "B", year: 2021 }]);
});

test("buildHome: selecciones con tiles col:/qf:, omite los que no resuelven", async () => {
  const h = await buildHome({ tmdb, catalog4k: async () => [] });
  const items = h.sections.find((s) => s.id === "selecciones").rows[0].items;
  assert.deepEqual(items[0], { ref: "col:77", title: "James Bond", poster: "https://image.tmdb.org/t/p/w342/c.jpg", year: null });
  assert.ok(!items.some((i) => i.title === "Rocky"));
  assert.deepEqual(items.at(-1), { ref: "qf:Los%20Simpson", title: "Los Simpson", poster: "https://image.tmdb.org/t/p/w342/s.jpg", year: null });
  assert.ok(items.some((i) => i.ref === "qf:Marvel"));
});
