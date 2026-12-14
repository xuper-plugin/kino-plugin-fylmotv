// famili: the live channels of fylmotv -> live-tv.json.gz, live-radio.json.gz and live-preview.json.gz (release `live`).
// Reads routes.db (FYLMOTV's reversed live database), gives the public8934 channels their iptv-org logo (fylmo.app's are down)
// and PROBES every channel with the plugin's own resolvers (src/live/*.js over a Node kino.fetch) plus the stream they return,
// so the dead ones are not published. The preview (the home rows) puts football first.
//   node --experimental-sqlite scripts/gen-live.mjs <routes.db> <outDir> [--limit N] [--no-probe]
import { DatabaseSync } from "node:sqlite";
import { gzipSync, gunzipSync } from "node:zlib";
import { writeFileSync } from "node:fs";
import { resolvePluto } from "../src/live/pluto.js";
import { resolvePublicIptv } from "../src/live/publicIptv.js";
import { resolveRadio } from "../src/live/tunein.js";

const LOGOS = "https://iptv-org.github.io/api/logos.json";
const PUBLISHED_TV = "https://github.com/xuper-plugin/kino-plugin-fylmotv/releases/download/live/live-tv.json.gz";

/**
 * The tv:direct:<url> channels scripts/m3u-to-live.mjs merges into the PUBLISHED live-tv.json.gz (they are not in routes.db):
 * carried over as they are, with their categories' titles. Not probed: thousands of streams from one IPTV server, a probe
 * storm could get its token blocked. Throws when the published file cannot be read, so a run never publishes without them.
 */
async function publishedDirect() {
  const r = await fetch(PUBLISHED_TV, { signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`published live-tv.json.gz: HTTP ${r.status}`);
  const j = JSON.parse(gunzipSync(Buffer.from(await r.arrayBuffer())).toString("utf8"));
  const channels = (j.channels || []).filter((c) => String(c.ref).startsWith("tv:direct:"));
  const titles = new Map((j.categories || []).map((c) => [c.id, String(c.title).replace(/^TV · /, "")]));
  return { channels, titles };
}
const PREVIEW_N = 20;

export const slug = (c) => String(c ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
export function refOf(r) {
  if (r.provider !== "public8934") return `${r.kind}:${r.media_id}`;
  let raw = {}; try { raw = JSON.parse(r.raw) || {}; } catch { /* no raw */ }
  const id = String(raw.public_catalog_id || String(r.media_id).replace(/^public\d+:/, "")).replace(/^public-/, "");
  return `tv:public8934:${id}`;
}
const logoOf = (raw) => { try { const l = JSON.parse(raw).logo; return typeof l === "string" && l ? l : null; } catch { return null; } };

// ---- a kino.fetch for Node: what the resolvers use ({ ok, status, url, json(), text() }), the body capped (radio never ends) ----
async function readCapped(res, max) {
  const rd = res.body && res.body.getReader();
  if (!rd) return Buffer.alloc(0);
  const parts = []; let n = 0;
  try { for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(Buffer.from(value)); n += value.length; if (n >= max) break; } }
  finally { try { await rd.cancel(); } catch { /* closed */ } }
  return Buffer.concat(parts);
}
export async function kinoFetch(url, o = {}) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), o.timeoutMs || 8000);
  try {
    const res = await fetch(url, { method: o.method || "GET", headers: o.headers, body: o.body, signal: ctl.signal, redirect: "follow" });
    const text = (await readCapped(res, o.maxBytes || 524288)).toString("utf8");
    return { ok: res.ok, status: res.status, url: res.url, headers: Object.fromEntries(res.headers), text: async () => text, json: () => JSON.parse(text) };
  } finally { clearTimeout(timer); }
}
globalThis.kino = { fetch: kinoFetch, log() {} };

