// The content functions (home, browse, search, details, episodes, resolve) over a catalog loaded by sync's step()
// from a fake sealed release, with a fake resolver provider.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { createKino } from "../sdk/kino-shim.mjs";
import { step } from "../src/catalog/sync.js";
import { key, release } from "./helpers.mjs";
import { home, browse, search, details, episodes, resolve } from "../src/plugin.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(readFileSync(join(root, "kino-plugin.json"), "utf8"));

const PRE = [
  ["https://voe.test/e/", "voe.test", null],
  ["https://dood.test/d/", "dood.test", "https://ref.test/"],
  ["https://mix.test/", "mix.test", null],
];
const IMG = ["https://img.test/p/", "https://img.test/b/"];
const MATRIX = {
  i: "1", k: "m", t: "Matrix", o: "The Matrix", y: 1999, tm: 603, im: "tt0133093", g: [10], p: [0, "1.jpg"], b: [1, "1.jpg"],
  s: [[0, "aaa", "E8"], [1, "bbb", "L4", 500], [2, "ccc", "L8", 900], [0, "ddd", "S8"]],
};
const ZAPP = { i: "90", k: "m", t: "Zapp", y: 2020, g: [10], p: [0, "90.jpg"], s: [[0, "movie/3b5d1c50/1080p/index.m3u8", "LC"]] };
const DARK = {
  i: "2", k: "s", t: "Dark", y: 2017, g: [15], p: [0, "2.jpg"],
  e: [[2, 1, [[0, "d21", "L8"]]], [1, 2, [[0, "d12a", "L8"], [1, "d12b", "E8"]]], [1, 1, [[0, "d11", "L8"]]]],
};
const OTRA = { i: "28", k: "s", t: "Otra serie", y: 2020, g: [10], p: [0, "28.jpg"], e: [[1, 1, [[0, "o11", "L8"]]]] };
const fill = (n) => ({ i: String(n), k: "m", t: `Relleno ${n}`, y: 2000, g: [15], p: [0, `${n}.jpg`], s: [[0, `f${n}`, "L8"]] });
const TITLES = [MATRIX, DARK, ...Array.from({ length: 25 }, (_, n) => fill(n + 3)), OTRA];

let dir;
test.before(() => { dir = mkdtempSync(join(tmpdir(), "mv-content-")); });
test.after(() => { delete globalThis.kino; rmSync(dir, { recursive: true, force: true }); });

/** A loaded catalog. `answers`: url -> resolver answer or Error; `resolver: false` = no resolver installed. */
async function setup({ answers = {}, resolver = true, config = {}, lang, titles = TITLES, pre = PRE, hosts } = {}) {
  const rel = release();
  const part = rel.put("base-1-part-00.json.gz.enc", { v: 1, type: "base", base: 1, part: 0, parts: 1, seq: 5, pre, img: IMG, titles }, { titles: titles.length });
  rel.setIndex({ schema: 1, cipher: "aes-256-gcm", head: 5, at: "2026-12-01T00:00:00Z", base: { id: 1, seq: 5, parts: [part] }, chunks: [], oldest: 5, ...(hosts ? { hosts } : {}) });
  const { kino } = createKino(manifest, { fetchImpl: rel.fetchImpl, storageFile: join(dir, `s-${randomBytes(4).toString("hex")}.json`), config, ...(lang ? { lang } : {}) });
  const calls = [];
  const plugins = { call: async (alias, call, arg) => {
    calls.push({ alias, call, arg });
    const a = answers[arg.url];
    if (a instanceof Error) throw a;
    return a || { streams: [{ url: "https://cdn.test/" + arg.url.split("/").pop() + ".m3u8", kind: "hls" }] };
  } };
  globalThis.kino = resolver ? { ...kino, plugins } : kino;
  for (let n = 0; n < 500; n++) if ((await step({ key })).done) break;
  rel.reset();
  return { rel, calls };
}


const T = (s) => ({ i: "1", k: "m", t: "Peli", y: 2000, g: [10], p: [0, "1.jpg"], s });
const SUBS = [{ lang: "es", url: "https://s.test/a.vtt", format: "vtt" }, { lang: "", url: "x" }, { lang: "en" }];

test("resolver subtitles reach the stream (only valid ones); none, no field", async () => {
  await setup({ titles: [T([[0, "aaa", "L8"]])], answers: { "https://voe.test/e/aaa": { streams: [{ url: "https://cdn.test/a.m3u8", kind: "hls" }], subtitles: SUBS } } });
  assert.deepEqual((await resolve("m:1")).subtitles, [SUBS[0]]);
  await setup({ titles: [T([[0, "aaa", "L8"]])], answers: { "https://voe.test/e/aaa": { streams: [{ url: "https://cdn.test/a.m3u8", kind: "hls" }], subtitles: [{ lang: "es" }] } } });
  assert.ok(!("subtitles" in (await resolve("m:1"))));
});

test("preferring L: Castellano goes before a faster Subtitulado", async () => {
  const { calls } = await setup({ titles: [T([[0, "aaa", "S8", 900], [1, "bbb", "E8", 100]])] });
  await resolve("m:1");
  assert.equal(calls[0].arg.url, "https://dood.test/d/bbb");
});
