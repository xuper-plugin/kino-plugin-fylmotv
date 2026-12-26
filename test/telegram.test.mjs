// The Telegram welcome and floating button (src/telegram.js, golden copy in _standard/src/std) behind the owner's switch, around
// MegaVideo's own welcome: the paywall goes first; the Telegram welcome waits for a later opening over the drawn home.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { createKino } from "../sdk/kino-shim.mjs";
import { checkScreenTree, checkScreenAnswer } from "../sdk/screen.mjs";
import { resetHome } from "../src/data/home.js";
import { key, release } from "./helpers.mjs";
import { screen, screenEvent } from "../src/plugin.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(readFileSync(join(root, "kino-plugin.json"), "utf8"));
const RESOLVER = "xuper-plugin/kino-plugin-kino-resolver";
const installed = { [RESOLVER]: true };
const main = { name: "main", params: {} };
const CONFIG = "https://raw.githubusercontent.com/xuper-plugin/kino-assets/main/config.json";
const TG = "https://t.me/Kinoapptv";
const ON = { enabled: true, welcome: true, button: true, welcomeVersion: 1, url: TG,
  imageTv: "https://raw.githubusercontent.com/xuper-plugin/kino-assets/main/telegram/welcome-tv.jpg",
  imagePhone: "https://raw.githubusercontent.com/xuper-plugin/kino-assets/main/telegram/welcome-phone.jpg", exclude: [] };
const PRE = [["https://voe.test/e/", "voe.test", null]];
const movie = (n) => ({ i: String(n), k: "m", tm: 900000 + n, t: `Peli ${n}`, y: 2000, g: [15], p: [0, `${n}.jpg`], s: [[0, `m${n}`, "L8"]] });
const TITLES = Array.from({ length: 6 }, (_, n) => movie(n + 1));

let dir;
test.before(() => { dir = mkdtempSync(join(tmpdir(), "fy-tg-")); globalThis.__realSupporter = true; });
test.after(() => { delete globalThis.__realSupporter; delete globalThis.kino; rmSync(dir, { recursive: true, force: true }); });

/** A kino with the catalog published and the switch at [telegram] (null: config.json fails). */
function fresh(telegram = ON) {
  resetHome();
  const rel = release();
  const part = rel.put("base-1-part-00.json.gz.enc", { v: 1, type: "base", base: 1, part: 0, parts: 1, seq: 5, pre: PRE, img: ["https://img.test/p/"], titles: TITLES }, { titles: TITLES.length });
  rel.setIndex({ schema: 1, cipher: "aes-256-gcm", head: 5, at: "2026-12-01T00:00:00Z", base: { id: 1, seq: 5, parts: [part] }, chunks: [], oldest: 5 });
  const fetchImpl = async (url, o) => String(url) === CONFIG
    ? (telegram ? new Response(JSON.stringify({ telegram }), { status: 200 }) : new Response("no", { status: 503 }))
    : rel.fetchImpl(url, o);
  const { kino } = createKino(manifest, { fetchImpl, storageFile: join(dir, `s-${randomBytes(4).toString("hex")}.json`) });
  globalThis.kino = { ...kino, secret: () => key };
  return globalThis.kino;
}
const ev = (name, state = {}, device = "phone") => screenEvent({ name, state, route: main, device, installed });
const opensWelcome = (a) => !!(a && a.state && a.state.tg && a.state.tg.welcome === true);
const isWelcome = (t) => !!t && !!t.body && t.body.key === "tgWelcome";
const TITLE = "Vas a salir al grupo de Telegram oficial de Kino";
const evArg = (name, state, arg, device = "phone") => screenEvent({ name, state, arg, route: main, device, installed });
const nodes = (t, out = []) => {
  if (Array.isArray(t)) { for (const x of t) nodes(x, out); return out; }
  if (!t || typeof t !== "object") return out;
  if (typeof t.type === "string") out.push(t);
  for (const v of Object.values(t)) if (v && typeof v === "object") nodes(v, out);
  return out;
};
/** The opening until the catalog is drawable (the gate's ticks), the last state. */
async function toHome(state) {
  for (let n = 0; n < 200 && state.syncing; n++) state = { ...state, ...(await ev("syncTick", state)).state };
  return state;
}

test("the paywall goes first: no switch read, no welcome, no button over it", async () => {
  fresh();
  const a = await ev("open");
  assert.ok(!opensWelcome(a));
  assert.equal(a.state.tg, undefined);
  const tree = await screen({ state: a.state, device: "phone", installed, route: main });
  assert.match(JSON.stringify(tree), /"pwEnter"/);
  assert.ok(!nodes(tree).some((n) => n.type === "FloatingActionButton" || n.key === "tgWelcome"));
});

