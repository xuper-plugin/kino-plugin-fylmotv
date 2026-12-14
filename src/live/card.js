// Own channel cards: Kino's titleCard paints the poster as COVER (a logo gets cropped); here the logo is CONTAIN, whole, on a surface box.
const twin = (es, en, k = "text") => ({ [k]: es, [k + "En"]: en });
const slug = (id) => String(id).replace(/[^A-Za-z0-9_-]/g, "_");

/** One channel: logo (contain) on a rounded surface, an "EN VIVO" badge, the name below; a tap plays it. `w` fixes the width (rails). */
export function channelCard(ch, { w } = {}) {
  const k = "chan-" + slug(ch.id || ch.ref);
  const badge = { type: "Row", key: k + "-badge", background: "error", radius: "small", padding: { top: 4, bottom: 4, start: 8, end: 8 }, positioned: { top: 8, left: 8 },
    children: [{ type: "Text", key: k + "-badgeT", style: "caption", bold: true, ...twin("EN VIVO", "LIVE") }] };
  // a fixed 96x96 logo with fit:"contain" (whole logo, letterboxed, never cropped) is the non-positioned child that sizes the
  // box; the badge floats over it. (An Image with `aspect` crops to COVER, so no aspect here — explicit h+w + contain.)
  const face = ch.poster
    ? [{ type: "Image", key: k + "-logo", url: ch.poster, fit: "contain", h: 96, w: 96, alt: ch.title, altEn: ch.title }, badge]
    : [{ type: "Column", key: k + "-ph", h: 96, w: 96, mainAxisAlignment: "center", crossAxisAlignment: "center", padding: 8, children: [{ type: "Text", key: k + "-phT", style: "caption", textAlign: "center", maxLines: 2, ...twin(ch.title, ch.title) }] }, badge];
  return { type: "Column", key: k, gap: 8, crossAxisAlignment: "center", ...(w ? { w } : { flex: 1 }), onTap: { go: { title: { ref: ch.ref, kind: "live", id: ch.id, title: ch.title } } }, children: [
    { type: "Stack", key: k + "-box", radius: "medium", background: "surface", children: face },
    { type: "Text", key: k + "-name", style: "caption", maxLines: 2, ...twin(ch.title, ch.title) },
  ] };
}

/** The channels in a grid of `cols` columns (3 phone, 6 TV). */
export const channelGrid = (items, cols) => ({ type: "GridView", key: "liveGrid", columns: cols, gap: 12, flex: 1, children: items.map((c) => channelCard(c)) });

/** A home block: heading and a sideways scroll of fixed-width channel cards. */
export const channelRail = (key, title, titleEn, items) => ({ type: "Column", key, gap: 8, children: [
  { type: "Text", key: key + "-title", style: "h5", bold: true, ...twin(title, titleEn) },
  { type: "SingleChildScrollView", key: key + "-row", direction: "horizontal", gap: 12, children: items.map((c) => channelCard(c, { w: 120 })) },
] });
