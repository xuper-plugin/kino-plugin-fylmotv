import { abort } from "../abort.js";
// Mapple. Reversed from FYLMOTV's classes r02/p02/q02/o02 (SITE is hardcoded; the app reads it from config extras.mapple).
//   1. GET <base>/ (cookies)  2. POST /api/ui/session -> token  3. POST /api/media-session {mediaId,mediaType,tv_slug,requestToken}
//      -> {success,token} or {requiresPow,pow:{challenge,difficulty,challengeId}}: find nonce with SHA-256(challenge+nonce) having
//      >= difficulty leading zero bits, re-POST with pow:{challengeId,nonce}.
//   4. per source: POST /api/encrypt {data:{mediaId,mediaType,tv_slug,source},endpoint:"stream-encrypted",requestToken} -> {url};
//      GET <base><url>&requestToken=&token= -> {success,data:{stream_url}}.
// shortcut: FYLMOTV only keeps streams whose probed height is >= 1080 (d24.S); we only check the stream answers.
const SITE = "https://mapple.fun";
const UA = "Mozilla/5.0 (Linux; Android 10) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const SOURCES = ["mapple", "s25", "s10", "s2", "s28", "s19", "s12", "s4", "s6", "s7", "s8"];

export const id = "mapple";
export const name = "Mapple";
export const kinds = ["movie", "episode"];

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);
const rotr = (x, n) => (x >>> n) | (x << (32 - n));

// Sync SHA-256 of an ASCII string (challenge + nonce are ASCII); returns the 8 state words.
export function sha256Words(str) {
  const n = str.length;
  const blocks = ((n + 9 + 63) >> 6) << 4;
  const m = new Uint32Array(blocks);
  for (let i = 0; i < n; i++) m[i >> 2] |= str.charCodeAt(i) << (24 - 8 * (i & 3));
  m[n >> 2] |= 0x80 << (24 - 8 * (n & 3));
  m[blocks - 1] = n * 8;
  const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const w = new Uint32Array(64);
  for (let b = 0; b < blocks; b += 16) {
    for (let i = 0; i < 16; i++) w[i] = m[b + i];
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let [a, bb, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = (hh + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & bb) ^ (a & c) ^ (bb & c))) | 0;
      hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = bb; bb = a; a = (t1 + t2) | 0;
    }
    h[0] += a; h[1] += bb; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += hh;
  }
  return h;
}

function leadingZeroBits(words) {
  let bits = 0;
  for (const w of words) {
    if (w === 0) { bits += 32; continue; }
    return bits + Math.clz32(w);
  }
  return bits;
}

function solvePowJs(challenge, difficulty) {
  for (let i = 0; i < 20000000; i++) if (leadingZeroBits(sha256Words(challenge + i)) >= difficulty) return String(i);
  return null;
}

const hexZeroBits = (hex) => {
  let bits = 0;
  for (let i = 0; i < hex.length; i++) {
    const d = parseInt(hex[i], 16);
    if (d) return bits + Math.clz32(d) - 28;
    bits += 4;
  }
  return bits;
};

// Native PoW (Kino 0.9.95 sha256-ctr): block j = SHA-256(challenge || String(k) || "000" || chr(0x20 + j)), 95 printable
// nonces per call. The pure-JS loop blocks QuickJS for ~45 s on a phone; mapple accepts any printable nonce.
export function solvePow(challenge, difficulty) {
  const c = typeof kino !== "undefined" && kino.crypto;
  if (!c || typeof c.xor !== "function" || challenge.length < 1 || challenge.length > 64) return solvePowJs(challenge, difficulty);
  const N = 95, zeros = "00".repeat(32 * N);
  try {
    for (let k = 0; k < 200000; k++) {
      const out = c.encrypt("sha256-ctr", { key: challenge, iv: String(k), data: zeros, inputEncoding: "hex", outputEncoding: "hex", counter: { bytes: 4, start: 0x30303020 } });
      for (let j = 0; j < N; j++) if (hexZeroBits(out.slice(j * 64, j * 64 + 64)) >= difficulty) return `${k}000${String.fromCharCode(0x20 + j)}`;
    }
  } catch { return solvePowJs(challenge, difficulty); }
  return null;
}

// Set-Cookie may arrive comma-joined; split only on a comma that starts a new "name=".
function mergeCookies(jar, res) {
  const sc = res && res.headers && res.headers["set-cookie"];
  if (!sc) return;
  for (const c of String(sc).split(/,(?=\s*[^;,=\s]+=)/)) {
    const kv = c.split(";")[0];
    const i = kv.indexOf("=");
    const k = kv.slice(0, i).trim();
    if (i > 0 && k) jar[k] = kv.slice(i + 1).trim();
  }
}

