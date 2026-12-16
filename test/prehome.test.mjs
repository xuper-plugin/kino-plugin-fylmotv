// A title of famili's Home (kept, marked pre) answers details() and trailer() before the catalog has it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { createKino } from "../sdk/kino-shim.mjs";
import { resetHome, preItem } from "../src/data/home.js";
import { step } from "../src/catalog/sync.js";
import { key, release } from "./helpers.mjs";
import { details, trailer } from "../src/plugin.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(readFileSync(join(root, "kino-plugin.json"), "utf8"));
const TITLES = [{ i: "1", k: "m", t: "Matrix", y: 1999, tm: 603, im: "tt0133093", g: [10], p: [0, "1.jpg"], s: [[0, "aaa", "E8"]] }];
const ROCKY = { id: "m16471", ref: "m:16471", title: "Yo Soy Rocky", kind: "movie", year: 2026, poster: "https://image.tmdb.org/t/p/w500/a.jpg", backdrop: "https://image.tmdb.org/t/p/w1280/b.jpg", ids: { tmdb: 1286656, imdb: "tt11995650" } };
const ONLYTM = { id: "s5", ref: "s:5", title: "Serie", kind: "series", ids: { tmdb: 99 } };
const CLASH = { id: "m1", ref: "m:1", title: "Otro", kind: "movie", ids: { imdb: "tt9999999" } };
const HOME = { at: Date.now(), pre: true, rows: [{ id: "r", items: [ROCKY, CLASH] }], fresh: [ONLYTM] };
const SRC = [{ url: "https://imdb-video.media-imdb.com/a.m3u8" }];
let dir;
test.before(() => { dir = mkdtempSync(join(tmpdir(), "mv-pre-")); });
test.after(() => { delete globalThis.kino; rmSync(dir, { recursive: true, force: true }); });

async function setup({ catalog = true, handler = () => ({ sources: SRC }) } = {}) {
  resetHome();
  const rel = release();
  const part = rel.put("base-1-part-00.json.gz.enc", { v: 1, type: "base", base: 1, part: 0, parts: 1, seq: 5, pre: [["https://voe.test/e/", "voe.test", null]], img: ["https://img.test/p/", "https://img.test/b/"], titles: TITLES }, { titles: 1 });
  rel.setIndex({ schema: 1, cipher: "aes-256-gcm", head: 5, at: "2026-12-01T00:00:00Z", base: { id: 1, seq: 5, parts: [part] }, chunks: [], oldest: 5 });
  const { kino } = createKino(manifest, { fetchImpl: rel.fetchImpl, storageFile: join(dir, `s-${randomBytes(4).toString("hex")}.json`) });
  const calls = [];
  globalThis.kino = { ...kino, plugins: { call: async (alias, call, arg) => { calls.push([call, arg]); return handler(call, arg); } } };
  kino.storage.set("ui1:home", JSON.stringify(HOME));
  if (catalog) for (let n = 0; n < 500; n++) if ((await step({ key })).done) break;
  return calls;
}

test("preItem: only the kept Home's own refs", async () => {
  await setup({ catalog: false });
  assert.equal(preItem("m:16471").title, "Yo Soy Rocky");
  assert.equal(preItem("s:5").title, "Serie");
  assert.equal(preItem("m:404"), null);
  assert.equal(preItem("x:5"), null);
});

test("details of a pre-Home card not yet in the catalog answers from the card", async () => {
  await setup();
  assert.deepEqual(await details("m:16471"), { title: "Yo Soy Rocky", poster: ROCKY.poster, backdrop: ROCKY.backdrop, year: 2026, ids: ROCKY.ids });
  assert.deepEqual(await details("s:5"), { title: "Serie", ids: { tmdb: 99 } });
});

test("details of an unknown ref with no pre card still rejects", async () => {
  await setup();
  await assert.rejects(details("m:404"), (e) => e.code === "unavailable" || e.code === "not_found");
});

test("trailer of a pre-Home card: its imdb id, or fromTmdb when only tmdb", async () => {
  let calls = await setup();
  assert.deepEqual((await trailer("m:16471")).sources, SRC);
  assert.deepEqual(calls, [["trailer", { id: "tt11995650" }]]);
  calls = await setup({ handler: (c) => (c === "fromTmdb" ? { id: "tt0000099" } : { sources: SRC }) });
  assert.deepEqual((await trailer("s:5")).sources, SRC);
  assert.deepEqual(calls, [["fromTmdb", { tmdb: 99, kind: "series" }], ["trailer", { id: "tt0000099" }]]);
});

test("a catalogued title still uses the catalog ids", async () => {
  const calls = await setup();
  await trailer("m:1");
  assert.deepEqual(calls, [["trailer", { id: "tt0133093" }]]);
});

test("the paywall QR size is medium", () => {
  const src = readFileSync(join(root, "src/paywall.js"), "utf8");
  assert.equal((src.match(/type: "QrImage"[^}]*size: "medium"/g) || []).length, 2);
  assert.doesNotMatch(src, /size: 140/);
});
