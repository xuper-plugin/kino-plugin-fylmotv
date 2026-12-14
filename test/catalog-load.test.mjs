import test from "node:test";
import assert from "node:assert/strict";
import { ensureCatalog } from "../src/catalog/load.js";

const IX = { schema: 2, base: { id: 1, parts: [{ url: "https://x/p0", sha256: "aa" }] } };
function install({ saved, count = 5, fetchFails = false, ix = IX } = {}) {
  const log = [];
  let store = saved;
  globalThis.kino = {
    sleep: async () => {},
    storage: { get: () => store, set: (_k, v) => { store = v; } },
    fetch: async () => { log.push("fetch"); if (fetchFails) throw new Error("down"); return { ok: true, json: () => ix }; },
    catalog: {
      count: async () => count,
      clear: async () => { log.push("clear"); },
      importFile: async () => { log.push("import"); await new Promise((r) => setTimeout(r, 5)); return { job: "j" }; },
      importStatus: async () => ({ state: "done" }),
    },
  };
  return { log, store: () => store };
}
const TAG = "1:aa";
const rec = (o) => JSON.stringify({ tag: TAG, checkedAt: Date.now(), ...o });

test("GitHub caído + catálogo presente: no lanza", async () => {
  const { log } = install({ saved: rec({ checkedAt: 0 }), fetchFails: true });
  await ensureCatalog();
  assert.deepEqual(log, ["fetch"]);
});
test("GitHub caído sin catálogo: lanza", async () => {
  install({ fetchFails: true });
  await assert.rejects(ensureCatalog());
});
test("revisado hace <6h con catálogo: sin red", async () => {
  const { log } = install({ saved: rec() });
  await ensureCatalog();
  assert.deepEqual(log, []);
});
test("dos llamadas concurrentes: un solo importFile", async () => {
  const { log } = install();
  await Promise.all([ensureCatalog(), ensureCatalog()]);
  assert.equal(log.filter((x) => x === "import").length, 1);
});
test("tag nuevo: clear() antes de importar", async () => {
  const { log, store } = install({ saved: rec({ tag: "0:old", checkedAt: 0 }) });
  await ensureCatalog();
  assert.deepEqual(log, ["fetch", "clear", "import"]);
  assert.equal(JSON.parse(store()).tag, TAG);
});
test("count 0 con tag igual: reimporta", async () => {
  const { log } = install({ saved: rec({ checkedAt: 0 }), count: 0 });
  await ensureCatalog();
  assert.ok(log.includes("import"));
});
test("tag igual con catálogo: solo refresca checkedAt", async () => {
  const { log, store } = install({ saved: rec({ checkedAt: 1 }) });
  await ensureCatalog();
  assert.deepEqual(log, ["fetch"]);
  assert.ok(JSON.parse(store()).checkedAt > 1);
});
