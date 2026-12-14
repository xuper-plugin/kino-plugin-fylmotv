// The Cine hero: a carousel of featured titles edge to edge under the floating controls, with title, a line and two buttons
// ("Ver ahora" plays, "Más info" opens the title page). The slides come from the TMDB trending cards.
import { caps } from "./caps.js";
import { scrimDown } from "./brand.js";

export const MAX_HERO = 5;
export const HERO_H = 480; // dp, on Kino's size scale
const KIND_NAME = { movie: ["Película", "Movie"], series: ["Serie", "Series"] };
const FILL = { top: 0, left: 0, right: 0, bottom: 0 };
const twin = (es, en, k = "text") => ({ [k]: es, [k + "En"]: en });
const titleGo = (s) => ({ ref: s.ref, kind: s.kind, id: s.id, title: s.title });
// the browse cards carry only a w342 poster: ask TMDB for a larger one so it does not blur edge to edge
const big = (u) => String(u).replace("/w342/", "/w780/");

/** Up to MAX_HERO slides from the cards of [lists] (interleaved), skipping those with no picture. */
export function heroSlides(...lists) {
  const mix = [];
  for (let i = 0; i < Math.max(0, ...lists.map((l) => l.length)); i++) for (const l of lists) if (l[i]) mix.push(l[i]);
  return mix.filter((c) => c && (c.backdrop || c.poster)).slice(0, MAX_HERO).map((c, i) => {
    const [kes, ken] = KIND_NAME[c.kind] || KIND_NAME.movie;
    return { id: c.id, ref: c.ref, kind: c.kind, title: c.title, backdrop: c.backdrop || big(c.poster),
      sub: [kes, c.year].filter(Boolean).join(" · "), subEn: [ken, c.year].filter(Boolean).join(" · "), tag: `TENDENCIA #${i + 1}`, tagEn: `TRENDING #${i + 1}` };
  });
}

/** What "Ver ahora" does: `go.play` of the title's own ref (a series opens its page, where Kino offers to go on). */
export const watchAction = (s) => ({ go: { play: titleGo(s) } });

function slide(s, c) {
  const pad = (side) => 20 + c.insets[side];
  return { type: "Stack", key: "slide-" + s.id, h: HERO_H, onTap: { go: { title: titleGo(s) } }, children: [
    { type: "Image", key: "slideImage-" + s.id, url: s.backdrop, fit: "cover", h: HERO_H, alt: s.title, altEn: s.title, positioned: FILL },
    { type: "Image", key: "scrim-" + s.id, url: scrimDown(), fit: "cover", h: 240, alt: "", altEn: "", positioned: { left: 0, right: 0, bottom: 0, height: 240 } },
    { type: "Column", key: "slideText-" + s.id, gap: 12, positioned: { left: pad("left"), right: pad("right"), bottom: 16 }, children: [
      { type: "Row", key: "slideTagBox-" + s.id, alignSelf: "start", padding: { x: 8, y: 4 }, radius: "small", background: "primary", children: [
        { type: "Text", key: "slideTag-" + s.id, style: "label", bold: true, ...twin(s.tag, s.tagEn) }] },
      { type: "Text", key: "slideTitle-" + s.id, style: "h1", bold: true, maxLines: 2, text: s.title, textEn: s.title },
      { type: "Text", key: "slideSub-" + s.id, style: "caption", color: "muted", maxLines: 1, text: s.sub, textEn: s.subEn },
      { type: "Row", key: "slideButtons-" + s.id, gap: 8, crossAxisAlignment: "center", children: [
        { type: "ElevatedButton", key: "watch-" + s.id, flex: 1, icon: "play", ...twin("Ver ahora", "Watch now", "labelText"), onPressed: watchAction(s) },
        { type: "TextButton", key: "info-" + s.id, ...twin("Más info", "More info", "labelText"), onPressed: { go: { title: titleGo(s) } } },
      ] },
    ] },
  ] };
}

/** The hero node for [slides]: one slide alone, else a pager that turns by itself (its key carries the count: Kino keeps the first). */
export function heroView(ctx, slides) {
  const c = caps(ctx);
  const nodes = slides.map((s) => slide(s, c));
  return nodes.length === 1 ? nodes[0] : { type: "PageView", key: "hero" + nodes.length, autoPlayMs: 6000, h: HERO_H, children: nodes };
}
export const heroSkeleton = () => ({ type: "Skeleton", key: "heroSkeleton", shape: "block", height: HERO_H });
