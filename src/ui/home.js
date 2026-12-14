import { ensureCatalog } from "../catalog/load.js";
import { tmdbBrowse } from "../vod/tmdb.js";

const MAX_ITEMS = 30;
const safeId = (s) => String(s).replace(/[^A-Za-z0-9._~-]/g, "-").slice(0, 128);

const vodItem = (kind) => (c) => ({ id: safeId(c.ref), ref: c.ref, title: c.title, kind, poster: c.poster, year: c.year });
export const liveItem = (d) => ({ id: safeId(d.ref), ref: d.ref, title: d.name, kind: "live", poster: d.logo || undefined });

async function vodRow(section, kind, id, title, genre) {
  const { items } = await tmdbBrowse(section);
  return { id, title, ref: `browse:${section}`, genre, items: items.slice(0, MAX_ITEMS).map(vodItem(kind)) };
}

const LIVE = [
  ["tv", "TV", "entretenimiento", ["tvenvivo", "deportes", "noticias", "cineyseries", "infantiles"]],
  ["radio", "Radio", "musica", ["latina", "noticiasytalk", "pop", "rock", "musica"]],
];
async function liveRow(kind, label, genre, slug) {
  const { items } = await kino.catalog.search({ q: `kind${kind} cat${slug}`, limit: 20, order: "title" });
  const list = items.filter((i) => i.data).map((i) => liveItem(i.data));
  return { id: `${kind}-${slug}`, title: `${label}: ${items[0]?.data?.category || slug}`, genre, items: list };
}
async function liveRows() {
  await ensureCatalog();
  const rs = await Promise.allSettled(LIVE.flatMap(([k, l, g, slugs]) => slugs.map((s) => liveRow(k, l, g, s))));
  return rs.filter((r) => r.status === "fulfilled").map((r) => r.value);
}

export async function homeRows() {
  const jobs = [
    vodRow("movies", "movie", "vod-movies", "Películas en tendencia", "peliculas"),
    vodRow("series", "series", "vod-series", "Series en tendencia", "series"),
    liveRows(),
  ];
  const out = [];
  for (const r of await Promise.allSettled(jobs)) {
    if (r.status !== "fulfilled") continue;
    for (const row of [].concat(r.value)) if (row.items.length) out.push(row);
  }
  return out;
}
