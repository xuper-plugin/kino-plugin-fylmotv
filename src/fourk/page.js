// The 4K page: a pure view of `state` (fourkQuery, fourkItems, fourkFailed, fourkDetail, fourkDetailFailed); the events in plugin.js load them.
// A page of its own: its bar (back arrow and title, merged with Kino's: no Close, no reload/search/menu) and no section pills.
import { sp } from "../ui/shell.js";
import { caps } from "../ui/caps.js";

export const FOURK_TICK = "fourkTick";
const twin = (es, en, k = "text") => ({ [k]: es, [k + "En"]: en });
const slug = (s) => String(s).replace(/[^A-Za-z0-9_-]/g, "_").slice(-80);
const msg = (key, es, en) => ({ type: "Text", key, style: "p", color: "muted", ...twin(es, en) });

function card(it) {
  const k = "fourk-" + slug(it.url);
  return { type: "Column", key: k, gap: 4, onTap: { event: "fourkOpen", arg: it.url }, children: [
    { type: "Image", key: k + "-img", url: it.poster || undefined, aspect: "2:3", fit: "cover", radius: "medium", alt: it.title, altEn: it.title,
      fallback: { type: "Column", key: k + "-ph", background: "surface", mainAxisAlignment: "center", crossAxisAlignment: "center", children: [{ type: "Icon", key: k + "-phI", name: "movie" }] } },
    { type: "Text", key: k + "-t", style: "caption", bold: true, maxLines: 2, ...twin(it.title, it.title) },
    ...(it.year ? [{ type: "Text", key: k + "-y", style: "caption", color: "muted", ...twin(String(it.year), String(it.year)) }] : []),
  ] };
}

// "2160p · DV HDR · 52.3 GB" → { head: "2160p · DV HDR", size: "52.3 GB", res: 2160, bytes }
function parts(label) {
  const p = String(label || "").split(" · ");
  const sized = /^\d+(?:\.\d+)? ?[GM]B$/i.test(p[p.length - 1] || "");
  const size = sized ? p.pop() : "";
  const n = parseFloat(size) || 0;
  return { head: p.join(" · ") || size, size, res: +(/(\d{3,4})p/.exec(label) || [])[1] || 0, bytes: /MB/i.test(size) ? n / 1024 : n,
    ep: /^T(\d+) E(\d+)/.exec(label) };
}

// series: by season and episode; movies: the copies that play first (then unknown, then download-only), the best resolution and,
// within it, the lightest copy (it starts sooner, plays on more devices)
const playRank = (it) => (it.stream === true ? 0 : it.stream === false ? 2 : 1);
function ordered(items, series) {
  const xs = items.map((it, i) => ({ it, i, p: parts(it.label) }));
  xs.sort(series
    ? (a, b) => (a.p.ep && b.p.ep ? (+a.p.ep[1] - +b.p.ep[1]) || (+a.p.ep[2] - +b.p.ep[2]) : 0) || a.i - b.i
    : (a, b) => (playRank(a.it) - playRank(b.it)) || (b.p.res - a.p.res) || (a.p.bytes - b.p.bytes) || a.i - b.i);
  return xs;
}

function detail(d, failed) {
  if (failed || !d) return [msg("fourkDetailErr", "No pudimos abrir este título.", "We could not open this title."),
    { type: "Button", key: "fourkBackBtn", ...twin("Volver", "Back", "label"), onPressed: "fourkBack" }];
  const series = d.kind === "s";
  const rows = ordered(d.items || [], series);
  const all = (d.items || []).map((x) => x.label).join(" ");
  const badges = [["4K", /2160p/], ["Dolby Vision", /\bDV\b/], ["HDR", /HDR/]].filter(([, re]) => re.test(all))
    .map(([t]) => ({ type: "Badge", key: "fourkBadge-" + slug(t), ...twin(t, t) }));
  const count = rows.length;
  const what = series ? [`Serie · ${count} episodios`, `Series · ${count} episodes`] : [`Película · ${count} ${count === 1 ? "copia" : "copias"}`, `Movie · ${count} ${count === 1 ? "copy" : "copies"}`];
  const tiles = rows.map(({ it, p }, i) => {
    // a movie row reads "2160p · DV HDR" over "52.3 GB"; a series row "T1 E3" over "2160p · SDR · 9.38 GB"
    const [title, ...rest] = series ? String(it.label).split(" · ") : [p.head, p.size];
    const sub = rest.filter(Boolean).join(" · ");
    const res = p.res >= 2160 ? "4K" : p.res ? p.res + "p" : "";
    // download-only (only Google's link, which a player cannot stream): shown, never played
    const dl = it.stream === false;
    const subEs = [sub, dl ? "Solo descarga" : ""].filter(Boolean).join(" · "), subEn = [sub, dl ? "Download only" : ""].filter(Boolean).join(" · ");
    return { type: "ListTile", key: "fourkPlay-" + i, ...twin(title, title, "title"), ...(subEs ? { subtitle: subEs, subtitleEn: subEn } : {}),
      leading: { type: "Icon", key: "fourkPlayI-" + i, name: dl ? "download" : "play", color: dl ? "muted" : "primary" },
      ...(res ? { trailing: { type: "Badge", key: "fourkPlayB-" + i, ...twin(res, res) } } : {}),
      ...(dl ? {} : { onTap: { go: { play: { ref: it.ref, kind: "movie", id: slug(it.ref), title: d.title + " · " + it.label } } } }) };
  });
  const someDl = rows.some(({ it }) => it.stream === false);
  return [
    { type: "Row", key: "fourkHead", gap: 16, crossAxisAlignment: "start", children: [
      { type: "Image", key: "fourkDetailImg", url: d.poster || undefined, w: 120, aspect: "2:3", fit: "cover", radius: "medium", alt: d.title, altEn: d.title,
        fallback: { type: "Column", key: "fourkDetailPh", background: "surface", mainAxisAlignment: "center", crossAxisAlignment: "center", children: [{ type: "Icon", key: "fourkDetailPhI", name: "movie" }] } },
      { type: "Column", key: "fourkHeadInfo", flex: 1, gap: 8, children: [
        { type: "Text", key: "fourkDetailT", style: "h4", bold: true, maxLines: 3, ...twin(d.title, d.title) },
        { type: "Text", key: "fourkDetailWhat", style: "caption", color: "muted", ...twin(what[0], what[1]) },
        ...(badges.length ? [{ type: "Row", key: "fourkBadges", gap: 8, wrap: true, children: badges }] : []),
      ] },
    ] },
    { type: "Text", key: "fourkPick", style: "h5", bold: true, ...twin(series ? "Episodios" : "Elige una copia", series ? "Episodes" : "Pick a copy") },
    ...(someDl ? [{ type: "Text", key: "fourkPickHint", style: "caption", color: "muted",
      ...twin("Las copias marcadas «Solo descarga» no se pueden ver en línea: elige una con ▶.", "Copies marked “Download only” cannot be streamed: pick one with ▶.") }]
      : series ? [] : [{ type: "Text", key: "fourkPickHint", style: "caption", color: "muted",
        ...twin("Las copias más livianas cargan antes y funcionan en más equipos.", "Lighter copies start sooner and play on more devices.") }]),
    { type: "Card", key: "fourkCopies", variant: "filled", padding: 0, gap: 0, children: tiles },
  ];
}

