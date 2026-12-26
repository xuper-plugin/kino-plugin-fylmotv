// FYLMOTV's welcome: an invitation to support the server (Ko-fi or Cafecito), voluntary since 2026-12-02 (owner's decision:
// no payment is required). The first visit shows it once; the green button stores kino.storage "supporter" = { at } and opens FYLMOTV.
// The key keeps its old name so whoever already got in stays in.
// The look is "Los mundos": a passport with stamps. A pure view; phone sizes are the drawing's 404 dp, TV its 960 x 540.
import { isEs } from "./data/rows.js";
import { caps } from "./ui/caps.js";
import { snap, sp } from "./ui/shell.js";
import { CLEAR, GLOW } from "./ui/worldart.js";
import { PASSPORT, PASSPORT_WORD, GO } from "./ui/artPass.js";

export const KOFI = "https://ko-fi.com/xuperplugins";
export const CAFECITO = "https://cafecito.app/xuperpluginx";

/** Whether the person already went past the welcome. */
export const isSupporter = () => { try { return !!kino.storage.get("supporter"); } catch { return false; } };
export const enter = () => kino.storage.set("supporter", JSON.stringify({ at: Date.now() }));

const T = {
  es: {
    passport: "Pasaporte FYLMOTV con sellos: K-dramas, anime y Marvel.",
    title: "Todos los mundos, sin visa",
    body: "Si FYLMOTV te sirve, ayúdanos a mantenerlo vivo para ti y para todos. Es voluntario, desde 1 dólar.",
    kofi: "☕ Ko-fi", cafecito: "☕ Cafecito", scan: "Para apoyar, escanea con tu celular:",
    enter: "Empezar el viaje", enterHint: "Puedes entrar ahora, apoyes o no.",
  },
  en: {
    passport: "FYLMOTV passport with stamps: K-dramas, anime and Marvel.",
    title: "Every world, no visa",
    body: "If you like FYLMOTV, help us keep it alive for you and for everyone. It is voluntary, from 1 dollar.",
    kofi: "☕ Ko-fi", cafecito: "☕ Cafecito", scan: "To support, scan with your phone:",
    enter: "Start the trip", enterHint: "You can come in now, whether you support or not.",
  },
};

const FILL = { top: 0, left: 0, right: 0, bottom: 0 };
/** On a tablet, or a phone on its side, the page stays a phone wide, in the middle. */
const PHONE = { fill: true, alignSelf: "center", maxWidth: { medium: 480, expanded: 480 } };
const pct = (v, total) => `${Math.round((v / total) * 1e6) / 1e4}%`;
const at = (x, y, w, h) => ({ left: pct(x, 960), top: pct(y, 540), width: pct(w, 960), height: pct(h, 540) });
const img = (key, url, aspect, extra) => ({ type: "Image", key, url, fit: "cover", aspect, alt: "", altEn: "", ...extra });
const said = (node, id) => ({ ...node, alt: T.es[id], altEn: T.en[id] });
const text = (key, id, style, extra) => ({ type: "Text", key, style, ...extra, text: T.es[id], textEn: T.en[id] });

/** The passport, and over it its one word in the person's language. */
const passport = (lang, extra) => ({ type: "Stack", key: "pwPass", ...extra, children: [
  said(img("pwPassPic", PASSPORT, "404:464"), "passport"),
  img("pwPassWord", PASSPORT_WORD[lang], "404:464", { positioned: FILL }),
] });

/** The big green button; its key is the event's name (screenEvent's "open" puts the TV's focus on it). Its words are a picture: dark on the green. */
const enterButton = (lang, extra) => ({ type: "Row", key: "pwEnter", background: "primary", radius: "full", justify: "center", crossAxisAlignment: "center",
  onTap: "pwEnter", ...extra, children: [said(img("pwEnterT", GO[lang], "200:40", { fit: "contain", w: 200, h: 40 }), "enter")] });

/** An outlined coffee button. */
const coffee = (key, id) => ({ type: "Row", key, weight: 1, radius: "full", border: { width: 2, color: "primary" }, justify: "center",
  padding: { x: 8, y: 16 }, onTap: key, children: [text(key + "T", id, "label", { bold: true, maxLines: 1 })] });

