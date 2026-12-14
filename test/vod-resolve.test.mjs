import test from "node:test";
import assert from "node:assert/strict";
import { resolveVod } from "../src/vod/resolve.js";
import { viaResolver } from "../src/vod/door.js";
import { resolve as cinejoyResolve } from "../src/vod/sources/cinejoy.js";

function install({ capture, subs } = {}) {
  globalThis.kino = {
    log: () => {},
    fetch: async (url) => {
      if (url.startsWith("https://subs.wing.st/")) return subs ? { ok: true, status: 200, json: () => subs } : { ok: false, status: 404, json: () => null };
      return { ok: false, status: 404, json: () => null };
    },
    browser: capture ? { capture: async (url) => (typeof capture === "function" ? capture(url) : capture) } : undefined,
  };
}

test("cinejoy: capture de watch/movie -> stream (manifest primero)", async () => {
  let seen;
  install({ capture: (url) => { seen = url; return { media: [{ url: "https://cdn/v.mp4" }, { url: "https://cdn/master.m3u8" }] }; } });
  const r = await resolveVod("m:680");
  assert.equal(seen, "https://cinejoy.pk/watch/movie/680");
  assert.equal(r.url, "https://cdn/master.m3u8"); // el .m3u8 (manifest) gana al .mp4
  assert.equal(r.label, "Cinejoy");
  assert.equal(r.alternatives[0].url, "https://cdn/v.mp4");
});

test("cinejoy: episodio -> watch/tv/<id>/<s>/<e>", async () => {
  let seen;
  install({ capture: (url) => { seen = url; return { media: [{ url: "https://cdn/e.m3u8" }] }; } });
  const r = await resolveVod("e:1399:2:5");
  assert.equal(seen, "https://cinejoy.pk/watch/tv/1399/2/5");
  assert.equal(r.url, "https://cdn/e.m3u8");
});

test("cinejoy: sin browser -> null", async () => {
  install({});
  assert.equal(await resolveVod("m:680"), null);
});

test("cinejoy: capture sin media reproducible -> null", async () => {
  install({ capture: { media: [{ url: "https://cdn/seg.ts" }] } }); // un segmento no es reproducible solo
  assert.equal(await resolveVod("m:680"), null);
});

test("cinejoy: subtítulos es/en del índice abierto", async () => {
  install({
    capture: { media: [{ url: "https://cdn/master.m3u8" }] },
    subs: { subtitles: [{ language: "es", url: "https://s/es.vtt", type: "vtt" }, { language: "en", url: "https://s/en.srt", type: "srt" }, { language: "fr", url: "https://s/fr.srt" }] },
  });
  const r = await cinejoyResolve({ kind: "movie", id: 680 });
  assert.equal(r.subtitles.length, 2); // fr se descarta
  assert.deepEqual(r.subtitles.map((s) => s.lang), ["es", "en"]);
  assert.equal(r.subtitles[0].format, "vtt");
});

test("resolveVod: ref no VOD -> null", async () => {
  install({ capture: { media: [{ url: "https://cdn/x.m3u8" }] } });
  assert.equal(await resolveVod("tv:pluto:5"), null);
  assert.equal(await resolveVod("radio:abc"), null);
  assert.equal(await resolveVod("garbage"), null);
});

const fake = (id, fn, slow) => ({ id, kinds: ["movie", "episode"], slow, resolve: async () => fn() });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test("agregador: rápidas en paralelo -> junta, rankea por calidad y dedup en alternativas", async () => {
  const srcs = [
    fake("a", () => ({ url: "https://a/v.mp4", label: "A 720p" })),
    fake("b", async () => { await sleep(10); return { url: "https://b/m.m3u8", label: "B 1080p" }; }),
    fake("c", () => ({ url: "https://a/v.mp4", label: "dup" })),
    fake("d", () => { throw new Error("boom"); }),
    fake("e", () => null),
  ];
  const r = await resolveVod("m:1", srcs, { earlyStop: 9 });
  assert.equal(r.url, "https://b/m.m3u8");
  assert.deepEqual(r.alternatives.map((a) => a.url), ["https://a/v.mp4"]);
});

test("agregador: sin señal de calidad respeta orden de llegada (HLS antes que mp4)", async () => {
  const srcs = [fake("a", () => ({ url: "https://a/1.mp4" })), fake("b", () => ({ url: "https://b/2.mp4" }))];
  const r = await resolveVod("m:1", srcs, { concurrency: 1 });
  assert.equal(r.url, "https://a/1.mp4");
  assert.equal(r.alternatives[0].url, "https://b/2.mp4");
});

test("agregador: todas las rápidas fallan -> cae a lentas (en orden, la primera que da)", async () => {
  let calls = [];
  const srcs = [
    fake("a", () => null),
    fake("s1", () => { calls.push("s1"); return null; }, true),
    fake("s2", () => { calls.push("s2"); return { url: "https://s2/x.m3u8" }; }, true),
    fake("s3", () => { calls.push("s3"); return { url: "https://s3/x.m3u8" }; }, true),
  ];
  const r = await resolveVod("m:1", srcs);
  assert.equal(r.url, "https://s2/x.m3u8");
  assert.deepEqual(calls, ["s1", "s2"]);
});

test("agregador: lentas NO corren si alguna rápida dio stream", async () => {
  let slowCalled = false;
  const srcs = [fake("a", () => ({ url: "https://a/x.m3u8" })), fake("s", () => { slowCalled = true; return { url: "https://s/x" }; }, true)];
  const r = await resolveVod("m:1", srcs);
  assert.equal(r.url, "https://a/x.m3u8");
  assert.equal(slowCalled, false);
});