function list(state, tv) {
  const q = state.fourkQuery || "";
  const items = state.fourkItems;
  const search = { type: "TextField", key: "fourkSearch", kind: "search", maxLines: 1, maxLength: 200, value: q,
    ...twin("Busca una película o serie", "Search a movie or series", "hintText"), onSubmitted: "fourkSearch",
    ...(q ? { trailingIcon: "close", ...twin("Limpiar", "Clear", "trailingLabel"), onTrailingTap: "fourkClear" }
      : { trailingIcon: "search", ...twin("Buscar", "Search", "trailingLabel"), onTrailingTap: "fourkSearch" }) };
  const head = q ? [{ type: "Text", key: "fourkFor", style: "h5", bold: true, ...twin(`Resultados para «${q}»`, `Results for “${q}”`) }]
    : [{ type: "Text", key: "fourkLatest", style: "h5", bold: true, ...twin("Lo más reciente en 4K", "Latest in 4K") }];
  const body = !Array.isArray(items)
    ? [state.fourkFailed ? msg("fourkLoading", "No pudimos cargar el contenido 4K.", "We could not load the 4K content.") : msg("fourkLoading", "Cargando…", "Loading…")]
    : !items.length ? [msg("fourkNone", "Sin resultados.", "No results.")]
      : [{ type: "GridView", key: "fourkGrid", columns: tv ? 6 : 3, gap: 12, children: items.map(card) },
        ...(state.fourkMoreFailed ? [msg("fourkMoreErr", "No pudimos cargar más títulos.", "We could not load more titles.")] : []),
        ...(state.fourkMore || state.fourkMoreFailed ? [{ type: "Button", key: "fourkMoreBtn", variant: "secondary",
          ...twin(state.fourkMoreFailed ? "Reintentar" : "Cargar más", state.fourkMoreFailed ? "Retry" : "Load more", "labelText"), onPressed: "fourkMore" }] : [])];
  return [search, ...head, ...body];
}

export function fourkView(ctx) {
  const state = (ctx && ctx.state) || {};
  const tv = ctx && ctx.device === "tv";
  const c = caps(ctx);
  const open = !!(state.fourkDetail || state.fourkDetailFailed);
  const loading = !open && !Array.isArray(state.fourkItems) && !state.fourkFailed;
  // the bar's button closes what is open (the title's page, then a search: an X) before it leaves the page (an arrow)
  const searching = !open && !!state.fourkQuery;
  const back = open ? "fourkBack" : searching ? "fourkClear" : "nav.home";
  const appBar = { type: "AppBar", mergeWithKinoBar: true, dense: true, divider: false,
    leading: open || searching
      ? { type: "IconButton", key: "fourkLeave", icon: "close", ...twin(open ? "Cerrar ficha" : "Cerrar búsqueda", open ? "Close title" : "Close search", "labelText"), onPressed: back }
      : { type: "IconButton", key: "fourkLeave", icon: "arrow_back", ...twin("Atrás", "Back", "labelText"), onPressed: back },
    ...twin("Contenido 4K", "4K Content", "title") };
  const pad = { top: 8, bottom: sp(16 + c.insets.bottom), start: sp(16 + c.insets.left), end: sp(16 + c.insets.right) };
  const body = { type: "SingleChildScrollView", key: "fourkScroll", flex: 1, children: [
    { type: "Column", key: "fourkPage", gap: 16, padding: pad, crossAxisAlignment: "stretch", children: open ? detail(state.fourkDetail, state.fourkDetailFailed) : list(state, tv) }] };
  return { type: "Scaffold", onBack: back, ...(loading ? { every: { ms: 1000, event: FOURK_TICK } } : {}), appBar, body };
}
