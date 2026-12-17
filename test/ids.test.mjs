import test from "node:test";
import assert from "node:assert/strict";
import { cardOf } from "../src/std/model.js";
import { enrichColeccion } from "../src/data/colecciones.js";

test("cardOf: conserva tmdb e imdb", () => {
  const c = cardOf({ id: "m1", ref: "m:1", title: "X", kind: "movie", ids: { tmdb: 5, imdb: "tt0123456" } });
  assert.deepEqual(c.ids, { tmdb: 5, imdb: "tt0123456" });
  assert.deepEqual(cardOf({ id: "m1", ref: "m:1", title: "X", kind: "movie", ids: { imdb: "tt0123456" } }).ids, { imdb: "tt0123456" });
  assert.equal(cardOf({ id: "m1", ref: "m:1", title: "X", kind: "movie", ids: {} }).ids, undefined);
});

test("colecciones: los items reciben ids y año del catálogo (mismo tipo), nunca de otro tipo", async () => {
  const recs = { "t:10": { k: "m", t: "A", tm: 36557, im: "tt0381061", y: 2006 }, "t:20": { k: "s", t: "B", tm: 9 }, "t:30": { k: "m", t: "C" } };
  globalThis.kino = { catalog: { get: async (ids) => ids.filter((i) => recs[i]).map((id) => ({ id, data: recs[id] })) } };
  const col = { id: "c", items: [{ ref: "m:10", title: "A" }, { ref: "m:20", title: "B" }, { ref: "m:30", title: "C" }, { ref: "m:99", title: "D", year: 1999 }] };
  await enrichColeccion(col);
  assert.deepEqual(col.items[0].ids, { tmdb: 36557, imdb: "tt0381061" });
  assert.equal(col.items[0].year, "2006");
  assert.equal(col.items[1].ids, undefined, "m:20 is a series record");
  assert.equal(col.items[2].ids, undefined);
  assert.equal(col.items[3].year, 1999);
});