test("agregador: early-stop no espera a las rápidas restantes", async () => {
  const srcs = [
    fake("a", () => ({ url: "https://a/x.m3u8" })),
    fake("b", () => ({ url: "https://b/x.m3u8" })),
    fake("c", () => ({ url: "https://c/x.m3u8" })),
    fake("slow", async () => { await sleep(3000); return { url: "https://z/x.m3u8" }; }),
  ];
  const t = Date.now();
  const r = await resolveVod("m:1", srcs, { earlyStop: 3 });
  assert.ok(Date.now() - t < 1000);
  assert.equal(r.alternatives.length, 2);
});

test("agregador: deadline global corta fuentes colgadas y devuelve lo juntado", async () => {
  globalThis.kino = { ...globalThis.kino, sleep }; // Kino's own timer: the deadline watchdog runs on kino.sleep
  const srcs = [fake("a", () => ({ url: "https://a/x.m3u8" })), fake("hang", () => sleep(5000))];
  const t = Date.now();
  const r = await resolveVod("m:1", srcs, { deadlineMs: 100, earlyStop: 3 });
  assert.ok(Date.now() - t < 1000);
  assert.equal(r.url, "https://a/x.m3u8");
});

function mockFetch(map) {
  const calls = [];
  globalThis.kino = { log: () => {}, fetch: async (url, o) => { calls.push({ url, o }); const r = map[url]; return r ? { ok: true, status: 200, text: () => r } : { ok: false, status: 404, text: () => "" }; } };
  return calls;
}

test("verificación: el primer candidato no responde -> cae al siguiente", async () => {
  mockFetch({ "https://b/x.m3u8": "#EXTM3U\n" });
  const srcs = [fake("a", () => ({ url: "https://a/x.mp4", label: "1080p" })), fake("b", () => ({ url: "https://b/x.m3u8", label: "720p" }))];
  const r = await resolveVod("m:1", srcs);
  assert.equal(r.url, "https://b/x.m3u8");
  assert.deepEqual(r.alternatives.map((a) => a.url), ["https://a/x.mp4"]);
});

test("verificación: HLS sin #EXTM3U se descarta; mp4 se sondea con Range", async () => {
  const calls = mockFetch({ "https://a/x.m3u8": "<html>", "https://b/x.mp4": "ab" });
  const srcs = [fake("a", () => ({ url: "https://a/x.m3u8", label: "1080p" })), fake("b", () => ({ url: "https://b/x.mp4" }))];
  const r = await resolveVod("m:1", srcs);
  assert.equal(r.url, "https://b/x.mp4");
  assert.equal(calls.at(-1).o.headers.Range, "bytes=0-1");
});

test("verificación: nada verifica -> devuelve el mejor sin verificar", async () => {
  mockFetch({});
  const srcs = [fake("a", () => ({ url: "https://a/x.m3u8" })), fake("b", () => ({ url: "https://b/x.m3u8" }))];
  const r = await resolveVod("m:1", srcs, { concurrency: 1 });
  assert.equal(r.url, "https://a/x.m3u8");
  assert.equal(r.alternatives.length, 1);
});

test("verificación: verify:false no hace fetch", async () => {
  const calls = mockFetch({});
  const r = await resolveVod("m:1", [fake("a", () => ({ url: "https://a/x.m3u8" }))], { verify: false });
  assert.equal(r.url, "https://a/x.m3u8");
  assert.equal(calls.length, 0);
});

test("agregador: tras el primer stream espera solo la gracia, no el deadline", async () => {
  globalThis.kino = { ...globalThis.kino, sleep };
  const srcs = [fake("a", () => ({ url: "https://a/x.m3u8" })), fake("hang", () => sleep(5000))];
  const t = Date.now();
  const r = await resolveVod("m:1", srcs, { graceMs: 300, deadlineMs: 15000, verify: false });
  assert.ok(Date.now() - t < 1500, `tardó ${Date.now() - t} ms`);
  assert.equal(r.url, "https://a/x.m3u8");
});

test("agregador: al decidir, las fuentes abandonadas dejan de llamar al resolver (Kino espera a todo lo pendiente)", async () => {
  let calls = 0;
  globalThis.kino = { sleep, plugins: { call: async () => { calls++; await sleep(100); return { streams: [] }; } } };
  const loop = { id: "loop", kinds: ["movie"], resolve: async () => { for (let i = 0; i < 50; i++) await viaResolver("https://e/x"); return null; } };
  const t = Date.now();
  const r = await resolveVod("m:1", [fake("a", () => ({ url: "https://a/x.m3u8" })), loop], { graceMs: 300, verify: false });
  assert.equal(r.url, "https://a/x.m3u8");
  assert.ok(Date.now() - t < 1000, `tardó ${Date.now() - t} ms`);
  await sleep(150); // the call in flight at the pick settles
  const before = calls;
  await sleep(1000); // without the abort the loop keeps calling (~10 more here)
  assert.equal(calls, before, `la fuente abandonada siguió: ${calls - before} llamadas más`);
});

test("agregador: en la fase rápida no se intenta captura WebView (Kino tiraría el play-ahead)", async () => {
  let captures = 0;
  globalThis.kino = { sleep, plugins: { call: async () => ({ streams: [] }) }, browser: { capture: async () => { captures++; return { media: [] }; } } };
  const embed = { id: "embed", kinds: ["movie"], resolve: () => viaResolver("https://e/x") };
  const r = await resolveVod("m:1", [embed, fake("a", async () => { await sleep(50); return { url: "https://a/x.m3u8" }; })], { graceMs: 100, verify: false });
  assert.equal(r.url, "https://a/x.m3u8");
  assert.equal(captures, 0);
});
