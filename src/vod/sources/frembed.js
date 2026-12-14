// Frembed. Reversed from FYLMOTV's catalog-runtime (class l31), not the public /embed docs.
//   movie:  GET <base>/api/films?id=<tmdb>&idType=tmdb
//   series: GET <base>/api/series?id=<tmdb>&sa=<s>&epi=<e>&idType=tmdb
// The JSON holds link1..link7 (relative paths). Each linkN, fetched without following redirects, 3xx-
// redirects to a hoster; the real embed is the ?url= of its Location (URL-decoded). Those embeds go to
// the resolver. base is frembed's host from FYLMOTV's config.
import { viaResolver } from "../door.js";

const SITE = "https://frembed.uno";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const HEADERS = { "User-Agent": UA, Referer: SITE + "/" };

export const id = "frembed";
export const name = "Frembed";
export const kinds = ["movie", "episode"];

const apiUrl = (p) => p.kind === "movie"
  ? `${SITE}/api/films?id=${p.id}&idType=tmdb`
  : `${SITE}/api/series?id=${p.id}&sa=${p.season}&epi=${p.episode}&idType=tmdb`;

async function embedFromLink(link) {
  try {
    const r = await kino.fetch(SITE + link, { headers: HEADERS, redirect: "manual", timeoutMs: 12000 });
    const loc = r.headers && r.headers.location;
    if (!loc) return null;
    const m = /[?&]url=(https?:\/\/[^&]+)/.exec(loc);
    return m ? decodeURIComponent(m[1]) : loc;
  } catch { return null; }
}

async function embeds(p) {
  let res;
  try {
    res = await kino.fetch(apiUrl(p), { headers: HEADERS, timeoutMs: 12000, maxBytes: 65536 });
  } catch { return []; }
  if (!res.ok || res.status === 404) return [];
  let j;
  try { j = res.json(); } catch { return []; }
  const out = [];
  for (let n = 1; n <= 7; n++) {
    const link = j && typeof j["link" + n] === "string" ? j["link" + n] : "";
    if (!link.startsWith("/")) continue;
    const embed = await embedFromLink(link);
    if (embed) out.push(embed);
  }
  return out;
}

export async function resolve(p) {
  if (!kinds.includes(p.kind)) return null;
  for (const embedUrl of await embeds(p)) {
    const s = await viaResolver(embedUrl, { referer: SITE + "/", label: name });
    if (s && s.url) return s;
  }
  return null;
}
