// The title's trailer, from API KIMDb (door "imdb"). Any failure is null: Kino then shows no trailer button.
import { titles } from "./data/rows.js";

const TOTAL_MS = 8000; // Kino allows 10 s; the answer must come back before that
const asNum = (v) => (Number.isFinite(Number(v)) ? Number(v) : undefined);

async function lookup(ref) {
  const r = /^([ms]):([^:]+)$/.exec(String(ref || ""));
  if (!r) return null;
  const [m] = await titles([r[2]]);
  if (!m || m.k !== r[1]) return null;
  let id = /^tt\d{5,10}$/.test(String(m.im || "")) ? m.im : null;
  if (!id) {
    const tmdb = asNum(m.tm);
    if (!(tmdb > 0)) return null;
    const f = await kino.plugins.call("imdb", "fromTmdb", { tmdb, kind: r[1] === "s" ? "series" : "movie" });
    id = f && f.id;
  }
  if (!id) return null;
  const a = await kino.plugins.call("imdb", "trailer", { id });
  if (!a) return null;
  const sources = Array.isArray(a.sources) && a.sources.length ? a.sources : a.url ? [{ url: a.url, ...(a.mime ? { mime: a.mime } : {}) }] : [];
  if (!sources.length) return null;
  return {
    sources,
    ...(asNum(a.expiresInSeconds) > 0 ? { expiresInSeconds: Number(a.expiresInSeconds) } : {}),
    ...(a.thumbnail ? { thumbnail: a.thumbnail } : {}),
    title: a.name || m.t,
  };
}

export async function trailer(ref) {
  let timer;
  try {
    return await Promise.race([lookup(ref), new Promise((res) => { timer = setTimeout(() => res(null), TOTAL_MS); })]);
  } catch { return null; } finally { clearTimeout(timer); }
}
