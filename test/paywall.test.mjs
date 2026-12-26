// The welcome: a voluntary invitation to support; "Ingresar" lets the person in with no payment and no network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createKino } from "../sdk/kino-shim.mjs";
import { checkScreenTree, countNodes } from "../sdk/screen.mjs";
import { home, search, resolve, screen, screenEvent, widget } from "../src/plugin.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(readFileSync(join(root, "kino-plugin.json"), "utf8"));
let dir, n = 0;
test.before(() => { dir = mkdtempSync(join(tmpdir(), "mv-pay-")); globalThis.__realSupporter = true; });
test.after(() => { delete globalThis.__realSupporter; delete globalThis.kino; rmSync(dir, { recursive: true, force: true }); });

function setup(lang) {
  const calls = [];
  const fetchImpl = async (url) => { calls.push(String(url)); return new Response("no", { status: 404 }); };
  const { kino } = createKino(manifest, { ...(lang ? { lang } : {}), fetchImpl, storageFile: join(dir, `s${n++}.json`), callFunction: "screenEvent" });
  globalThis.kino = kino;
  return { kino, calls };
}

test("the manifest no longer asks for the Telegram identity nor the flow host", () => {
  assert.ok(!manifest.capabilities.includes("identity"));
  assert.ok(!manifest.hosts.includes("flow.xkplugins.site"));
  assert.equal(manifest.version, "1.5.0");
});

test("Ingresar lets the person in at once, with no payment and no request", async () => {
  const { kino, calls } = setup();
  await screenEvent({ name: "pwEnter", state: {} });
  assert.ok(JSON.parse(kino.storage.get("supporter")).at > 0);
  assert.ok(!calls.some((u) => u.includes("flow.xkplugins.site")));
  assert.doesNotMatch(JSON.stringify(await screen({ state: {}, device: "phone" })), /"pwEnter"/, "the welcome is gone");
});

test("before Ingresar: home and search are empty, resolve points to the screen, the widget is untouched", async () => {
  setup();
  assert.deepEqual(await home(), []);
  assert.deepEqual(await search("peli"), []);
  await resolve("nope").catch((e) => assert.notEqual(e.code, "permission_denied"));
  assert.ok(await widget());
});

const INSETS = { top: 24, bottom: 48, left: 0, right: 0 };
const size = (widthClass, heightClass, orientation = "portrait") => ({ widthClass, heightClass, orientation });
const SHAPES = {
  "compact 360x640": { device: "phone", caps: ["immersive"], insets: INSETS, size: size("compact", "medium") },
  "old Kino": { device: "phone" },
  landscape: { device: "phone", caps: ["immersive"], insets: INSETS, size: size("medium", "compact", "landscape") },
  tablet: { device: "phone", caps: ["immersive"], insets: INSETS, size: size("expanded", "expanded", "landscape") },
  tv: { device: "tv", size: size("expanded", "medium", "landscape") },
  "tv immersive": { device: "tv", caps: ["immersive"], size: size("expanded", "medium", "landscape") },
};
const nodes = (t, out = []) => {
  if (!t || typeof t !== "object") return out;
  if (typeof t.type === "string") out.push(t);
  for (const v of Object.values(t)) nodes(v, out);
  return out;
};
const depth = (t) => (t && typeof t === "object" ? (typeof t.type === "string" ? 1 : 0) + Math.max(0, ...Object.values(t).map(depth)) : 0);

test("the welcome is valid for Kino, with nothing dropped, in every device shape and both languages", async () => {
  for (const lang of ["es", "en"]) for (const [name, shape] of Object.entries(SHAPES)) {
    setup(lang);
    const tree = await screen({ ...shape, lang, state: {} });
    const r = checkScreenTree(tree, lang, undefined, { apiVersion: 35 });
    assert.deepEqual(r.dropped, [], name);
    assert.ok(countNodes(r.tree) <= 60 && depth(tree) <= 10, `${name}: ${countNodes(r.tree)} nodes, depth ${depth(tree)}`);
    if (lang === "es" && /^(compact|tv imm)/.test(name)) console.log(`welcome ${name}: ${countNodes(r.tree)} nodes, depth ${depth(tree)}`);
    const all = nodes(tree);
    const keys = all.map((n) => n.key).filter(Boolean);
    assert.equal(new Set(keys).size, keys.length, name);
    for (const n of all.filter((x) => x.type === "Image")) assert.ok((n.aspect || n.h) && !n.onTap && !n.onPressed, `${name}: ${n.key}`);
    const tv = shape.device === "tv";
    const taps = all.filter((n) => n.onTap);
    assert.deepEqual(taps.map((n) => n.onTap), tv ? ["pwEnter"] : ["pwKofi", "pwCafecito", "pwEnter"], name);
    for (const n of taps) assert.ok(["Stack", "Row"].includes(n.type) && n.radius && n.key, name);
    assert.deepEqual(all.filter((n) => n.autofocus).map((n) => n.key), tv ? ["pwEnter"] : [], name);
    const codes = all.filter((n) => n.type === "QrImage");
    assert.deepEqual(codes.map((n) => n.value), tv ? ["https://ko-fi.com/xuperplugins", "https://cafecito.app/xuperpluginx"] : [], name);
    for (const n of codes) assert.ok(n.positioned.width >= 184 && n.positioned.height >= 184, name);
    const said = all.flatMap((n) => [n.text, n.textEn, n.alt, n.altEn, n.labelText, n.labelTextEn]).filter(Boolean).join(" ");
    assert.doesNotMatch(said, /cuota|alquil|cobr|\bpag[ao]|suscri|\brent|\bfee\b|\bpay|subscri/i);
    assert.match(said, /voluntario, desde 1 dólar/);
    assert.match(said, /voluntary, from 1 dollar/);
    assert.match(said, /Todos los mundos,\s+sin visa/);
    assert.match(said, /Every world,\s+no visa/);
    assert.match(said, /Empezar el viaje/);
    assert.match(said, /Start the trip/);
    // a phone on its side draws the words alone
    assert.equal(all.some((n) => n.key === "pwPass"), name !== "landscape", name);
    assert.equal(!!tree.immersive, !!shape.caps, name);
    assert.equal(!!tree.appBar, !tv && !shape.caps, name);
  }
});

test("the support buttons open Ko-fi or Cafecito and change nothing else", async () => {
  const { kino } = setup();
  assert.deepEqual(await screenEvent({ name: "pwKofi", state: {} }), { go: { url: { href: "https://ko-fi.com/xuperplugins", title: "FYLMOTV" } } });
  assert.equal((await screenEvent({ name: "pwCafecito", state: {} })).go.url.href, "https://cafecito.app/xuperpluginx");
  assert.equal(kino.storage.get("supporter"), null);
});

test("the welcome opens with the focus on Ingresar (not on the Close of the bar)", async () => {
  setup();
  const ans = await screenEvent({ name: "open", state: {} });
  assert.equal(ans.focus, "pwEnter");
});
