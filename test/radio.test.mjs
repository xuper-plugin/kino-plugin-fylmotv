import test from "node:test";
import assert from "node:assert/strict";
import { resolveRadio } from "../src/radio/tunein.js";

const mock = (body, ok = true, status = 200) => {
  globalThis.kino = { fetch: async () => ({ ok, status, text: async () => body }) };
};
const tune = (url) => JSON.stringify({ head: { status: "200" }, body: [{ element: "audio", url }] });

test("json", async () => {
  mock(tune("http://stream.example.com/live.mp3"));
  const r = await resolveRadio("s181055");
  assert.equal(r.url, "http://stream.example.com/live.mp3");
  assert.equal(r.mime, "audio/mpeg");
});

test("pls", async () => {
  mock("[playlist]\nNumberOfEntries=1\nFile1=http://pls.example.com/a\nTitle1=x\n");
  assert.equal((await resolveRadio("s1")).url, "http://pls.example.com/a");
});

test("m3u8 mime", async () => {
  mock(tune("https://h.example.com/x/index.m3u8"));
  assert.equal((await resolveRadio("s1")).mime, "application/x-mpegURL");
});

test("5xx, geo notice, empty, throw -> null", async () => {
  mock("", false, 503);
  assert.equal(await resolveRadio("s1"), null);
  mock(tune("http://cdn-cms.tunein.com/service/Audio/notcompatible/enUS.mp3"));
  assert.equal(await resolveRadio("s1"), null);
  mock("");
  assert.equal(await resolveRadio("s1"), null);
  globalThis.kino = { fetch: async () => { throw new Error("net"); } };
  assert.equal(await resolveRadio("s1"), null);
});
