import test from "node:test";
import assert from "node:assert/strict";
import { homeView } from "../src/ui/home.js";
import { screenEvent } from "../src/plugin.js";

const store = new Map();
const nodes = (n, out = []) => { if (n && typeof n === "object") { if (n.type) out.push(n); for (const v of Object.values(n)) if (Array.isArray(v)) v.forEach((c) => nodes(c, out)); else if (v && typeof v === "object") nodes(v, out); } return out; };
const ctx = (device = "phone") => ({ device, state: {}, caps: ["immersive"], insets: { top: 24, bottom: 24, left: 0, right: 0 } });

test("Inicio: tarjeta 'agrega FYLMOTV a tu pantalla de inicio' una vez, solo en el teléfono y solo en Inicio", async () => {
  globalThis.__realPin = true;
  try {
    globalThis.kino = { storage: { get: (k) => store.get(k) ?? null, set: (k, v) => store.set(k, v), remove: (k) => store.delete(k) } };
    const has = (t) => nodes(t).some((n) => n.key === "home-pin");
    assert.ok(has(homeView(ctx(), null)), "teléfono, Inicio: la tarjeta");
    assert.ok(!has(homeView(ctx("tv"), null)), "TV: sin tarjeta");
    assert.ok(!has(homeView(ctx(), null, { section: "kind.m" })), "otra sección: sin tarjeta");
    const yes = nodes(homeView(ctx(), null)).find((n) => n.key === "home-pin-yes");
    const r = await screenEvent({ name: yes.onPressed.event, state: {} });
    assert.deepEqual(r.go, { addShortcut: true });
    assert.equal(store.get("pinAsked"), "1");
    assert.ok(!has(homeView(ctx(), null)), "ya respondida: no vuelve");
  } finally { globalThis.__realPin = false; }
});
