// Nxsha. Ported from FYLMOTV's catalog-runtime (classes pd2 = crypto, od2 = flow, qd case 9 = filter).
// Every call is GET <base>/api/<servers|sources>?q=<payload>, payload = OpenSSL "Salted__" AES-256-CBC
// (EVP_BytesToKey/MD5, passphrase = KEY as UTF-8) of the JSON + _req_ts/_req_salt, base64url without '='.
// The answer is { _hash } = the same scheme around the real JSON. Flow: servers -> keep scrapers
// nitro/streamflix/watchout/mhbox -> sources (provider, ex_lang) -> drop embeds, "sub", < 1080p, dedupe
// by url without query, best quality first, top 4 (m3u8 must answer).
const SITE = "https://nxsha.space";
const KEY = "f4488ab4da401203d23baa129fc546153898162524635d6776826d0c867ccaa3";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const HEADERS = { "User-Agent": UA, Referer: SITE + "/", "Accept-Language": "en-US,en;q=0.9" };
const SCRAPERS = ["nitro", "streamflix", "watchout", "mhbox"];

export const id = "nxsha";
export const name = "Nxsha";
export const kinds = ["movie", "episode"];

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const toHex = (s) => Array.from(s, (c) => c.charCodeAt(0).toString(16).padStart(2, "0")).join("");
const hexToB64Url = (hex) => {
  let out = "";
  for (let i = 0; i < hex.length; i += 6) {
    const chunk = hex.slice(i, i + 6);
    const n = parseInt(chunk.padEnd(6, "0"), 16);
    const bytes = chunk.length / 2;
    out += B64[n >> 18] + B64[(n >> 12) & 63] + (bytes > 1 ? B64[(n >> 6) & 63] : "") + (bytes > 2 ? B64[n & 63] : "");
  }
  return out.replace(/\+/g, "-").replace(/\//g, "_");
};
const b64UrlToHex = (s) => {
  let bits = "";
  for (const c of s.replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, "")) bits += B64.indexOf(c).toString(2).padStart(6, "0");
  let hex = "";
  for (let i = 0; i + 8 <= bits.length; i += 8) hex += parseInt(bits.slice(i, i + 8), 2).toString(16).padStart(2, "0");
  return hex;
};

// EVP_BytesToKey (MD5, 1 round): 48 bytes -> key(32) + iv(16), all hex.
function keyIv(saltHex) {
  const kh = toHex(KEY);
  let d = "", all = "";
  while (all.length < 96) {
    d = kino.crypto.hash("md5", d + kh + saltHex, { inputEncoding: "hex", outputEncoding: "hex" });
    all += d;
  }
  return { key: all.slice(0, 64), iv: all.slice(64, 96) };
}

async function call(path, payload) {
  try {
    const body = { ...payload, _req_ts: Date.now(), _req_salt: Math.random().toString(36).slice(2, 10) };
    const saltHex = kino.crypto.randomBytes(8, "hex");
    const { key, iv } = keyIv(saltHex);
    const ct = kino.crypto.encrypt("aes-256-cbc", { key, iv, data: JSON.stringify(body), keyEncoding: "hex", ivEncoding: "hex", outputEncoding: "hex" });
    const q = hexToB64Url(toHex("Salted__") + saltHex + ct);
    const r = await kino.fetch(`${SITE}/api/${path}?q=${q}`, { headers: HEADERS, timeoutMs: 12000, maxBytes: 524288 });
    if (!r.ok || r.status < 200 || r.status >= 300) return null;
    const h = r.json() && r.json()._hash;
    if (typeof h !== "string" || !h) return null;
    const raw = b64UrlToHex(h);
    const k = keyIv(raw.slice(16, 32)); // bytes 8..16 = salt, 16.. = ciphertext
    return JSON.parse(kino.crypto.decrypt("aes-256-cbc", { key: k.key, iv: k.iv, data: raw.slice(32), keyEncoding: "hex", ivEncoding: "hex", inputEncoding: "hex" }));
  } catch { return null; }
}

const qualityOf = (text) => /2160|4k/i.test(text) ? 2160 : text.includes("1080") ? 1080 : 0;

export async function resolve(p) {
  try {
    if (!p || !kinds.includes(p.kind)) return null;
    const movie = p.kind === "movie";
    const payload = { tmdbId: String(p.id), imdb_id: "", type: movie ? "movie" : "tv", season: movie ? 0 : Number(p.season), episode: movie ? 0 : Number(p.episode) };
    const servers = await call("servers", payload);
    const scrapers = (Array.isArray(servers && servers.servers) ? servers.servers : [])
      .map((s) => s && s.scraper).filter((s) => SCRAPERS.includes(s));
    const lists = await Promise.all(scrapers.map((s) => call("sources", { ...payload, ex_lang: true, provider: s })));
    const seen = new Set();
    const cands = [];
    for (const l of lists) for (const s of Array.isArray(l && l.sources) ? l.sources : []) {
      const text = `${s.label || ""} ${s.quality || ""}`;
      const url = typeof s.url === "string" ? s.url : "";
      const q = qualityOf(text);
      if (!url.startsWith("http") || /embed/i.test(s.type || "") || /\bsub\b/i.test(text) || !q || seen.has(url.split("?")[0])) continue;
      seen.add(url.split("?")[0]);
      cands.push({ url, q });
    }
    cands.sort((a, b) => b.q - a.q);
    const ok = [];
    for (const c of cands) {
      if (ok.length >= 4) break;
      if (/m3u8/i.test(c.url)) {
        try { if (!(await kino.fetch(c.url, { headers: HEADERS, timeoutMs: 12000, maxBytes: 4096 })).ok) continue; } catch { continue; }
      }
      ok.push(c.url);
    }
    if (!ok.length) return null;
    const mk = (url) => ({ url, headers: HEADERS, ...(/m3u8/i.test(url) ? { mime: "application/x-mpegURL" } : {}) });
    const s = { ...mk(ok[0]), label: name };
    if (ok.length > 1) s.alternatives = ok.slice(1).map(mk);
    return s;
  } catch { return null; }
}
