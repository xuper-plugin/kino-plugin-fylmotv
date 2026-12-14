import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "../src/plugin.js";

test("TV: canal sin enlaces -> prueba el canal del catálogo con el mismo nombre", async () => {
  const items = [
    { id: "tv:public8934:espn", data: { ref: "tv:public8934:espn", name: "ESPN" } },
    { id: "tv:public8934:ESPN.us", data: { ref: "tv:public8934:ESPN.us", name: "ESPN" } },
    { id: "tv:public8934:espn-2", data: { ref: "tv:public8934:espn-2", name: "ESPN 2" } },
  ];
  const asked = [];
  globalThis.kino = {
    storage: { get: () => JSON.stringify({ tag: "t", checkedAt: Date.now() }), set() {} },
    catalog: {
      count: async () => items.length,
      get: async (ids) => items.filter((i) => ids.includes(i.id)),
      search: async ({ q }) => ({ items: items.filter((i) => q.split(" ").slice(1).every((w) => i.data.name.toLowerCase().includes(w))), total: 0 }),
    },
    fetch: async (url) => {
      asked.push(url);
      const streams = url.includes("ESPN.us") ? [{ url: "https://cdn/espn.m3u8" }] : [];
      return { ok: true, status: 200, json: () => ({ streams }), text: async () => JSON.stringify({ streams }) };
    },
  };
  const s = await resolve("tv:public8934:espn");
  assert.equal(s && s.url, "https://cdn/espn.m3u8");
  assert.ok(!asked.some((u) => u.includes("espn-2")), "no debe probar «ESPN 2» (otro nombre)");
});
