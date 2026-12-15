import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fourkList, fourkDetail, resolve4K, mergeFourk } from "../src/fourk/scraper.js";

const fx = (n) => readFileSync(new URL(`./fixtures/4khdhub/${n}.html`, import.meta.url), "utf8");
const page = (body) => ({ ok: true, status: 200, text: () => body, json: () => JSON.parse(body) });
const HUB = "https://hubcloud.mov/drive/go3110374dzh0ih";

function install({ routes = {}, call } = {}) {
  const urls = [];
  globalThis.kino = {
    fetch: async (url, opts) => {
      urls.push(url);
      for (const [k, v] of Object.entries(routes)) if (url.includes(k)) return v instanceof Error ? Promise.reject(v) : typeof v === "function" ? v(opts) : page(v);
      return { ok: false, status: 404, text: () => "" };
    },
    plugins: { call: call || (async () => ({ streams: [] })) },
  };
  return urls;
}
const DOM = { "domains.json": JSON.stringify({ "4khdhub": "https://4khdhub.one" }) };

test("portada: items con id, año, poster y kind", async () => {
  install({ routes: { ...DOM, "4khdhub.one/": fx("home") } });
  const { items: it, more } = await fourkList("");
  assert.equal(it.length, 3);
  assert.equal(more, false);
  assert.deepEqual(it[0], { id: "dark-series-8713", title: "Dark", year: 2017, poster: "https://catimages.org/images/2026/12/01/poster_7baa636a_labeled.jpg", url: "https://4khdhub.one/dark-series-8713/", kind: "s" });
  assert.equal(it[1].kind, "m");
});

test("búsqueda: usa ?s= y devuelve año", async () => {
  const urls = install({ routes: { ...DOM, "?s=dune": fx("search") } });
  const { items: it } = await fourkList("dune");
  assert.ok(urls.some((u) => u.endsWith("/?s=dune")));
  assert.equal(it[0].title, "Dune");
  assert.equal(it[0].year, 2021);
  assert.equal(it[2].kind, "s");
});

test("páginas: /page/N/ en la portada y en la búsqueda; more cuando el sitio enlaza la siguiente", async () => {
  const next = fx("home") + '<a href="/page/3/" class="pagination-item pagination-next">';
  const urls = install({ routes: { ...DOM, "/page/2/": next } });
  assert.equal((await fourkList("", 2)).more, true);
  await fourkList("dune", 2);
  assert.ok(urls.includes("https://4khdhub.one/page/2/"));
  assert.ok(urls.includes("https://4khdhub.one/page/2/?s=dune"));
});

test("mergeFourk: suma sin repetir y respeta el tope", () => {
  const a = [{ url: "1" }, { url: "2" }];
  assert.deepEqual(mergeFourk(a, [{ url: "2" }, { url: "3" }, { url: "3" }], 10).map((i) => i.url), ["1", "2", "3"]);
  assert.deepEqual(mergeFourk(a, [{ url: "3" }, { url: "4" }], 3).map((i) => i.url), ["1", "2", "3"]);
});

test("red caída: fourkList lanza", async () => {
  install({ routes: { "4khdhub.one/": new Error("net") } });
  await assert.rejects(fourkList(""));
});

test("detalle película: una copia por calidad", async () => {
  install({ routes: { "dune-movie-195": fx("movie") } });
  const d = await fourkDetail("https://4khdhub.one/dune-movie-195/");
  assert.equal(d.kind, "m");
  assert.equal(d.title, "Dune (2021)");
  assert.match(d.poster, /d5NXSklXo0qyIYkgV94XAgMIckC/);
  assert.equal(d.items.length, 2);
  assert.equal(d.items[0].label, "2160p · DV HDR · 71 GB");
  assert.match(d.items[0].ref, /^4k:https:\/\/greenmotors\.club\/\?id=/);
});

test("detalle serie: un item por episodio (los packs se ignoran)", async () => {
  install({ routes: { "dark-series-8713": fx("series") } });
  const d = await fourkDetail("https://4khdhub.one/dark-series-8713/");
  assert.equal(d.kind, "s");
  assert.deepEqual(d.items.map((i) => i.label), ["T1 E10 · 2160p · SDR · 9.38 GB", "T1 E9 · 2160p · SDR · 9.09 GB"]);
});

test("resolve4K: pasarela greenmotors → hubcloud al resolver", async () => {
  let args;
  install({ routes: { "greenmotors.club": fx("gate") }, call: async (p, m, a) => { args = [p, m, a]; return { streams: [{ url: "https://cdn/x.mp4", kind: "mp4", referer: "https://r/" }] }; } });
  const s = await resolve4K("4k:https://greenmotors.club/?id=abc");
  assert.deepEqual(args, ["resolver", "resolve", { url: HUB, referer: null }]);
  assert.deepEqual(s, { url: "https://cdn/x.mp4", mime: "video/mp4", headers: { Referer: "https://r/" } });
});

