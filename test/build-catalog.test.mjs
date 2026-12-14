import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { buildCatalog, slug, refOf } from "../scripts/build-catalog.mjs";

const dir = mkdtempSync(join(tmpdir(), "fylmo-"));
const dbPath = join(dir, "live.db");
const db = new DatabaseSync(dbPath);
db.exec("CREATE TABLE media(kind TEXT, folded TEXT, name TEXT, country TEXT, category TEXT, rank INT, raw TEXT, media_id TEXT, provider TEXT)");
const ins = db.prepare("INSERT INTO media VALUES (?,?,?,?,?,?,?,?,?)");
ins.run("tv", "uno", "Uno", "CO", "Estilo de Vida", 2, '{"logo":"http://x/1.png"}', "t1", "pluto");
ins.run("tv", "dos", "Dos", "CO", "Estilo de vida ", 1, '{"access":"free"}', "t2", "public8934"); // no logo, duplicate category
ins.run("tv", "tres", "Tres", "CO", "Cine", 3, '{"logo":"http://x/3.png"}', "t3", "magma"); // excluded
ins.run("radio", "rad", "Rad", "CO", "Pop", 4, '{"logo":"http://x/r.png"}', "r1", "base");
ins.run("radio", "rad2", "Rad2", "CO", "Pop", 5, '{}', "r2", "other"); // excluded
db.close();

test("buildCatalog", async () => {
  const out = join(dir, "out");
  const { count } = await buildCatalog(dbPath, out);
  assert.equal(count, 3);
  const ix = JSON.parse(readFileSync(join(out, "index-v2.json"), "utf8"));
  assert.equal(ix.schema, 2);
  const ups = ix.base.parts.flatMap((p) => JSON.parse(gunzipSync(readFileSync(join(out, p.name)))).upsert);
  const recs = ups.map((u) => u.data);
  assert.deepEqual(ups.map((u) => u.title), ["Dos kindtvz catestilodevidaz", "Uno kindtvz catestilodevidaz", "Rad kindradioz catpopz"]);
  assert.deepEqual(ups.map((u) => u.sort), [1, 2, 4]);
  assert.equal(recs[0].name, "Dos");
  assert.equal(recs.length, 3);
  const by = Object.fromEntries(recs.map((r) => [r.ref, r]));
  assert.equal(by["tv:t1"].logo, "http://x/1.png");
  assert.equal(by["tv:public8934:t2"].logo, null);
  assert.equal(by["radio:r1"].provider, "base");
  assert.equal(by["tv:t1"].category, by["tv:public8934:t2"].category);
  assert.deepEqual(recs.map((r) => r.ref), ["tv:public8934:t2", "tv:t1", "radio:r1"]); // by rank
});
test("slug normaliza acentos, espacios y símbolos", () => {
  assert.equal(slug("TV en vivo"), "tvenvivo");
  assert.equal(slug("Hip-Hop y R&B"), "hiphopyrb");
  assert.equal(slug("Niños y Música"), "ninosymusica");
});
test("categorías reales por kind", async () => {
  const { categories } = await buildCatalog(dbPath, join(dir, "out2"));
  assert.deepEqual(categories, [{ id: "tv-estilodevida", title: "TV · Estilo de vida" }, { id: "radio-pop", title: "Radio · Pop" }]);
});
test("refOf public8934 sin prefijo public-", () => {
  const row = (media_id, raw = "{}") => ({ kind: "tv", provider: "public8934", media_id, raw });
  assert.equal(refOf(row("public8934:public-AndTV.in")), "tv:public8934:AndTV.in");
  assert.equal(refOf(row("public114:AcentoTV.do", '{"public_catalog_id":"AcentoTV.do"}')), "tv:public8934:AcentoTV.do");
  assert.equal(refOf(row("public-m3u:x")), "tv:public8934:m3u:x");
  assert.equal(refOf(row("iCarly.us")), "tv:public8934:iCarly.us");
  assert.equal(refOf({ kind: "tv", provider: "pluto", media_id: "pluto:abc", raw: "{}" }), "tv:pluto:abc");
});

test("los ids de CATEGORIES cumplen el patrón de id de Kino (sin ':')", async () => {
  const { CATEGORIES } = await import("../src/catalog/categories.js");
  assert.ok(CATEGORIES.length > 0 && CATEGORIES.length <= 200);
  for (const c of CATEGORIES) assert.match(c.id, /^[A-Za-z0-9._~-]{1,128}$/, c.id);
});
