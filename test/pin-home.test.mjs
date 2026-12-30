import test from "node:test";
import assert from "node:assert/strict";
import { homeView } from "../src/ui/home.js";
import { screenEvent } from "../src/plugin.js";

const store = new Map();
const nodes = (n, out = []) => { if (n && typeof n === "object") { if (n.type) out.push(n); for (const v of Object.values(n)) if (Array.isArray(v)) v.forEach((c) => nodes(c, out)); else if (v && typeof v === "object") nodes(v, out); } return out; };
const ctx = (device = "phone", state = {}) => ({ device, state: { worldsTried: true, ...state }, caps: ["immersive"], insets: { top: 24, bottom: 24, left: 0, right: 0 } });
const data = { at: 1, seenAt: 0, hidden: 0, genre: {}, fresh: [], rows: [] };

test("Inicio: tarjeta 'agrega FYLMOTV a tu pantalla de inicio' una vez, solo en el teléfono y solo en Inicio", async () => {
  globalThis.__realPin = true;
  try {
    globalThis.kino = { storage: { get: (k) => store.get(k) ?? null, set: (k, v) => store.set(k, v), remove: (k) => store.delete(k) } };
    const has = (t) => nodes(t).some((n) => n.key === "home-pin");
    assert.ok(has(homeView(ctx(), data)), "teléfono, Inicio: la tarjeta");
    assert.ok(!has(homeView(ctx(), null)), "sin datos (carga pendiente): sin tarjeta");
    assert.ok(!has(homeView(ctx("phone", { homeLoad: true }), data)), "homeTick pendiente: sin tarjeta");
    assert.ok(!has(homeView(ctx("phone", { homeLogo: true }), data)), "logos pendientes: sin tarjeta");
    assert.ok(!has(homeView(ctx("tv"), data)), "TV: sin tarjeta");
    assert.ok(!has(homeView(ctx(), data, { section: "kind.m" })), "otra sección: sin tarjeta");
    const yes = nodes(homeView(ctx(), data)).find((n) => n.key === "home-pin-yes");
    const r = await screenEvent({ name: yes.onPressed.event, state: {} });
    assert.deepEqual(r.go, { addShortcut: true });
    assert.equal(store.get("pinAsked"), "1");
    assert.deepEqual(r.state, { pinDone: 1 });
    assert.ok(!has(homeView(ctx(), data)), "ya respondida: no vuelve");
  } finally { globalThis.__realPin = false; }
});
