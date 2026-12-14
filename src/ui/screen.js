import { THEME } from "../theme.js";

export const ENTRIES = [
  { id: "movies", icon: "movie", es: "Películas", en: "Movies" },
  { id: "series", icon: "tv", es: "Series", en: "Series" },
  { id: "tv", icon: "live_tv", es: "TV", en: "TV" },
  { id: "radio", icon: "radio", es: "Radio", en: "Radio" },
];

export function menuScreen() {
  const tile = (e) => ({ type: "ListTile", key: "menu-" + e.id, leading: { type: "Icon", key: `menu-${e.id}-icon`, name: e.icon, color: THEME.accent },
    title: e.es, titleEn: e.en, onTap: "nav." + e.id });
  return { type: "Scaffold", root: { onBack: { go: { close: true } } }, body: { type: "SingleChildScrollView", key: "menu", children: [
    { type: "Text", key: "menuTitle", style: "h4", bold: true, color: THEME.accent, padding: { x: 16, y: 8 }, text: "FYLMOTV", textEn: "FYLMOTV" },
    ...ENTRIES.map(tile),
  ] } };
}

export function menuEvent(ev) {
  const name = ev && (ev.name != null ? ev.name : ev.event);
  const e = ENTRIES.find((x) => "nav." + x.id === name);
  if (!e) return null;
  return { go: { browse: { ref: "browse:" + e.id, title: e.es, titleEn: e.en } } };
}