const reqHeaders = (jar, referer, json) => {
  const h = { "User-Agent": UA, Accept: "*/*", Origin: SITE, Referer: referer };
  if (json) h["Content-Type"] = "application/json";
  const c = Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; ");
  if (c) h.Cookie = c;
  return h;
};

async function post(path, jar, referer, body) {
  const res = await kino.fetch(SITE + path, { method: "POST", headers: reqHeaders(jar, referer, true), body, timeoutMs: 12000, maxBytes: 65536 });
  mergeCookies(jar, res);
  return res;
}

async function session(mediaId, mediaType, tvSlug, referer) {
  const jar = {};
  try {
    const home = await kino.fetch(SITE + "/", { headers: { "User-Agent": UA, Accept: "text/html" }, timeoutMs: 12000, maxBytes: 65536 });
    mergeCookies(jar, home);
  } catch { /* the app ignores a failed home fetch */ }
  const s = await post("/api/ui/session", jar, referer, "");
  if (!s.ok || s.status < 200 || s.status >= 300) return null;
  const requestToken = (await s.json()).token;
  if (!requestToken) return null;
  const base = { mediaId, mediaType, tv_slug: tvSlug, requestToken };
  const ms = async (b) => {
    const r = await post("/api/media-session", jar, referer, JSON.stringify(b));
    try { return r.ok ? await r.json() : null; } catch { return null; }
  };
  const j = await ms(base);
  if (j && j.success && j.token) return { requestToken, token: j.token, jar };
  if (j && j.requiresPow && j.pow) {
    const nonce = solvePow(String(j.pow.challenge), j.pow.difficulty ?? 18);
    if (nonce == null) return null;
    const j2 = await ms({ ...base, pow: { challengeId: j.pow.challengeId, nonce } });
    if (j2 && j2.token) return { requestToken, token: j2.token, jar };
  }
  return null;
}

async function stream(src, mediaId, mediaType, tvSlug, referer, sess, headers) {
  try {
    const cut = () => abort.on || sess.done; // the pick was made, or mapple already answered: Kino would wait for us
    if (cut()) return null;
    const enc = await post("/api/encrypt", sess.jar, referer, JSON.stringify({ data: { mediaId, mediaType, tv_slug: tvSlug, source: src }, endpoint: "stream-encrypted", requestToken: sess.requestToken }));
    if (!enc.ok) return null;
    const path = (await enc.json()).url;
    if (!path || cut()) return null;
    const r = await kino.fetch(`${SITE}${path}&requestToken=${encodeURIComponent(sess.requestToken)}&token=${encodeURIComponent(sess.token)}`, { headers: reqHeaders(sess.jar, referer, false), timeoutMs: 12000, maxBytes: 65536 });
    if (!r.ok) return null;
    const j = await r.json();
    const url = j && j.data && j.data.stream_url;
    if (!j.success || typeof url !== "string" || !url.startsWith("http") || url.includes("playback-unavailable") || cut()) return null;
    const probe = await kino.fetch(url, { headers, timeoutMs: 12000, maxBytes: 4096 });
    return probe.ok ? url : null;
  } catch { return null; }
}

// Each sub-server answers in ~5-10 s: keep what arrives up to graceMs after the first hit instead of waiting for all.
// Without kino.sleep (tests) it waits for all. `promises` never reject.
function firstPlus(promises, graceMs) {
  return new Promise((done) => {
    const got = [];
    let left = promises.length, fin = false;
    const finish = () => { if (!fin) { fin = true; done(got); } };
    if (!left) return finish();
    for (const p of promises) p.then((u) => {
      if (u) { got.push(u); if (got.length === 1 && typeof kino.sleep === "function") kino.sleep(graceMs).then(finish, finish); }
      if (--left === 0) finish();
    });
  });
}

export async function resolve(p) {
  try {
    if (!p || !kinds.includes(p.kind)) return null;
    const movie = p.kind === "movie";
    const mediaId = Number(p.id);
    const mediaType = movie ? "movie" : "tv";
    const tvSlug = movie ? "" : `${p.season}-${p.episode}`;
    const referer = movie ? `${SITE}/movie/${p.id}` : `${SITE}/tv/${p.id}/${p.season}/${p.episode}`;
    const sess = await session(mediaId, mediaType, tvSlug, referer);
    if (!sess) return null;
    const headers = { Referer: SITE + "/", Origin: SITE, "User-Agent": UA };
    const urls = await firstPlus(SOURCES.map((s) => stream(s, mediaId, mediaType, tvSlug, referer, sess, headers)), 2000);
    sess.done = true;
    const uniq = [...new Set(urls.filter(Boolean))];
    if (!uniq.length) return null;
    const item = (url) => ({ url, label: name, headers, ...(/m3u8|master/i.test(url) ? { mime: "application/x-mpegURL" } : {}) });
    const [first, ...rest] = uniq;
    return { ...item(first), ...(rest.length ? { alternatives: rest.map(item) } : {}) };
  } catch { return null; }
}
