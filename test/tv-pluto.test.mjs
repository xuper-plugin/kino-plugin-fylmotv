import { test } from "node:test";
import assert from "node:assert/strict";
import { resolvePluto } from "../src/tv/pluto.js";

const fx = { sessionToken: "TOK.EN", stitcherParams: "deviceId=abc&sid=xyz", servers: { stitcher: "https://stitch.example" } };

test("builds stitcher m3u8 with session params", async () => {
  let called;
  globalThis.kino = { fetch: async (u) => { called = u; return { ok: true, json: () => fx }; } };
  const s = await resolvePluto("pluto:CH1", { name: "News" });
  assert.match(called, /^https:\/\/boot\.pluto\.tv\/v4\/start\?.*clientID=[0-9a-f-]{36}/);
  assert.equal(s.mime, "application/x-mpegURL");
  assert.equal(s.url, "https://stitch.example/v2/stitch/hls/channel/CH1/master.m3u8?deviceId=abc&sid=xyz&jwt=TOK.EN");
  assert.equal(s.label, "News");
});

test("session error or throw -> null", async () => {
  globalThis.kino = { fetch: async () => ({ ok: false, status: 500 }) };
  assert.equal(await resolvePluto("pluto:CH1", {}), null);
  globalThis.kino = { fetch: async () => { throw new Error("net"); } };
  assert.equal(await resolvePluto("pluto:CH1", {}), null);
});