/** The next address of an HLS playlist: a master's first variant, else a media playlist's first segment; relative to `base`. */
export function playlistNext(text, base) {
  const t = String(text || "");
  if (!/^\s*#EXTM3U/.test(t)) return null;
  const line = t.split(/\r?\n/).map((l) => l.trim()).find((l) => l && !l.startsWith("#"));
  if (!line) return null;
  return { master: /#EXT-X-STREAM-INF/.test(t), next: new URL(line, base).href };
}

async function probeHls(url, headers, depth = 0) {
  const r = await kinoFetch(url, { headers, timeoutMs: 8000, maxBytes: 262144 });
  if (!r.ok) return false;
  const p = playlistNext(await r.text(), r.url || url);
  if (!p) return false;
  if (p.master) return depth < 2 && probeHls(p.next, headers, depth + 1);
  const seg = await kinoFetch(p.next, { headers: { ...(headers || {}), Range: "bytes=0-1023" }, timeoutMs: 8000, maxBytes: 2048 });
  return seg.ok;
}

/** Whether the stream a resolver gave answers: HLS down to its first segment, anything else its first bytes. */
export async function probeStream(s) {
  try {
    if (/\.m3u8(\?|$)/i.test(s.url) || /mpegurl/i.test(s.mime || "")) return await probeHls(s.url, s.headers);
    const r = await kinoFetch(s.url, { headers: s.headers, timeoutMs: 8000, maxBytes: 4096 });
    return r.ok && (await r.text()).length > 0;
  } catch (e) {
    // shortcut: an old Shoutcast answers "ICY 200 OK", which Node's HTTP parser refuses but the player plays: given as alive
    return /HPE_|ICY|invalid status|Parse Error/i.test(String((e && e.cause && (e.cause.code || e.cause.message)) || (e && e.message) || ""));
  }
}

/** The plugin's own resolve of a live ref (plugin.js resolveLiveRef). */
async function resolveRef(ref) {
  if (ref.startsWith("radio:")) return resolveRadio(ref.slice(6));
  if (ref.startsWith("tv:pluto:")) return resolvePluto(ref.slice(3), null);
  if (ref.startsWith("tv:public8934:")) return resolvePublicIptv(ref);
  return null;
}
const within = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r(false), ms))]);
const alive = (ch) => within((async () => { const s = await resolveRef(ch.ref); return !!(s && s.url) && probeStream(s); })().catch(() => false), 40000);

async function pool(items, n, fn, label) {
  const out = new Array(items.length); let next = 0, done = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    for (;;) { const i = next++; if (i >= items.length) return; out[i] = await fn(items[i]); if (++done % 1000 === 0) console.log(`${label}: ${done}/${items.length}`); }
  }));
  return out;
}

const HISPANO = new Set(["Argentina", "Bolivia", "Chile", "Colombia", "Costa Rica", "Cuba", "Ecuador", "El Salvador", "España", "Guatemala", "Honduras", "México", "Nicaragua", "Panamá", "Paraguay", "Perú", "Puerto Rico", "República Dominicana", "Uruguay", "Venezuela", "Estados Unidos"]);
const FUTBOL = /f[uú]tbol|gol\b|golazo|win sport|directv sport|dsports|dazn|laliga|la liga|liga|tudn|tyc|bein|espn|fox sport|caracol|tnt sport|movistar|claro sport|afizzionados|tigo sport|sky f|futv|gol tv|golperu|fanatiz/i;
const NOT_FUTBOL = /golf|cricket|wwe|ufc|nba|tennis|tenis|motor|rugby|nascar|fishing|poker|billar|surf|wrestl|boxe|outdoor|hunt/i;
/** The home rows: football channels first (then Spanish-speaking countries), and the first radios; only with a logo. */
export function pickPreview(tv, radio, n = PREVIEW_N) {
  const score = (c) => (FUTBOL.test(c.name) ? 4 : 0) - (NOT_FUTBOL.test(c.name) ? 3 : 0) + (HISPANO.has(c.country) ? 1 : 0);
  const sports = tv.filter((c) => c.cat === "deportes" && c.logo).map((c, i) => ({ c, i, s: score(c) }));
  sports.sort((a, b) => b.s - a.s || a.i - b.i);
  return { tv: sports.slice(0, n).map((x) => x.c), radio: radio.filter((c) => c.logo).slice(0, n) };
}

