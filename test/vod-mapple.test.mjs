import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { resolve, sha256Words, solvePow } from "../src/vod/sources/mapple.js";

const S = "https://mapple.fun";
const res = (body, headers = {}) => ({ ok: true, status: 200, url: "", headers, text: async () => JSON.stringify(body), json: async () => body });
const bad = { ok: false, status: 404, url: "", headers: {}, text: async () => "", json: async () => ({}) };

// pow: when true, media-session first demands a proof of work (difficulty 8).
function install({ pow = false, okSources = ["mapple", "s2"] } = {}) {
  const seen = [];
  globalThis.kino = {
    fetch: async (url, o = {}) => {
      seen.push({ url, o });
      if (url === S + "/") return res({}, { "set-cookie": "a=1; Path=/, b=2; HttpOnly" });
      if (url === S + "/api/ui/session") return res({ token: "RT" });
      if (url === S + "/api/media-session") {
        const b = JSON.parse(o.body);
        if (pow && !b.pow) return res({ requiresPow: true, pow: { challenge: "abc", difficulty: 8, challengeId: "cid" } });
        return res({ success: true, token: "TK" });
      }
      if (url === S + "/api/encrypt") return res({ url: "/api/stream?s=" + JSON.parse(o.body).data.source });
      const m = url.startsWith(S + "/api/stream?s=") && /s=([^&]+)/.exec(url);
      if (m) return okSources.includes(m[1]) ? res({ success: true, data: { stream_url: `https://cdn.x/${m[1]}/master.m3u8` } }) : res({ success: false });
      return url.startsWith("https://cdn.x/") ? res({}) : bad;
    },
  };
  return seen;
}

test("mapple: sha256Words coincide con node:crypto", () => {
  const w = sha256Words("abc12345");
  const hex = [...w].map((x) => (x >>> 0).toString(16).padStart(8, "0")).join("");
  assert.equal(hex, createHash("sha256").update("abc12345").digest("hex"));
});

test("mapple: pelicula -> stream + alternativas, cookies y tokens", async () => {
  const seen = install();
  const r = await resolve({ kind: "movie", id: 680 });
  assert.equal(r.url, "https://cdn.x/mapple/master.m3u8");
  assert.equal(r.mime, "application/x-mpegURL");
  assert.equal(r.alternatives.length, 1);
  assert.equal(r.headers.Referer, S + "/");
  const enc = seen.find((x) => x.url === S + "/api/encrypt");
  assert.equal(enc.o.headers.Cookie, "a=1; b=2");
  assert.equal(enc.o.headers.Referer, S + "/movie/680");
  assert.equal(JSON.parse(enc.o.body).data.mediaType, "movie");
  assert.ok(seen.some((x) => x.url.includes("requestToken=RT&token=TK")));
});

test("mapple: episodio (con PoW) -> tv_slug y referer de serie", async () => {
  const seen = install({ pow: true, okSources: ["s2"] });
  const r = await resolve({ kind: "episode", id: 1399, season: 2, episode: 3 });
  assert.equal(r.url, "https://cdn.x/s2/master.m3u8");
  assert.equal(r.alternatives, undefined);
  const enc = JSON.parse(seen.find((x) => x.url === S + "/api/encrypt").o.body);
  assert.equal(enc.data.tv_slug, "2-3");
  assert.equal(enc.data.mediaType, "tv");
  assert.equal(seen.filter((x) => x.url === S + "/api/media-session").length, 2);
});

test("mapple: sin resultado -> null", async () => {
  install({ okSources: [] });
  assert.equal(await resolve({ kind: "movie", id: 1 }), null);
  globalThis.kino = { fetch: async () => bad };
  assert.equal(await resolve({ kind: "movie", id: 2 }), null);
  globalThis.kino = { fetch: async () => { throw new Error("boom"); } };
  assert.equal(await resolve({ kind: "movie", id: 3 }), null);
  assert.equal(await resolve({ kind: "live", id: 4 }), null);
});

test("mapple: PoW nativo (sha256-ctr) da un nonce que cumple SHA-256(challenge+nonce)", () => {
  const prev = globalThis.kino;
  // as Kino's sha256-ctr: block i = SHA-256(key || iv || uint32be(start + i))
  const encrypt = (alg, o) => {
    let out = "";
    for (let i = 0; i < o.data.length / 64; i++) {
      const ctr = Buffer.alloc(4); ctr.writeUInt32BE(o.counter.start + i);
      out += createHash("sha256").update(Buffer.concat([Buffer.from(o.key), Buffer.from(o.iv), ctr])).digest("hex");
    }
    return out;
  };
  globalThis.kino = { crypto: { xor: () => "", encrypt } };
  try {
    const ch = "fa501c603d8a8c3eef9303f361da9087cdb23434771b20a6dd832829ee376971";
    const nonce = solvePow(ch, 12);
    const h = createHash("sha256").update(ch + nonce).digest();
    assert.ok(h[0] === 0 && h[1] < 16, `nonce ${JSON.stringify(nonce)} no cumple`);
  } finally { globalThis.kino = prev; }
});

test("mapple: no espera a los sub-servidores lentos tras el primero (gracia)", async () => {
  install({ okSources: ["mapple", "s25"] });
  const f = globalThis.kino.fetch;
  globalThis.kino.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // every sub-server but "mapple" answers after 3 s
  globalThis.kino.fetch = async (url, o) => (/s=(?!mapple)/.test(url) ? new Promise((r) => setTimeout(() => r(f(url, o)), 3000)) : f(url, o));
  const t = Date.now();
  const r = await resolve({ kind: "movie", id: 680 });
  assert.ok(Date.now() - t < 2500, `tardó ${Date.now() - t} ms`);
  assert.equal(r.url, "https://cdn.x/mapple/master.m3u8");
});
