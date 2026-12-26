import test from "node:test";
import assert from "node:assert/strict";
import { createCipheriv, createHash, randomBytes } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import os from "node:os";
import path from "node:path";
import { WORLDS, buildDaily, buildFresh, buildWorlds, cardMap, isChristmas, loadCatalog, makeDiscover, run } from "../scripts/gen-mundos.mjs";

const NOW = Date.parse("2026-12-26T12:00:00Z"), JUNE = Date.parse("2026-06-01T12:00:00Z");
const rec = (i, k, tm, extra = {}) => ({ id: `t:${i}`, data: { k, t: "T" + i, tm, p: `/p${i}.jpg`, b: `/b${i}.jpg`, y: 2026, ...extra } });
const asMap = (list) => new Map(list.map((r) => [r.id, r]));
// 50 movies (tmdb 1..50) and 50 series (tmdb 1..50)
const RECORDS = Array.from({ length: 50 }, (_, j) => [rec(j + 1, "m", j + 1), rec(j + 101, "s", j + 1, { e: "1.1,1.2" })]).flat();
const BY = cardMap(asMap(RECORDS));
const ids = (n, from = 1) => Array.from({ length: n }, (_, j) => from + j);
const all = async () => ({ parts: ids(50), pages: 1 });

test("mundos: la tarjeta sale de un registro t: con tm y póster; badge de las páginas de episodios", () => {
  const by = cardMap(asMap([
    rec(7, "s", 70, { n: 2, im: "tt1234567", p: "https://image.tmdb.org/t/p/original/a.jpg", b: undefined, y: "2025" }),
    { id: "t:7:k0", data: { e: "1.9,2.1" } }, { id: "t:7:k1", data: { e: "2.3" } },
    rec(8, "m", 80, { p: undefined }),
  ]));
  assert.deepEqual(by.s.get(70), { id: "s7", ref: "s:7", title: "T7", kind: "series", year: "2025", poster: "https://image.tmdb.org/t/p/w342/a.jpg", ids: { tmdb: 70, imdb: "tt1234567" } });
  assert.equal(by.badges.get("s:7"), "T2 · E3");
  assert.equal(by.m.size, 0);
});

test("mundos: forma, umbrales, tope de 40 y orden según la temporada", async () => {
  const worlds = await buildWorlds({ by: BY, discover: all, now: NOW });
  assert.deepEqual(worlds.map((w) => w.id), ["kdramas", "anime", "ghibli", "marvel", "dc", "pixar", "hbo", "navidad", "corea", "clasicos", "novelas"]);
  assert.equal(worlds[0].rows.length, 4);
  assert.equal(worlds[0].rows[0].items.length, 40);
  assert.equal(worlds[0].sub, "Romance · Fantasía · Misterio");
  assert.ok(worlds[0].backdrop.startsWith("https://image.tmdb.org/t/p/w780/") && worlds[0].poster);
  const june = (await buildWorlds({ by: BY, discover: all, now: JUNE })).map((w) => w.id);
  assert.ok(june.includes("terror") && !june.includes("navidad"));
  assert.equal(june.indexOf("terror"), 7);
  assert.deepEqual(["2026-11-14", "2026-11-15", "2027-01-10", "2027-01-11"].map((d) => isChristmas(Date.parse(d))), [false, true, true, false]);
});

test("mundos: fila con menos de 6 fuera; sin primera fila no hay mundo; el cover manda el fondo", async () => {
  const cover = cardMap(asMap([...RECORDS, rec(999, "s", 94796)]));
  const discover = async (kind, p) => {
    if (p.with_companies === "10342") return { parts: ids(5), pages: 1 };
    if (p.with_genres === "18,35") return { parts: ids(5), pages: 1 };
    if (p.with_companies === "420") throw new Error("boom");
    return all();
  };
  const logs = [];
  const worlds = await buildWorlds({ by: cover, discover, now: NOW, log: (s) => logs.push(s) });
  assert.ok(!worlds.some((w) => w.id === "ghibli" || w.id === "marvel"));
  assert.equal(worlds[0].rows.length, 3);
  assert.ok(worlds[0].backdrop.endsWith("/b999.jpg"));
  assert.ok(logs.some((s) => s.includes("marvel/peliculas skipped")));
});

test("mundos: del día necesita 8", async () => {
  const daily = await buildDaily({ by: BY, discover: async (k, p) => ({ parts: ids(p.with_keywords === "4379" ? 7 : 8), pages: 1 }) });
  assert.equal(daily.length, 7);
  assert.ok(daily.every((d) => d.id !== "viajes" && d.items.length === 8 && d.backdrop && d.title && d.titleEn));
});

