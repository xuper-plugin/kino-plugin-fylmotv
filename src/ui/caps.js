// What the Kino running this plugin draws: the screen context carries `caps` (e.g. "immersive", "searchHere") and `insets` (dp).
// A Kino without them sends neither: the screen then degrades (merged bar, no safe-area padding).
const dp = (v) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n > 0 ? Math.min(n, 400) : 0; };

/** `{ immersive, searchHere, insets: { top, bottom, left, right } }` of a screen context; missing or bad = false / 0. */
export function caps(ctx) {
  const c = ctx && typeof ctx === "object" ? ctx : {};
  const list = Array.isArray(c.caps) ? c.caps : [];
  const i = c.insets && typeof c.insets === "object" ? c.insets : {};
  return {
    immersive: list.includes("immersive"),
    searchHere: list.includes("searchHere"),
    insets: { top: dp(i.top), bottom: dp(i.bottom), left: dp(i.left), right: dp(i.right) },
  };
}
