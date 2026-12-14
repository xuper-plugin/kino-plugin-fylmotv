import test from "node:test";
import assert from "node:assert/strict";
import nodeCrypto from "node:crypto";
import { resolve } from "../src/vod/sources/nxsha.js";

const KEY = "f4488ab4da401203d23baa129fc546153898162524635d6776826d0c867ccaa3";
const SALT = Buffer.alloc(8, 7);

// Same OpenSSL scheme the server uses, built independently with node:crypto.
function evp(salt) {
  let d = Buffer.alloc(0), all = Buffer.alloc(0);
  while (all.length < 48) { d = nodeCrypto.createHash("md5").update(Buffer.concat([d, Buffer.from(KEY), salt])).digest(); all = Buffer.concat([all, d]); }
  return { key: all.subarray(0, 32), iv: all.subarray(32, 48) };
}
const b64u = (b) => b.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
function serverReply(obj) {
  const { key, iv } = evp(SALT);
  const c = nodeCrypto.createCipheriv("aes-256-cbc", key, iv);
  const ct = Buffer.concat([c.update(JSON.stringify(obj)), c.final()]);
  return { _hash: b64u(Buffer.concat([Buffer.from("Salted__"), SALT, ct])) };
}
function readQ(url) {
  const raw = Buffer.from(new URL(url).searchParams.get("q").replace(/-/g, "+").replace(/_/g, "/"), "base64");
  assert.equal(raw.subarray(0, 8).toString(), "Salted__");
  const { key, iv } = evp(raw.subarray(8, 16));
  const d = nodeCrypto.createDecipheriv("aes-256-cbc", key, iv);
  return JSON.parse(Buffer.concat([d.update(raw.subarray(16)), d.final()]).toString());
}

const enc = (e) => (e || "utf8");
globalThis.kino = {
  crypto: {
    hash: (alg, data, o = {}) => nodeCrypto.createHash(alg).update(Buffer.from(data, enc(o.inputEncoding))).digest(o.outputEncoding || "hex"),
    randomBytes: (n, e = "hex") => SALT.subarray(0, n).toString(e),
    encrypt: (alg, o) => {
      const c = nodeCrypto.createCipheriv(alg, Buffer.from(o.key, o.keyEncoding), Buffer.from(o.iv, o.ivEncoding));
      return Buffer.concat([c.update(Buffer.from(o.data, enc(o.inputEncoding))), c.final()]).toString(o.outputEncoding || "base64");
    },
    decrypt: (alg, o) => {
      const d = nodeCrypto.createDecipheriv(alg, Buffer.from(o.key, o.keyEncoding), Buffer.from(o.iv, o.ivEncoding));
      return Buffer.concat([d.update(Buffer.from(o.data, o.inputEncoding || "base64")), d.final()]).toString(o.outputEncoding || "utf8");
    },
  },
};

const SOURCES = [
  { url: "https://c.x/low/index.m3u8", label: "x", quality: "720p" },
  { url: "https://c.x/hd/index.m3u8?t=1", label: "Nitro", quality: "1080p" },
  { url: "https://c.x/hd/index.m3u8?t=2", label: "Nitro", quality: "1080p" },
  { url: "https://c.x/uhd.mp4", label: "UHD", quality: "4K" },
  { url: "https://c.x/sub.m3u8", label: "1080p sub", quality: "" },
  { url: "https://c.x/emb", label: "1080", quality: "", type: "embed" },
];
const seen = [];
const mock = (servers, sources) => {
  kino.fetch = async (url) => {
    if (/\/api\/servers/.test(url)) { seen.push(readQ(url)); return { ok: true, status: 200, json: () => serverReply({ servers }) }; }
    if (/\/api\/sources/.test(url)) { seen.push(readQ(url)); return { ok: true, status: 200, json: () => serverReply({ sources }) }; }
    return { ok: true, status: 200, text: () => "#EXTM3U" };
  };
};

test("nxsha: pelicula, cifrado ida y vuelta, filtra y ordena por calidad", async () => {
  seen.length = 0;
  mock([{ scraper: "nitro" }, { scraper: "other" }], SOURCES);
  const r = await resolve({ kind: "movie", id: 680 });
  assert.equal(r.url, "https://c.x/uhd.mp4");
  assert.deepEqual(r.alternatives.map((a) => a.url), ["https://c.x/hd/index.m3u8?t=1"]);
  assert.equal(seen[0].tmdbId, "680");
  assert.equal(seen[0].type, "movie");
  assert.equal(seen[0].season, 0);
  assert.equal(seen[1].provider, "nitro");
  assert.equal(seen[1].ex_lang, true);
});

test("nxsha: episodio manda tv/season/episode", async () => {
  seen.length = 0;
  mock([{ scraper: "mhbox" }], SOURCES);
  const r = await resolve({ kind: "episode", id: 1399, season: 2, episode: 5 });
  assert.ok(r.url);
  assert.equal(seen[0].type, "tv");
  assert.equal(seen[0].season, 2);
  assert.equal(seen[0].episode, 5);
});

test("nxsha: sin servers o sin fuentes validas -> null", async () => {
  mock([], SOURCES);
  assert.equal(await resolve({ kind: "movie", id: 1 }), null);
  mock([{ scraper: "nitro" }], [{ url: "https://c.x/a.m3u8", quality: "720p" }]);
  assert.equal(await resolve({ kind: "movie", id: 1 }), null);
  kino.fetch = async () => { throw new Error("net"); };
  assert.equal(await resolve({ kind: "movie", id: 1 }), null);
});