test("detalle: cada copia dice si se ve (R2) o es solo descarga (solo Google); sin página, null", async () => {
  const movie = fx("movie");
  const gen = (body) => ({ ...DOM, "dune-movie-195": movie, "greenmotors.club": fx("gate"), "hubcloud.mov/drive": "var url = 'https://gamerxyt.com/hub?id=1'", "gamerxyt.com": body });
  install({ routes: gen('<a href="https://abc.r2.cloudflarestorage.com/f.mkv?X-Amz-Expires=1">FSL Server</a>') });
  assert.deepEqual((await fourkDetail("https://4khdhub.one/dune-movie-195/")).items.map((i) => i.stream), [true, true]);
  install({ routes: gen('<a href="https://gpdl.hubcloud.mov/x">Download [Server : 10Gbps]</a>') });
  assert.deepEqual((await fourkDetail("https://4khdhub.one/dune-movie-195/")).items.map((i) => i.stream), [false, false]);
  install({ routes: { "dune-movie-195": movie } });
  assert.deepEqual((await fourkDetail("https://4khdhub.one/dune-movie-195/")).items.map((i) => i.stream), [null, null]);
});

test("resolve4K: el enlace de Google (sin rangos) no va al reproductor: downloadOnly", async () => {
  install({ call: async () => ({ streams: [{ url: "https://video-downloads.googleusercontent.com/ADG", kind: "mp4" }] }) });
  assert.deepEqual(await resolve4K("4k:" + HUB), { downloadOnly: true });
});

test("resolve4K: R2 de la página de HubCloud, sin pasar por el resolver", async () => {
  let n = 0;
  install({ routes: { "hubcloud.mov/drive": "var url = 'https://gamerxyt.com/hub?id=1'", "gamerxyt.com": '<a href="https://abc.r2.cloudflarestorage.com/f.mkv?a=1&amp;b=2">FSL Server</a>' }, call: async () => { n++; return { streams: [] }; } });
  assert.deepEqual(await resolve4K("4k:" + HUB), { url: "https://abc.r2.cloudflarestorage.com/f.mkv?a=1&b=2", mime: "video/mp4", headers: {} });
  assert.equal(n, 0);
});

test("resolve4K: sin R2, el proxy de Drive de «Download File» que responde rangos (206), con User-Agent de navegador", async () => {
  const W = "https://files.x.workers.dev/abc/Peli.mkv";
  let range;
  install({ routes: { "hubcloud.mov/drive": "var url = 'https://gamerxyt.com/hub?id=1'",
    "gamerxyt.com": `<a href="https://gpdl.hubcloud.mov/x">Download [Server : 10Gbps]</a><a href="${W}"><i></i> Download File [9 GB]</a>`,
    "workers.dev": (o) => { range = o.headers.Range; return { ok: true, status: 206, text: () => "" }; } } });
  const s = await resolve4K("4k:" + HUB);
  assert.equal(s.url, W);
  assert.match(s.headers["User-Agent"], /Chrome/);
  assert.equal(range, "bytes=0-0");
});

test("resolve4K: proxy sin cuota (403) y solo Google → downloadOnly, sin pasar por el resolver", async () => {
  let n = 0;
  install({ routes: { "hubcloud.mov/drive": "var url = 'https://gamerxyt.com/hub?id=1'",
    "gamerxyt.com": '<a href="https://gpdl.hubcloud.mov/x">Download [Server : 10Gbps]</a><a href="https://f.workers.dev/a">Download File</a>',
    "workers.dev": () => ({ ok: false, status: 403, text: () => "quota" }) }, call: async () => { n++; return { streams: [] }; } });
  assert.deepEqual(await resolve4K("4k:" + HUB), { downloadOnly: true });
  assert.equal(n, 0);
});

test("resolve4K: los subtítulos del resolver llegan al stream; sin pistas no hay campo", async () => {
  const subs = [{ lang: "es", url: "https://s/es.vtt", format: "vtt" }, { lang: "", url: "x" }, { lang: "en" }];
  install({ call: async () => ({ streams: [{ url: "https://cdn/x.mp4", kind: "mp4" }], subtitles: subs }) });
  assert.deepEqual((await resolve4K("4k:" + HUB)).subtitles, [subs[0]]);
  install({ call: async () => ({ streams: [{ url: "https://cdn/x.mp4", kind: "mp4" }], subtitles: [] }) });
  assert.equal("subtitles" in (await resolve4K("4k:" + HUB)), false);
});

test("resolve4K: página ilegible → el resolver (que trae Google: downloadOnly)", async () => {
  let n = 0;
  install({ call: async (p, m, a) => { n++; assert.equal(a.url, HUB); return { streams: [{ url: "u", kind: "hls" }] }; } });
  assert.equal((await resolve4K("4k:" + HUB)).mime, "application/x-mpegURL");
  assert.equal(n, 1);
});

test("resolve4K: fallos → null", async () => {
  install({ routes: { "greenmotors.club": new Error("net") } });
  assert.equal(await resolve4K("4k:https://greenmotors.club/?id=abc"), null);
  install({ call: async () => { throw new Error("provider_missing"); } });
  assert.equal(await resolve4K("4k:" + HUB), null);
  install({ call: async () => ({ streams: [] }) });
  assert.equal(await resolve4K("4k:" + HUB), null);
  assert.equal(await resolve4K(null), null);
});