test("mundos: fresh, 1 por mundo, máx 8, sin repetir, con badge y fechas", async () => {
  const worlds = WORLDS.filter((w) => !w.offSeason).map((w) => ({ id: w.id }));
  const calls = [];
  const fresh = await buildFresh({ worlds, by: BY, now: NOW, discover: async (kind, p, page, days) => { calls.push({ kind, p, days }); return all(); } });
  assert.equal(fresh.length, 8);
  assert.equal(new Set(fresh.map((f) => f.card.ref)).size, 8);
  assert.equal(fresh[0].badge, "T1 · E2");
  assert.equal(fresh[2].badge, undefined);
  assert.equal(calls[0].p["air_date.gte"], "2026-11-26");
  assert.equal(calls[0].p["air_date.lte"], "2026-12-26");
  assert.equal(calls[2].p["primary_release_date.gte"], "2026-08-28");
  assert.ok(calls.every((c) => c.days === 1 && c.p.sort_by === "popularity.desc"));
  // the classics' decade and "new" cannot both hold; a world with nothing new is left out
  assert.deepEqual(await buildFresh({ worlds: [{ id: "clasicos" }], by: BY, now: NOW, discover: all }), []);
  assert.deepEqual(await buildFresh({ worlds: [{ id: "ghibli" }], by: BY, now: NOW, discover: async () => ({ parts: [], pages: 1 }) }), []);
});

test("mundos: discover reintenta 3 veces, sin la clave en el error, y guarda 7 días", async () => {
  let tries = 0;
  const bad = makeDiscover({ tmdb: "SECRET", wait: async () => {}, fetch: async (url) => { tries++; throw new Error(url); } });
  await assert.rejects(bad("tv", {}, 1), (e) => !e.message.includes("SECRET"));
  assert.equal(tries, 3);
  const kept = [];
  const central = { db: 1, t: { slot: async () => {}, cachedList: async (db, key, get, o) => { kept.push([key, o.maxAgeDays]); return { doc: await get() }; } } };
  const good = makeDiscover({ tmdb: "SECRET", central, fetch: async () => ({ ok: true, json: async () => ({ results: [{ id: 5 }], total_pages: 3 }) }) });
  assert.deepEqual(await good("movie", { with_companies: "3" }, 1), { parts: [5], pages: 3 });
  assert.deepEqual(kept, [["discover:movie?language=es-MX&page=1&with_companies=3", 7]]);
});

// a fake published catalog, the router down for one file
const key = randomBytes(32);
function seal(name, doc, extra) {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([c.update(gzipSync(JSON.stringify(doc))), c.final(), c.getAuthTag()]);
  return { body, file: { name, iv: iv.toString("hex"), sha256: createHash("sha256").update(body).digest("hex"), ...extra } };
}
const part = seal("part", { upsert: RECORDS });
const chunk = seal("chunk", { upsert: [rec(1, "m", 1, { t: "Nuevo" })], remove: ["t:2"] }, { from: 2, to: 2 });
const index = { schema: 3, base: { seq: 1, parts: [part.file] }, chunks: [chunk.file] };
const served = { "index-v3.json": Buffer.from(JSON.stringify(index)), part: part.body, chunk: chunk.body };
const fakeFetch = (results) => async (url) => {
  if (url.includes("themoviedb")) return { ok: true, json: async () => ({ results, total_pages: 1 }) };
  const name = url.split("/").pop();
  if (name === "part" && url.includes("router")) return { ok: false, status: 500 };
  return { ok: true, arrayBuffer: async () => served[name] };
};

test("mundos: catálogo (respaldo, lote) y archivo escrito solo si alcanza", async () => {
  const records = await loadCatalog({ keyHex: key.toString("hex"), fetch: fakeFetch([]) });
  assert.equal(records.get("t:1").data.t, "Nuevo");
  assert.ok(!records.has("t:2"));
  const dir = mkdtempSync(path.join(os.tmpdir(), "mundos-"));
  const out = path.join(dir, "mundos.json.gz");
  const opts = { out, keyHex: key.toString("hex"), tmdb: "x", now: NOW };
  assert.equal(await run({ ...opts, fetch: fakeFetch([]) }), false);
  assert.ok(!existsSync(out));
  assert.equal(await run({ ...opts, fetch: fakeFetch(ids(50).map((id) => ({ id }))) }), true);
  const doc = JSON.parse(gunzipSync(readFileSync(out)));
  assert.deepEqual(Object.keys(doc), ["v", "at", "fresh", "worlds", "daily"]);
  assert.equal(doc.daily.length, 8);
  rmSync(dir, { recursive: true });
});
