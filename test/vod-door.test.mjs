import test from "node:test";
import assert from "node:assert/strict";
import { resolveVod } from "../src/vod/resolve.js";
import { resolve as frembedResolve } from "../src/vod/sources/frembed.js";

// Mock de kino para frembed: /api/films|series -> JSON linkN; cada link (manual) -> 302 con Location ?url=<embed>;
// el embed pasa al resolver.
function install({ api, locations, resolver, capture } = {}) {
  globalThis.kino = {
    log: () => {},
    fetch: async (url) => {
      if (/\/api\/(films|series)\?/.test(url)) {
        return api ? { ok: true, status: 200, url, headers: {}, json: () => api } : { ok: false, status: 404, url, headers: {}, json: () => null };
      }
      // linkN con redirect manual -> Location
      const loc = locations && locations[url];
      return { ok: false, status: loc ? 302 : 404, url, headers: loc ? { location: loc } : {}, json: () => null };
    },
    browser: capture ? { capture: async (u) => (typeof capture === "function" ? capture(u) : capture) } : undefined,
    plugins: { call: resolver || (async () => { throw Object.assign(new Error("no"), { code: "provider_missing" }); }) },
  };
}

test("frembed: /api/films -> linkN -> Location ?url= -> embed al resolver", async () => {
  let embedSeen;
  install({
    api: { link1: "/go/1", link2: "https://norelative", link3: "/go/3" },
    locations: {
      "https://frembed.uno/go/1": "https://frembed.uno/r?url=https://streamwish.to/e/abc&x=1",
      "https://frembed.uno/go/3": "https://voe.sx/e/def",
    },
    resolver: async (_a, _m, a) => { embedSeen = a.url; return { streams: [{ url: "https://cdn/v.m3u8", kind: "hls" }] }; },
  });
  const r = await frembedResolve({ kind: "movie", id: 680 });
  assert.equal(embedSeen, "https://streamwish.to/e/abc"); // link1: ?url= decodificado; link2 ignorado (no empieza con /)
  assert.equal(r.url, "https://cdn/v.m3u8");
  assert.equal(r.label, "Frembed");
});

test("frembed: serie arma /api/series?id=&sa=&epi=", async () => {
  let apiUrl;
  globalThis.kino = {
    log: () => {},
    fetch: async (url) => {
      if (url.includes("/api/series")) { apiUrl = url; return { ok: true, status: 200, url, headers: {}, json: () => ({ link1: "/g1" }) }; }
      return { ok: false, status: 302, url, headers: { location: "https://h/e/x" }, json: () => null };
    },
    plugins: { call: async () => ({ streams: [{ url: "https://cdn/e.mp4", kind: "mp4" }] }) },
  };
  const r = await frembedResolve({ kind: "episode", id: 1399, season: 2, episode: 5 });
  assert.equal(apiUrl, "https://frembed.uno/api/series?id=1399&sa=2&epi=5&idType=tmdb");
  assert.equal(r.mime, "video/mp4");
});

test("frembed: sin links -> null", async () => {
  install({ api: { nope: 1 } });
  assert.equal(await frembedResolve({ kind: "movie", id: 1 }), null);
});

test("frembed: 404 del api -> null", async () => {
  install({ api: null });
  assert.equal(await frembedResolve({ kind: "movie", id: 1 }), null);
});

test("door: resolver vacío -> captura de respaldo en WebView", async () => {
  install({
    api: { link1: "/g1" },
    locations: { "https://frembed.uno/g1": "https://h/e/x?url=https://own.player/embed/1" },
    resolver: async () => ({ streams: [] }),
    capture: (u) => { assert.equal(u, "https://own.player/embed/1"); return { media: [{ url: "https://cap/master.m3u8" }] }; },
  });
  const r = await frembedResolve({ kind: "movie", id: 1 });
  assert.equal(r.url, "https://cap/master.m3u8");
});

test("resolveVod: cinejoy sin browser -> cae a frembed", async () => {
  install({
    api: { link1: "/g1" },
    locations: { "https://frembed.uno/g1": "https://h/e/x?url=https://sw.to/e/1" },
    resolver: async (_a, _m, a) => ({ streams: [{ url: a.url + "#ok.m3u8", kind: "hls" }] }),
  });
  const r = await resolveVod("m:680");
  assert.equal(r.url, "https://sw.to/e/1#ok.m3u8");
  assert.equal(r.label, "Frembed");
});