test("Ingresar never shows the Telegram welcome; the next opening over the drawn home does, in place of the home, until Continuar; the button stays", async () => {
  const k = fresh();
  const entered = await ev("pwEnter");
  assert.ok(!opensWelcome(entered), "not in the opening that passed the paywall");
  assert.equal(k.storage.get("tgSeen"), null);
  const state = await toHome(entered.state);
  const later = await ev("open", state);
  assert.ok(opensWelcome(later), "a later opening shows it");
  assert.equal(later.ui, undefined, "no pop-up");
  assert.equal(k.storage.get("tgSeen"), null, "the open does not mark it");
  const st = { ...state, ...later.state };
  const welcome = await screen({ state: st, device: "phone", installed, route: main });
  assert.ok(isWelcome(welcome), "the home IS the welcome while due");
  assert.equal(welcome.floatingActionButton, undefined);
  assert.deepEqual(checkScreenTree(JSON.parse(JSON.stringify(welcome)), "es", undefined, { apiVersion: manifest.apiVersion }).dropped, []);
  const closed = await evArg("tgJoin", st, "close");
  assert.equal(closed.state.tg.welcome, false);
  assert.ok(k.storage.get("tgSeen"), "seen on Continuar");
  const after = { ...st, ...closed.state };
  const home = await screen({ state: after, device: "phone", installed, route: main });
  assert.ok(!isWelcome(home));
  assert.equal(home.floatingActionButton.key, "tgFab");
  assert.deepEqual(home.floatingActionButton.onPressed, { go: { url: { href: TG, title: TITLE } } });
  assert.deepEqual(checkScreenTree(JSON.parse(JSON.stringify(home)), "es", undefined, { apiVersion: manifest.apiVersion }).dropped, []);
  assert.ok(!opensWelcome(await ev("open", state)), "never again");
  const j = await evArg("tgJoin", after, "join");
  assert.deepEqual(j.go, { url: { href: TG, title: TITLE } });
  assert.deepEqual(checkScreenAnswer(JSON.parse(JSON.stringify(j)), "es", {}).dropped, []);
});

test("TV: the welcome is the home (16:9 picture, Continuar focused), then the home, with no FAB", async () => {
  fresh();
  const state = await toHome((await ev("pwEnter", {}, "tv")).state);
  const later = await ev("open", state, "tv");
  const st = { ...state, ...later.state };
  const welcome = await screen({ state: st, device: "tv", installed, route: main });
  assert.ok(isWelcome(welcome));
  assert.equal(nodes(welcome).find((n) => n.type === "Image").aspect, "16:9");
  assert.equal(nodes(welcome).find((n) => n.key === "tgClose").autofocus, true);
  assert.deepEqual(checkScreenTree(JSON.parse(JSON.stringify(welcome)), "es", undefined, { apiVersion: manifest.apiVersion }).dropped, []);
  const closed = await evArg("tgJoin", st, "close", "tv");
  const home = await screen({ state: { ...st, ...closed.state }, device: "tv", installed, route: main });
  assert.equal(home.floatingActionButton, undefined, "no floating button on a TV");
  assert.deepEqual(checkScreenTree(JSON.parse(JSON.stringify(home)), "es", undefined, { apiVersion: manifest.apiVersion }).dropped, []);
});

test("switch off or config never read: no welcome and no button; settings and Explorar never get them", async () => {
  for (const telegram of [{ ...ON, enabled: false }, null]) {
    fresh(telegram);
    const state = await toHome((await ev("pwEnter")).state);
    const later = await ev("open", state);
    assert.ok(!opensWelcome(later));
    assert.equal(later.state.tg, null);
    const home = await screen({ state: { ...state, ...later.state }, device: "phone", installed, route: main });
    assert.ok(!nodes(home).some((n) => n.type === "FloatingActionButton" || n.key === "tgWelcome"));
  }
  fresh();
  const state = await toHome((await ev("pwEnter")).state);
  const tg = (await ev("open", state)).state.tg;
  for (const route of [{ name: "settings", params: {} }, { name: "explore", params: {} }]) {
    const t = await screen({ state: { ...state, tg }, device: "phone", installed, route });
    assert.ok(!nodes(t).some((n) => n.type === "FloatingActionButton" || n.key === "tgWelcome"), route.name);
  }
});

test("a later opening shows the welcome even while the catalog is still syncing (round 3: it is only drawn with the home)", async () => {
  fresh();
  const entered = await ev("pwEnter");
  const later = await ev("open", entered.state);
  assert.equal(later.state.syncing, true, "the catalog is still syncing");
  assert.ok(opensWelcome(later), "allowed as soon as the paywall is passed");
  assert.equal(later.ui, undefined, "no pop-up");
});
