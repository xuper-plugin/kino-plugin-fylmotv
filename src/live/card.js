// Own channel cards: Kino's titleCard paints the poster as COVER (a logo gets cropped); here the logo is CONTAIN, whole, on a surface box.
const twin = (es, en, k = "text") => ({ [k]: es, [k + "En"]: en });
const slug = (id) => String(id).replace(/[^A-Za-z0-9_-]/g, "_");

/** One channel: a rounded surface with "● EN VIVO" in red over the logo (contain), the name below; a tap plays it. `w` fixes the width (rails). */
export function channelCard(ch, { w } = {}) {
  const k = "chan-" + slug(ch.id || ch.ref);
  // the theme's "error" as a background is a pale pink and a badge over the logo hides part of it: red letters above it instead
  const badge = { type: "Text", key: k + "-badge", style: "caption", bold: true, color: "error", ...twin("● EN VIVO", "● LIVE") };
  // a fixed 80x80 logo with fit:"contain" (whole logo, never cropped; an Image with `aspect` crops to COVER, so no aspect)
  const logo = ch.poster
    ? { type: "Image", key: k + "-logo", url: ch.poster, fit: "contain", h: 80, w: 80, alt: ch.title, altEn: ch.title }
    : { type: "Column", key: k + "-ph", h: 80, w: 80, mainAxisAlignment: "center", crossAxisAlignment: "center", children: [{ type: "Text", key: k + "-phT", style: "caption", textAlign: "center", maxLines: 2, ...twin(ch.title, ch.title) }] };
  return { type: "Column", key: k, gap: 8, crossAxisAlignment: "center", ...(w ? { w } : { flex: 1 }), onTap: { go: { title: { ref: ch.ref, kind: "live", id: ch.id, title: ch.title } } }, children: [
    { type: "Column", key: k + "-box", radius: "medium", background: "surface", padding: 8, gap: 4, crossAxisAlignment: "center", children: [badge, logo] },
    { type: "Text", key: k + "-name", style: "caption", maxLines: 2, ...twin(ch.title, ch.title) },
  ] };
}

/** The channels in a grid of `cols` columns (3 phone, 6 TV). */
export const channelGrid = (items, cols) => ({ type: "GridView", key: "liveGrid", columns: cols, gap: 12, children: items.map((c) => channelCard(c)) });

/**
 * A home block: heading and a sideways scroll of fixed-width channel cards, ending in a "Ver más" card (the event `more`, when
 * given): at the end of the row, not in its heading, so a remote reaches it with the right arrow, one press less.
 */
export const channelRail = (key, title, titleEn, items, more) => ({ type: "Column", key, gap: 8, children: [
  { type: "Text", key: key + "-title", style: "h5", bold: true, ...twin(title, titleEn) },
  { type: "SingleChildScrollView", key: key + "-row", direction: "horizontal", gap: 12, children: [
    ...items.map((c) => channelCard(c, { w: 120 })),
    ...(more ? [{ type: "Column", key: key + "-more", w: 120, h: 120, radius: "medium", background: "surfaceVariant", mainAxisAlignment: "center",
      crossAxisAlignment: "center", gap: 8, onTap: more, children: [
        { type: "Icon", key: key + "-moreI", name: "arrow_forward", color: "primary" },
        { type: "Text", key: key + "-moreT", style: "label", bold: true, textAlign: "center", ...twin("Ver más", "See more") },
      ] }] : []),
  ] },
] });
