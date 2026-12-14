// Adapted from kino-plugin-xuper src/sources/stremio.js (makeStremio), trimmed to the stream route and parametrized by hosts.
// /stream/tv/<id>.json → { streams: [{ url, name, behaviorHints: { proxyHeaders: { request } } }] }
const httpOk = (u) => typeof u === "string" && /^https?:\/\//i.test(u);

export function mimeFor(url) {
  const u = String(url || "");
  if (/\.mpd(\?|$)/i.test(u)) return "application/dash+xml";
  if (/\.ts(\?|$)/i.test(u)) return "video/mp2t";
  return "application/x-mpegURL"; // m3u8, and live without a hint → HLS
}

async function getJson(url, timeoutMs) {
  const res = await kino.fetch(url, { method: "GET", headers: { Accept: "application/json" }, timeoutMs: timeoutMs || 15000 });
  if (!res || !res.ok) {
    const e = new Error("stremio " + (res && res.status) + " " + url);
    e.status = res && res.status;
    throw e;
  }
  return res.json();
}

/** cfg: { id, hosts: [string | { base }], streamTimeoutMs? }. resolve(id) → first stream of the first host that has one, else null (never throws). */
export function makeStremio(cfg) {
  const hosts = (cfg.hosts || []).map((h) => String(typeof h === "string" ? h : h.base).replace(/\/+$/, ""));
  return {
    id: cfg.id,
    /** All http streams of /stream/<path>.json across hosts (path e.g. "movie/tt1"); a failing host is skipped. */
    async streams(path) {
      const out = [];
      for (const base of hosts) {
        try {
          const body = await getJson(base + "/stream/" + path + ".json", cfg.streamTimeoutMs);
          for (const x of Array.isArray(body && body.streams) ? body.streams : []) if (x && httpOk(x.url)) out.push(x);
        } catch (e) { /* 404 / network: next host */ }
      }
      return out;
    },
    async resolve(rawId) {
      const id = encodeURIComponent(String(rawId == null ? "" : rawId));
      for (const base of hosts) {
        try {
          const body = await getJson(base + "/stream/tv/" + id + ".json", cfg.streamTimeoutMs);
          const s = (Array.isArray(body && body.streams) ? body.streams : []).find((x) => x && httpOk(x.url));
          if (!s) continue;
          const out = { url: s.url, mime: mimeFor(s.url) };
          const req = s.behaviorHints && s.behaviorHints.proxyHeaders && s.behaviorHints.proxyHeaders.request;
          const headers = {};
          if (req && typeof req === "object") for (const k of ["Referer", "Origin", "User-Agent"]) if (typeof req[k] === "string" && req[k]) headers[k] = req[k];
          if (Object.keys(headers).length) out.headers = headers;
          if (s.name) out.label = String(s.name).slice(0, 120);
          return out;
        } catch (e) { /* 404 / network: try the next host */ }
      }
      return null;
    },
  };
}