export async function buildLive(dbPath, { limit = 0, probe = true } = {}) {
  const db = new DatabaseSync(dbPath, { readOnly: true });
  let rows;
  try {
    rows = db.prepare(`SELECT kind, name, country, category, rank, raw, media_id, provider FROM media
      WHERE (kind='radio' AND provider='base') OR (kind='tv' AND provider IN ('pluto','public8934')) ORDER BY rank, media_id`).all();
  } finally { db.close(); }
  if (limit) rows = [...rows.filter((r) => r.kind === "tv").slice(0, limit), ...rows.filter((r) => r.kind === "radio").slice(0, limit)];

  const logos = new Map();
  for (const l of await (await fetch(LOGOS)).json()) if (l.channel && (!logos.has(l.channel) || l.in_use)) logos.set(l.channel, l.url);

  const catTitle = new Map(); // "tv:deportes" -> "Deportes" (the first spelling seen)
  const channels = rows.map((r) => {
    const c = String(r.category ?? "").trim().replace(/\s+/g, " ");
    const s = slug(c);
    if (s && !catTitle.has(`${r.kind}:${s}`)) catTitle.set(`${r.kind}:${s}`, c);
    const ref = refOf(r);
    let logo = logoOf(r.raw);
    const pub = /^tv:public8934:(.+)$/.exec(ref);
    if (pub) logo = logos.get(pub[1]) || (logo && !/fylmo\.app/.test(logo) ? logo : null);
    return { ref, name: r.name, logo, cat: s || null, kind: r.kind, country: r.country ?? null };
  });

  let live = channels;
  if (probe) {
    const tv = channels.filter((c) => c.kind === "tv"), radio = channels.filter((c) => c.kind === "radio");
    const tvOk = await pool(tv, 24, alive, "tv"), radioOk = await pool(radio, 32, alive, "radio");
    live = [...tv.filter((_, i) => tvOk[i]), ...radio.filter((_, i) => radioOk[i])];
    console.log(`probe: tv ${live.filter((c) => c.kind === "tv").length}/${tv.length} alive, radio ${live.filter((c) => c.kind === "radio").length}/${radio.length} alive`);
  }
  const direct = await publishedDirect();
  for (const c of direct.channels) if (c.cat && !catTitle.has(`tv:${c.cat}`)) catTitle.set(`tv:${c.cat}`, direct.titles.get(`tv-${c.cat}`) || c.cat);
  live = [...live, ...direct.channels.map((c) => ({ ...c, kind: "tv" }))];
  console.log(`tv:direct conservados: ${direct.channels.length}`);

  const at = Date.now(), label = { tv: "TV", radio: "Radio" }, files = {};
  const byKind = (k) => live.filter((c) => c.kind === k).map(({ kind, ...c }) => c);
  for (const k of ["tv", "radio"]) {
    const ch = byKind(k);
    const cats = [...new Set(ch.map((c) => c.cat).filter(Boolean))].map((s) => ({ id: `${k}-${s}`, title: `${label[k]} · ${catTitle.get(`${k}:${s}`)}` }))
      .sort((a, b) => a.title.localeCompare(b.title, "es"));
    files[`live-${k}.json.gz`] = { v: 1, at, kind: k, categories: cats, channels: ch };
  }
  files["live-preview.json.gz"] = { v: 1, at, ...pickPreview(byKind("tv"), byKind("radio")) };
  return files;
}

if (process.argv[1] && process.argv[1].endsWith("gen-live.mjs")) {
  const args = process.argv.slice(2);
  const [dbPath, outDir] = args.filter((a) => !a.startsWith("--") && !/^\d+$/.test(a));
  const li = args.indexOf("--limit");
  if (!dbPath || !outDir) { console.error("usage: node --experimental-sqlite scripts/gen-live.mjs <routes.db> <outDir> [--limit N] [--no-probe]"); process.exit(2); }
  const t0 = Date.now();
  const files = await buildLive(dbPath, { limit: li >= 0 ? Number(args[li + 1]) : 0, probe: !args.includes("--no-probe") });
  for (const [name, doc] of Object.entries(files)) {
    const body = gzipSync(JSON.stringify(doc));
    writeFileSync(`${outDir}/${name}`, body);
    console.log(`${name}: ${doc.channels ? doc.channels.length + " canales, " + doc.categories.length + " categorías" : `preview tv ${doc.tv.length} radio ${doc.radio.length}`}, ${body.length} B`);
  }
  console.log(`listo en ${Math.round((Date.now() - t0) / 1000)} s`);
}
