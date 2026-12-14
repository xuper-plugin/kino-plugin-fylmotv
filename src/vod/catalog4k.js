// 4KHDHub movie listing -> [{ title, year }] (read-only: no stream resolution). fetchFn(url) -> { ok, text() }.
const SITE = "https://4khdhub.one";
const MAX = 200;
const MAX_PAGES = 12;
const decode = (s) => String(s).replace(/&amp;/g, "&").replace(/&#0?39;/g, "'").replace(/&quot;/g, '"').trim();

export async function catalog4k(fetchFn) {
  const out = [];
  const seen = new Set();
  for (let page = 1; page <= MAX_PAGES && out.length < MAX; page++) {
    let html = null;
    try {
      const r = await fetchFn(page === 1 ? `${SITE}/category/movies/` : `${SITE}/category/movies/page/${page}/`);
      html = r && r.ok ? await r.text() : null;
    } catch { /* stop paging */ }
    if (!html) break;
    const re = /<a href="\/[^"]+-movie-\d+\/"[^>]*class="movie-card".*?movie-card-title">(.*?)<\/h3>\s*<p class="movie-card-meta">\s*(\d{4})?/gis;
    let added = 0;
    for (const m of html.matchAll(re)) {
      const title = decode(m[1]);
      const key = title.toLowerCase() + "|" + (m[2] || "");
      if (!title || seen.has(key)) continue;
      seen.add(key);
      out.push({ title, year: m[2] ? Number(m[2]) : null });
      added++;
      if (out.length >= MAX) break;
    }
    if (!added) break;
  }
  return out;
}
