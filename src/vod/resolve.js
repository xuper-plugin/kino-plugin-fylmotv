import { parseRef } from "../ref.js";
import { SOURCES } from "./sources/index.js";

const CONCURRENCY = 6;
const DEADLINE_MS = 15000; // Kino gives resolve() 20 s without a browser
const EARLY_STOP = 3;      // good streams that make us stop waiting for more fast sources
const GRACE_MS = 3000;     // once the first stream is in, wait at most this long for more (like latino's EARLY)
const MAX_ALTS = 5;

// Quality hint from label/url ("1080p", "4K"); 0 = no signal (then arrival order is kept).
function quality(s) {
  const t = `${s.label || ""} ${s.url}`;
  const m = /(\d{3,4})\s*p\b/i.exec(t);
  if (m) return +m[1];
  return /\b(4k|uhd)\b/i.test(t) ? 2160 : 0;
}
const isHls = (s) => /\.m3u8(\?|$)/i.test(s.url) || /mpegurl/i.test(s.mime || "");

// Higher quality first, then HLS; Array.sort is stable so ties keep arrival order.
function rank(streams) {
  return [...streams].sort((a, b) => quality(b) - quality(a) || isHls(b) - isHls(a));
}

// Does the stream answer? HLS must start with #EXTM3U; anything else must give 200/206 on a 2-byte Range. Never throws.
async function playable(s) {
  try {
    if (isHls(s)) {
      const r = await kino.fetch(s.url, { headers: s.headers, timeoutMs: 6000, maxBytes: 2048 });
      if (r.error === "too_large") return true;
      return !!r.ok && /^\s*#EXTM3U/.test(await r.text());
    }
    const r = await kino.fetch(s.url, { method: "GET", headers: { ...s.headers, Range: "bytes=0-1" }, timeoutMs: 6000, maxBytes: 2 });
    return !!r.ok;
  } catch (e) {
    return /too_large/.test(String(e && (e.message || e))) && isHls(s);
  }
}

async function run(src, parsed) {
  const t = Date.now();
  let s = null;
  try { s = await src.resolve(parsed); } catch { /* a failing source is just a miss */ }
  const ok = !!(s && s.url);
  if (typeof kino !== "undefined") kino.log?.(`vod ${src.id || "?"} ${ok ? "ok" : "-"} ${Date.now() - t} ms`);
  return ok ? s : null;
}

// Fast sources in parallel (pool of `concurrency`), stops at `earlyStop` streams, all done, or deadline.
// QuickJS (Kino) has no setTimeout: the deadline is a kino.sleep watchdog in short steps.
function collectFast(list, parsed, { concurrency, deadlineMs, earlyStop, graceMs }) {
  return new Promise((done) => {
    const got = [];
    let next = 0, active = 0, finished = false;
    const finish = () => { if (!finished) { finished = true; done(got); } };
    let end = Date.now() + deadlineMs;
    if (typeof kino !== "undefined" && typeof kino.sleep === "function") {
      (async () => { while (!finished && Date.now() < end) await kino.sleep(Math.min(250, end - Date.now())); finish(); })().catch(finish);
    }
    const pump = () => {
      if (finished) return;
      if (got.length >= earlyStop || (next >= list.length && active === 0)) return finish();
      while (active < concurrency && next < list.length) {
        const src = list[next++];
        active++;
        run(src, parsed).then((s) => {
          if (s && !finished && got.push(s) === 1) end = Math.min(end, Date.now() + graceMs); // first in: short grace
          active--; pump();
        });
      }
    };
    pump();
  });
}

// Kino answers resolve() only once every pending async call of the plugin has settled, so a source we stopped waiting
// for still holds the answer (embed69: +23 s on a phone). After the pick the gate is shut: these calls reject at once,
// the abandoned sources die at their next step, and the gate reopens when the calls already in flight have settled.
const GATED = [[null, "fetch"], [null, "tmdb"], [null, "sleep"], ["browser", "capture"], ["plugins", "call"]];
const gate = { closed: false, pending: 0, sleep: null };

function armGate() {
  gate.closed = false;
  if (typeof kino === "undefined" || !kino) return;
  for (const [ns, fn] of GATED) {
    const obj = ns ? kino[ns] : kino;
    const real = obj && obj[fn];
    if (typeof real !== "function" || real.gated) continue;
    if (fn === "sleep") gate.sleep = real;
    const wrapped = function (...a) {
      if (gate.closed) return Promise.reject(new Error("vod: abandoned"));
      gate.pending++;
      let p;
      try { p = Promise.resolve(real.apply(obj, a)); } catch (e) { gate.pending--; throw e; }
      return p.finally(() => { gate.pending--; });
    };
    wrapped.gated = true;
    try { obj[fn] = wrapped; } catch { /* a read-only host object: no gate, only slower */ }
  }
}

async function drainGate() {
  gate.closed = true;
  try { while (gate.pending > 0 && gate.sleep) await gate.sleep(50); } finally { gate.closed = false; }
}

/** ref (m:<tmdb> | e:<tmdb>:<s>:<e>) -> best stream with the rest as alternatives, or null. Never throws. */
export async function resolveVod(ref, sources = SOURCES, opts = {}) {
  armGate();
  try { return await pickVod(ref, sources, opts); } finally { await drainGate(); }
}

async function pickVod(ref, sources, opts) {
  const r = parseRef(ref);
  if (!r || (r.kind !== "m" && r.kind !== "e")) return null;
  const parsed = r.kind === "m"
    ? { kind: "movie", id: r.id }
    : { kind: "episode", id: r.id, season: r.season, episode: r.episode };
  const usable = sources.filter((s) => s.kinds.includes(parsed.kind));
  let streams = await collectFast(usable.filter((s) => !s.slow), parsed, {
    concurrency: opts.concurrency ?? CONCURRENCY,
    deadlineMs: opts.deadlineMs ?? DEADLINE_MS,
    earlyStop: opts.earlyStop ?? EARLY_STOP,
    graceMs: opts.graceMs ?? GRACE_MS,
  });
  if (!streams.length) {
    for (const src of usable.filter((s) => s.slow)) { // expensive: one at a time, first hit wins
      const s = await run(src, parsed);
      if (s) { streams = [s]; break; }
    }
  }
  if (!streams.length) return null;
  const [best, ...rest] = rank(streams);
  const seen = new Set([best.url]);
  const alts = [...(best.alternatives || []), ...rest.flatMap((s) => [s, ...(s.alternatives || [])])]
    .filter((a) => a && a.url && !seen.has(a.url) && seen.add(a.url))
    .slice(0, MAX_ALTS);
  const all = [best, ...alts];
  if (opts.verify === false) return { ...best, alternatives: alts };
  // Verify the top candidates in order, capped (attempts + wall clock) so resolve() stays well under Kino's 20 s.
  const until = Date.now() + (opts.verifyMs ?? 8000);
  let pick = null, tried = 0;
  for (const c of all) {
    if (Date.now() >= until || tried >= (opts.verifyMax ?? 4)) break;
    tried++;
    if (await playable(c)) { pick = c; break; }
  }
  if (!pick) { kino.log?.("vod: ningún stream verificó, se devuelve el primero sin verificar"); pick = best; }
  return { ...pick, alternatives: all.filter((c) => c !== pick) }; // alternatives are NOT verified
}
