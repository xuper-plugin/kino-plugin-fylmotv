import { ensureCatalog } from "../catalog/load.js";
import { tmdbBrowse } from "../vod/tmdb.js";

const MAX_CATS = 4, MAX_ITEMS = 30, PAGE = 100, MAX_PAGES = 5;
const safeId = (s) => String(s).replace(/[^A-Za-z0-9._~-]/g, "-").slice(0, 128);

const vodItem = (kind) => (c) => ({ id: safeId(c.ref), ref: c.ref, title: c.title, kind, poster: c.poster, year: c.year });
const liveItem = (d) => ({ id: safeId(d.ref), ref: d.ref, title: d.name, kind: "live", poster: d.logo || undefined });

async function vodRow(section, kind, id, title, genre) {
  const { items } = await tmdbBrowse(section);
  return { id, title, ref: `browse:${section}`, genre, items: items.slice(0, MAX_ITEMS).map(vodItem(kind)) };
}

// shortcut: kino.catalog only filters by title words, so kind/category are grouped client-side over the first MAX_PAGES pages (by rank).
async function liveRows() {
  await ensureCatalog();
  const by = { tv: new Map(), radio: new Map() };
  for (let p = 0; p < MAX_PAGES; p++) {
    const { items, total } = await kino.catalog.search({ limit: PAGE, offset: p * PAGE });
    for (const it of items) {
      const d = it.data;
      if (!d || !by[d.kind] || !d.category) continue;
      const m = by[d.kind], list = m.get(d.category) || m.set(d.category, []).get(d.category);
      if (list.length < MAX_ITEMS) list.push(liveItem(d));
    }
    if ((p + 1) * PAGE >= total) break;
  }
  const rows = [];
  for (const [kind, label, genre] of [["tv", "TV", "entretenimiento"], ["radio", "Radio", "musica"]]) {
    for (const [cat, items] of [...by[kind]].sort((a, b) => b[1].length - a[1].length).slice(0, MAX_CATS)) {
      rows.push({ id: `${kind}-${safeId(cat)}`, title: `${label}: ${cat}`, genre, items });
    }
  }
  return rows;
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