/** The phone: the page scrolls and the buttons stay at its foot, so the green one shows on any phone without looking for it. */
function phone(ctx, c, lang) {
  const size = (ctx && ctx.size) || {};
  const low = size.heightClass === "compact";
  const words = (key, top, bottom, children) => ({ type: "Column", key, gap: 8, ...PHONE, crossAxisAlignment: "stretch",
    padding: { start: sp(24 + c.insets.left), end: sp(24 + c.insets.right), top, bottom }, children });
  // the glow is centred on the passport of a phone held upright; on a wider screen a box that tall would push it off
  const wide = size.widthClass === "medium" || size.widthClass === "expanded";
  return [
    img("pwGlow", GLOW, wide ? "206:182" : "404:700", { positioned: { top: 0, left: 0, right: 0 } }),
    { type: "Column", key: "pwPage", positioned: FILL, crossAxisAlignment: "stretch", children: [
      { type: "SingleChildScrollView", key: "paywall", flex: 1, gap: 0, children: [{ type: "Column", key: "pwCol", fill: true, crossAxisAlignment: "center", children: [ // fill: without it the column is as wide as its child and centres nothing
        { type: "Spacer", key: "pwTop", h: snap(c.insets.top + 16) },
        // a phone on its side has no room for the passport over the buttons: the words alone
        ...(low ? [] : [passport(lang, PHONE)]),
        words("pwWords", 0, 16, [
          text("pwTitle", "title", "h2", { bold: true, textAlign: "center" }),
          text("pwBody", "body", "p", { textAlign: "center" }),
        ]),
      ] }] },
      { type: "Column", key: "pwFoot", crossAxisAlignment: "center", children: [words("pwButtons", 8, sp(16 + c.insets.bottom), [
        { type: "Row", key: "pwCoffee", gap: 12, children: [coffee("pwKofi", "kofi"), coffee("pwCafecito", "cafecito")] },
        enterButton(lang, { padding: { x: 16, y: 8 } }),
        text("pwEnterHint", "enterHint", "caption", { color: "muted", textAlign: "center" }),
      ])] },
    ] },
  ];
}

/** A QR of 184 dp: placed by hand because Kino's own sizes stop at 30% of the TV's height (162 dp). Its white is its box. */
const qr = (key, value, name, x) => [
  { type: "QrImage", key, value, labelText: name, positioned: { left: pct(x, 960), top: pct(317, 540), width: 184, height: 184 } },
  { type: "Column", key: key + "Name", crossAxisAlignment: "center", positioned: { left: pct(x, 960), top: pct(505, 540), width: 184 },
    children: [{ type: "Text", key: key + "T", style: "label", bold: true, text: name }] },
];

/** The TV: the passport on the left; on the right the words, the green button and the two codes (nothing to open with the remote). */
function tv(lang) {
  const column = (key, positioned, children, extra) => ({ type: "Column", key, positioned, crossAxisAlignment: "stretch", ...extra, children });
  const right = (y) => ({ left: pct(500, 960), width: pct(412, 960), top: pct(y, 540) });
  return [
    // 620 wide: the glow is all but black at its sides and foot there, so no edge shows
    img("pwGlow", GLOW, "620:540", { positioned: at(0, 0, 620, 540) }),
    { type: "SingleChildScrollView", key: "paywall", gap: 0, positioned: FILL, children: [{ type: "Stack", key: "pwTv", children: [
      img("pwTvBox", CLEAR, "960:540"),
      passport(lang, { positioned: at(32, 41, 435, 500) }),
      // anchored by its foot: more lines grow upwards, never over the button
      column("pwWords", { left: pct(500, 960), width: pct(412, 960), bottom: pct(540 - 188, 540) }, [
        // broken after the comma, as drawn
      { type: "Text", key: "pwTitle", style: "h1", bold: true, text: T.es.title.replace(", ", ",\n"), textEn: T.en.title.replace(", ", ",\n") },
        text("pwBody", "body", "p"),
      ], { gap: 4 }),
      enterButton(lang, { autofocus: true, positioned: at(500, 196, 412, 58) }),
      column("pwHint", right(262), [text("pwEnterHint", "enterHint", "caption", { color: "muted", textAlign: "center" })]),
      column("pwScanBox", right(290), [text("pwScan", "scan", "label", { bold: true })]),
      ...qr("pwQr", KOFI, "Ko-fi", 500),
      ...qr("pwQr2", CAFECITO, "Cafecito", 714),
    ] }] },
  ];
}

/** The welcome screen: phone and TV. */
export function paywallView(ctx) {
  const onTv = !!ctx && ctx.device === "tv";
  const c = caps(ctx);
  const lang = isEs() ? 0 : 1;
  const bar = !onTv && !c.immersive;
  return { type: "Scaffold",
    ...(c.immersive ? { immersive: true } : {}),
    // TV: no app bar of the plugin's (Kino's own bar, with its close, is shown instead). Kino < 1.1.2 drops the D-pad focus
    // when the enter button turns busy and it lands on the screen's first stop: with the plugin's X there a second OK closed it.
    ...(bar ? { appBar: { type: "AppBar", title: "FYLMOTV", mergeWithKinoBar: true, dense: true,
      leading: { type: "IconButton", icon: "close", onPressed: "close_screen", labelText: "Cerrar", labelTextEn: "Close" } } } : {}),
    body: { type: "Stack", key: "pwRoot", ...(bar ? { flex: 1 } : {}), children: onTv ? tv(lang) : phone(ctx, c, lang) } };
}
