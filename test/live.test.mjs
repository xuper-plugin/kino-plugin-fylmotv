import { test } from "node:test";
import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import { SECTIONS, navSection, isSection } from "../src/ui/shell.js";
import { ensureLive, readLive, liveList, liveCats, clearLive } from "../src/live/live.js";
import { liveView } from "../src/live/livepage.js";
import { resolve, screenEvent, liveCategories, liveChannels, liveSearch } from "../src/plugin.js";

const TV = { v: 1, kind: "tv", categories: [{ id: "tv-deportes", title: "TV · Deportes" }, { id: "tv-cine", title: "TV · Cine" }],
  channels: [
    { ref: "tv:public8934:aaa", name: "ESPN Música", logo: "l1", cat: "deportes", country: "ar" },
    { ref: "tv:pluto:bbb", name: "espn musica", logo: "l2", cat: "deportes", country: "us" },
    { ref: "tv:pluto:ccc", name: "Cine Plus", logo: "l3", cat: "cine", country: "us" }] };
const gz = (o) => gzipSync(JSON.stringify(o)).toString("base64");

function install(fetchImpl) {
  globalThis.kino = {
    storage: { get: () => undefined, set() {} },
    crypto: { gunzip: (b) => Buffer.from(b, "base64").length ? require_gunzip(b) : "" },
    fetch: fetchImpl, log() {}, error: (code, msg, o) => Object.assign(new Error(msg), { code, ...(o || {}) }),
  };
}
import { gunzipSync } from "node:zlib";
const require_gunzip = (b) => gunzipSync(Buffer.from(b, "base64")).toString("utf8");
const ok = (body) => ({ ok: true, base64: () => body, json: () => JSON.parse(body), text: async () => body });

test("shell: tv and radio are sections and nav events", () => {
  assert.deepEqual(SECTIONS.slice(-3, -1).map((s) => s.id), ["tv", "radio"]);
  assert.equal(navSection("nav.tv"), "tv");
  assert.equal(navSection("nav.radio"), "radio");
  assert.ok(isSection("tv") && isSection("radio"));
});

test("live: filter by category and by query (accents, case)", async () => {
  clearLive();
  install(async () => ok(gz(TV)));
  assert.ok(await ensureLive("tv"));
  assert.equal(liveCats("tv").length, 2);
  assert.equal(liveList("tv", {}).length, 3);
  assert.deepEqual(liveList("tv", { cat: "tv-cine" }).map((i) => i.id), ["tv_pluto_ccc"]);
  assert.equal(liveList("tv", { query: "MÚSICA" }).length, 2);
  assert.deepEqual(liveList("tv", { cat: "tv-deportes", query: "cine" }), []);
  assert.equal(liveList("tv", {})[0].kind, "live");
});

test("live: a failed download is null and not kept", async () => {
  clearLive();
  install(async () => { throw new Error("offline"); });
  assert.equal(await ensureLive("radio"), null);
  assert.equal(readLive("radio"), null);
});

test("live: the page draws loading, then the grid; events set the state", async () => {
  clearLive();
  const tree = (s) => JSON.stringify(liveView({ device: "phone", state: s }, "tv"));
  assert.match(tree({}), /Cargando/);
  install(async () => ok(gz(TV)));
  await ensureLive("tv");
  assert.match(tree({}), /"GridView"/);
  assert.match(tree({}), /"fit":"contain"/);
  assert.match(tree({}), /"kind":"live"/);
  assert.match(tree({ liveQuery: "zzz" }), /Sin canales/);
  assert.deepEqual((await screenEvent({ name: "liveCat.tv-cine" })).state, { liveCat: "tv-cine", liveQuery: "", livePage: 0 });
  assert.deepEqual((await screenEvent({ name: "liveSearch", value: " x " })).state, { liveQuery: "x", liveCat: "", livePage: 0 });
  assert.deepEqual((await screenEvent({ name: "liveClear" })).state, { liveQuery: "", liveCat: "", livePage: 0 });
});

test("resolve tv:/radio: routes and falls back to a twin of the same name", async () => {
  clearLive();
  const calls = [];
  install(async (url) => {
    calls.push(url);
    if (/live-tv/.test(url)) return ok(gz(TV));
    if (/boot\.pluto\.tv/.test(url)) return { ok: true, json: () => ({ sessionToken: "t", servers: { stitcher: "https://st" } }) };
    if (/radiotime/.test(url)) return ok(JSON.stringify({ body: [{ url: "https://r.test/s.mp3" }] }));
    return { ok: false };
  });
  const radio = await resolve("radio:s123");
  assert.equal(radio.url, "https://r.test/s.mp3");
  // public8934 channel gives nothing (ok:false) -> twin "espn musica" on pluto answers
  const tvs = await resolve("tv:public8934:aaa");
  assert.match(tvs.url, /^https:\/\/st\/v2\/stitch\/hls\/channel\/bbb\//);
  await assert.rejects(resolve("tv:public8934:zzz"), (e) => e.code === "unavailable");
});

test("native En vivo (capability channels): categories, paged channels and search from the same lists", async () => {
  clearLive();
  const RADIO = { v: 1, kind: "radio", categories: [{ id: "radio-pop", title: "Radio · Pop" }], channels: [{ ref: "radio:s1", name: "Pop FM", logo: "http://x", cat: "pop" }] };
  install(async (url) => ok(gz(String(url).includes("live-radio") ? RADIO : TV)));
  assert.deepEqual((await liveCategories()).map((c) => c.id), ["tv-deportes", "tv-cine", "radio-pop"]);
  const page = await liveChannels({ categoryId: "tv-deportes", cursor: null });
  assert.deepEqual(page.items.map((c) => c.ref), ["tv:public8934:aaa", "tv:pluto:bbb"]);
  assert.equal(page.items[0].categoryId, "tv-deportes");
  assert.equal(page.next, null);
  assert.deepEqual((await liveChannels({ categoryId: "nope", cursor: null })).items, []);
  const hits = (await liveSearch({ query: "pop" })).items;
  assert.deepEqual(hits.map((c) => [c.ref, c.adult, c.logo]), [["radio:s1", false, undefined]]); // http logo dropped
});
