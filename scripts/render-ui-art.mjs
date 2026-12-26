// Renders the small PNG pictures the Cine screens draw as data: images (Kino has no gradient, and no outlined text):
//   SCRIM_DOWN   1024 x 64   vertical ramp, transparent at the top to #0B0A10 at the bottom (phone hero, TV rows)
//   SCRIM_TOP    1024 x 64     vertical ramp, #0B0A10 (0.88) at the top to transparent at the bottom (TV: behind the top nav)
//   SCRIM_RIGHT  64 x 256    horizontal ramp, #0B0A10 at the left to transparent at the right (TV backdrop)
//   NUMBERS      "1" to "10" outlined digits (outline #10BD8E, fill #0B0A10), for the Top 10
// Node built-ins only (the welcome's lettered pictures, at the end, also need Chrome). Run `node scripts/render-ui-art.mjs` to rewrite
// src/ui/art.js and src/ui/artPass.js; the test compares art.js with this output.
// The scrims are wide (or tall) on purpose: Kino's Image has `cover` and `contain` but no stretch, and a ramp whose lines are all
// the same looks the same however `cover` crops it, so it fills any box.
import { deflateSync, inflateSync } from "node:zlib";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";

const BG = [0x0b, 0x0a, 0x10];
const OUTLINE = [0x10, 0xbd, 0x8e]; // the plugin's accent green

const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => {
  const head = Buffer.alloc(8); head.writeUInt32BE(data.length, 0); head.write(type, 4, "ascii");
  const tail = Buffer.alloc(4); tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, tail]);
};

/** An indexed PNG: `palette` = [[r,g,b,a], ...], `pixel(x, y)` = its index. 1, 2, 4 or 8 bits per pixel by the palette's size. */
function png(w, h, palette, pixel) {
  const bits = palette.length <= 2 ? 1 : palette.length <= 4 ? 2 : palette.length <= 16 ? 4 : 8;
  const stride = Math.ceil((w * bits) / 8);
  const raw = Buffer.alloc((stride + 1) * h);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    const line = Buffer.alloc(stride);
    for (let x = 0; x < w; x++) {
      const v = pixel(x, y);
      if (bits === 8) line[x] = v;
      else { const at = x * bits; line[at >> 3] |= v << (8 - bits - (at & 7)); }
    }
    // filter "Up" when the line equals the one above (a run of zeros deflates to almost nothing), else "None"
    const same = y > 0 && line.equals(prev);
    raw[y * (stride + 1)] = same ? 2 : 0;
    if (!same) line.copy(raw, y * (stride + 1) + 1);
    prev = line;
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = bits; ihdr[9] = 3;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr),
    chunk("PLTE", Buffer.from(palette.flatMap((c) => [c[0], c[1], c[2]]))), chunk("tRNS", Buffer.from(palette.map((c) => c[3]))),
    chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}
const dataUrl = (buf) => "data:image/png;base64," + buf.toString("base64");

/** A ramp of alpha over `stops` ([[position 0..1, alpha 0..1], ...]) in colour BG. `across`: along x (else along y). */
function ramp(w, h, stops, across, rgb = BG) {
  const at = (t) => {
    for (let i = 1; i < stops.length; i++) if (t <= stops[i][0]) { const [a, p] = stops[i - 1], [b, q] = stops[i]; return p + ((q - p) * (t - a)) / (b - a || 1); }
    return stops[stops.length - 1][1];
  };
  const n = across ? w : h;
  const alphas = Array.from({ length: n }, (_, i) => Math.round(at(n === 1 ? 0 : i / (n - 1)) * 255));
  const levels = [...new Set(alphas)].sort((a, b) => a - b);
  return png(w, h, levels.map((a) => [...rgb, a]), (x, y) => levels.indexOf(alphas[across ? x : y]));
}

// ---- the digits: strokes (centre lines in a 40 x 80 box) thickened to a rounded stroke, with an outline around ----
const R = 8; // half the stroke
const O = 3; // outline width
const S = 1.9; // pixels per unit
const PAD = R + O + 1;
const ADVANCE = 62; // from one digit to the next
const arc = (cx, cy, rx, ry, a0, a1, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180; return [cx + rx * Math.cos(a), cy - ry * Math.sin(a)]; });
const flip = (pts) => pts.map(([x, y]) => [40 - x, 80 - y]);
const SIX = [...arc(20, 58, 20, 58, 60, 180), ...arc(20, 58, 20, 22, 180, 540)];
const GLYPH = {
  0: [arc(20, 40, 20, 40, 0, 360, 40)],
  1: [[[24, 0], [24, 80]], [[24, 0], [6, 16]]],
  2: [[...arc(20, 22, 20, 22, 160, -35), [0, 80], [40, 80]]],
  3: [arc(20, 20, 17, 20, 150, -90), arc(20, 60, 20, 20, 90, -150)],
  4: [[[30, 80], [30, 0], [0, 56], [40, 56]]],
  5: [[[36, 2], [6, 2], [4, 36], ...arc(20, 58, 20, 22, 125, -150)]],
  6: [SIX],
  7: [[[0, 2], [40, 2], [14, 80]]],
  8: [arc(20, 20, 16, 18, 90, 450, 32), arc(20, 58, 20, 22, 90, 450, 32)],
  9: [flip(SIX)],
};
const dist = (px, py, [ax, ay], [bx, by]) => {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
};

/** The outlined digits of [text] ("1" to "10") as `{ url, aspect }`. */
function number(text) {
  const segs = [];
  [...text].forEach((ch, i) => { for (const line of GLYPH[ch]) for (let k = 1; k < line.length; k++) segs.push([[line[k - 1][0] + i * ADVANCE, line[k - 1][1]], [line[k][0] + i * ADVANCE, line[k][1]]]); });
  const w = Math.ceil((40 + (text.length - 1) * ADVANCE + 2 * PAD) * S), h = Math.ceil((80 + 2 * PAD) * S);
  const q = (v) => Math.round(Math.max(0, Math.min(1, v)) * 4); // quarters: the edge's anti-aliasing in 5 steps
  const cell = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ux = (x + 0.5) / S - PAD, uy = (y + 0.5) / S - PAD;
    let d = Infinity;
    for (const [a, b] of segs) d = Math.min(d, dist(ux, uy, a, b));
    cell[y * w + x] = q((R - d) * S + 0.5) * 5 + q((R + O - d) * S + 0.5);
  }
  const used = [...new Set(cell)].sort((a, b) => a - b);
  const palette = used.map((c) => {
    const f = Math.floor(c / 5) / 4, o = (c % 5) / 4;
    const a = f + (1 - f) * o;
    if (a === 0) return [0, 0, 0, 0];
    return [0, 1, 2].map((k) => Math.round((BG[k] * f + OUTLINE[k] * o * (1 - f)) / a)).concat(Math.round(a * 255));
  });
  return { url: dataUrl(png(w, h, palette, (x, y) => used.indexOf(cell[y * w + x]))), aspect: `${w}:${h}` };
}

/**
 * The TV entry of "Los mundos" (960 x 356 of a 960 x 540 screen, at a quarter): radial-gradient(circle at 73% 38%, #0c5a47, #000 58%),
 * clear at its foot so it meets the page with no line. 32 shades by 8 alphas: the 256 of an indexed PNG.
 */
function tvGlow() {
  const shade = (i) => [0x0c, 0x5a, 0x47].map((v) => Math.round((v * i) / 31));
  const palette = Array.from({ length: 256 }, (_, i) => [...shade(i >> 3), Math.round(((i & 7) * 255) / 7)]);
  const cx = 0.73 * 960, cy = 0.38 * 540, r = 0.58 * Math.hypot(cx, 540 - cy);
  return dataUrl(png(240, 89, palette, (x, y) => {
    const glow = 1 - Math.min(1, Math.hypot(x * 4 + 2 - cx, y * 4 + 2 - cy) / r);
    const solid = Math.min(1, (356 - (y * 4 + 2)) / 100);
    return (Math.round(glow * 31) << 3) | Math.round(Math.max(0, solid) * 7);
  }));
}

/** What src/ui/art.js holds. */
export function art() {
  const scrimDown = dataUrl(ramp(1024, 64, [[0, 0], [0.7, 1], [1, 1]], false));
  const scrimTop = dataUrl(ramp(1024, 64, [[0, 0.88], [0.55, 0.6], [1, 0]], false));
  const scrimRight = dataUrl(ramp(64, 256, [[0, 1], [0.38, 0.85], [0.7, 0], [1, 0]], true));
  const numbers = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"].map(number);
  return [
    "// Generated by scripts/render-ui-art.mjs (node scripts/render-ui-art.mjs). Do not edit by hand.",
    "// Kino draws no gradient and no outlined text: these are the small PNGs the Cine screens use instead (see brand.js).",
    `export const SCRIM_DOWN = ${JSON.stringify(scrimDown)};`,
    `export const SCRIM_TOP = ${JSON.stringify(scrimTop)};`,
    `export const SCRIM_RIGHT = ${JSON.stringify(scrimRight)};`,
    `export const TV_GLOW = ${JSON.stringify(tvGlow())};`,
    // the veil over the TV's faint backdrop: black, 0.67 at the top to 0.8 at the bottom
    `export const TV_VEIL = ${JSON.stringify(dataUrl(ramp(4, 64, [[0, 0.67], [1, 0.8]], false, [0, 0, 0])))};`,
    "export const NUMBERS = [",
    ...numbers.map((n) => `  [${JSON.stringify(n.url)}, ${JSON.stringify(n.aspect)}],`),
    "];",
    "",
  ].join("\n");
}

// ---- the welcome's lettered pictures (src/paywall.js): Chrome screenshots of one HTML sheet of fixed cells, into src/ui/artPass.js ----

const CHROME = process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const SCALE = 1.5; // pixels per dp: 2 doubles the bytes of the bundle

/** Chrome's screenshot (8-bit RGB or RGBA) as `{ w, h, px }`, px RGBA. */
function decode(buf) {
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20), bpp = buf[25] === 6 ? 4 : 3, stride = w * bpp;
  const idat = [];
  for (let at = 8; at < buf.length; at += 12 + buf.readUInt32BE(at)) if (buf.toString("ascii", at + 4, at + 8) === "IDAT") idat.push(buf.subarray(at + 8, at + 8 + buf.readUInt32BE(at)));
  const raw = inflateSync(Buffer.concat(idat));
  const data = Buffer.alloc(stride * h);
  const paeth = (a, b, c) => { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); return pa <= pb && pa <= pc ? a : pb <= pc ? b : c; };
  for (let y = 0; y < h; y++) for (let x = 0; x < stride; x++) {
    const filter = raw[y * (stride + 1)], at = y * stride + x;
    const a = x >= bpp ? data[at - bpp] : 0, b = y ? data[at - stride] : 0, c = y && x >= bpp ? data[at - stride - bpp] : 0;
    data[at] = raw[y * (stride + 1) + 1 + x] + [0, a, b, (a + b) >> 1, paeth(a, b, c)][filter];
  }
  const px = Buffer.alloc(w * h * 4, 255);
  for (let i = 0; i < w * h; i++) data.copy(px, i * 4, i * bpp, i * bpp + bpp);
  return { w, h, px };
}

/** The w x h (dp) cell of the sheet at [y0] dp, its colours cut to [max] by median cut (weighted by alpha-premultiplied colour). */
function crop(sheet, y0, w, h, max) {
  const W = Math.round(w * SCALE), H = Math.round(h * SCALE), seen = new Map(), keys = new Int32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = ((y + Math.round(y0 * SCALE)) * sheet.w + x) * 4;
    const a = sheet.px[i + 3], v = a ? [sheet.px[i], sheet.px[i + 1], sheet.px[i + 2], a] : [0, 0, 0, 0];
    const k = ((v[0] << 24) | (v[1] << 16) | (v[2] << 8) | v[3]) | 0;
    keys[y * W + x] = k;
    const e = seen.get(k);
    if (e) e.n++; else seen.set(k, { k, v, p: [(v[0] * a) / 255, (v[1] * a) / 255, (v[2] * a) / 255, a], n: 1 });
  }
  const spread = (box) => {
    let best = [0, 0];
    for (let c = 0; c < 4; c++) {
      let lo = 255, hi = 0;
      for (const e of box) { lo = Math.min(lo, e.p[c]); hi = Math.max(hi, e.p[c]); }
      if (hi - lo > best[0]) best = [hi - lo, c];
    }
    return best;
  };
  // the clear pixels keep an entry of their own, so nothing faint is averaged into them
  const boxes = [[...seen.values()].filter((e) => e.p[3]), [...seen.values()].filter((e) => !e.p[3])].filter((b) => b.length);
  const info = boxes.map(spread);
  while (boxes.length < max) {
    let at = -1;
    for (let i = 0; i < boxes.length; i++) if (boxes[i].length > 1 && (at < 0 || info[i][0] > info[at][0])) at = i;
    if (at < 0 || info[at][0] < 2) break;
    const c = info[at][1], box = boxes[at].sort((a, b) => a.p[c] - b.p[c]);
    const total = box.reduce((n, e) => n + Math.sqrt(e.n), 0);
    let cut = 0;
    for (let sum = 0; cut < box.length - 1 && sum < total / 2; cut++) sum += Math.sqrt(box[cut].n);
    const a = box.slice(0, cut || 1), b = box.slice(cut || 1);
    boxes[at] = a; info[at] = spread(a); boxes.push(b); info.push(spread(b));
  }
  const index = new Map();
  const palette = boxes.map((box, i) => {
    const n = box.reduce((s, e) => s + e.n, 0);
    for (const e of box) index.set(e.k, i);
    const p = [0, 1, 2, 3].map((c) => box.reduce((s, e) => s + e.p[c] * e.n, 0) / n);
    return p[3] < 1 ? [0, 0, 0, 0] : [...p.slice(0, 3).map((x) => Math.min(255, Math.round((x * 255) / p[3]))), Math.round(p[3])];
  });
  return dataUrl(png(W, H, palette, (x, y) => index.get(keys[y * W + x])));
}

const PASS = { w: 404, h: 464, max: 28 }, GO = { w: 200, h: 40, max: 8 };
const WORDS = [["PASAPORTE", "Empezar el viaje"], ["PASSPORT", "Start the trip"]]; // es, en
const stamp = (css, text) => `<div style="position:absolute;font-weight:800;border:3px solid currentColor;white-space:nowrap;opacity:.9;${css}">${text}</div>`;
const tilt = "transform:rotate(-3deg)";
/** The passport of the drawing: 286 x 398 at (59, 16) of its cell, the room around it for the stamps' corners and the shadow. */
const passport = (word, only) => `<div style="position:absolute;left:59px;top:16px;width:286px;height:398px;border-radius:20px;background:linear-gradient(150deg,#0f6b54,#06392d);border:2px solid #2fe0ad66;box-shadow:0 8px 0 #0007,0 16px 0 #0003;${tilt}"></div>
<div style="position:absolute;left:75px;top:32px;width:254px;height:366px;border-radius:12px;border:1px solid #9ff0d655;${tilt}"></div>
<div style="position:absolute;left:0;right:0;top:60px;text-align:center;${tilt}"><div style="font-size:13px;letter-spacing:5px;font-weight:700;color:#9ff0d6;visibility:${only ? "visible" : "hidden"}">${word}</div><div style="font-size:30px;font-weight:800;margin-top:4px">FYLMO<span style="color:#2fe0ad">TV</span></div>
<svg width="136" height="136" viewBox="0 0 136 136" style="margin:14px auto 0;display:block" fill="none" stroke="#9ff0d6" stroke-width="3"><circle cx="68" cy="68" r="56"/><ellipse cx="68" cy="68" rx="26" ry="56"/><path d="M12 68h112M20 40h96M20 96h96"/><path d="M56 50v36l30-18z" fill="#2fe0ad" stroke="none"/></svg></div>
${stamp("left:92px;top:294px;font-size:15px;color:#ffd36b;border-radius:8px;padding:4px 10px;transform:rotate(-14deg)", "K-DRAMAS")}
${stamp("left:206px;top:282px;width:92px;height:92px;border-radius:92px;font-size:15px;color:#ff8fa3;text-align:center;line-height:84px;transform:rotate(12deg)", "ANIME")}
${stamp("left:112px;top:344px;font-size:14px;color:#7fc4ff;border-radius:30px;padding:4px 12px;transform:rotate(6deg)", "MARVEL")}`;
/** The words of the big button, dark on its green: Kino draws a Text on a primary box in white only. */
const go = (text) => `<div style="text-align:center;font-size:18px;font-weight:700;line-height:40px;color:#00130d">${text}</div>`;

function lettered() {
  const list = [];
  let y = 0;
  const add = (size, html) => { list.push({ ...size, y, html }); y += size.h + 4; };
  add(PASS, passport(WORDS[0][0]));
  // the passport's word alone, on a clear cell of the same size: two whole passports would not fit the bundle
  for (const [word] of WORDS) add({ ...PASS, max: 8 }, `<style>.w${y} *{visibility:hidden}.w${y} .word{visibility:visible}</style><div class="w${y}">${passport(word, true).replace('<div style="font-size:13px', '<div class="word" style="font-size:13px')}</div>`);
  for (const [, text] of WORDS) add(GO, go(text));
  const dir = mkdtempSync(join(tmpdir(), "fy-art-"));
  writeFileSync(join(dir, "sheet.html"), `<!doctype html><meta charset="utf-8"><style>*{margin:0;box-sizing:border-box}body{font-family:"Segoe UI",Roboto,sans-serif;color:#fff;width:404px}</style>${
    list.map((c) => `<div style="position:absolute;left:0;top:${c.y}px;width:${c.w}px;height:${c.h}px;overflow:hidden">${c.html}</div>`).join("")}`);
  execFileSync(CHROME, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--default-background-color=00000000", `--force-device-scale-factor=${SCALE}`,
    `--window-size=500,${y}`, `--screenshot=${join(dir, "sheet.png")}`, pathToFileURL(join(dir, "sheet.html")).href], { stdio: "ignore" });
  const sheet = decode(readFileSync(join(dir, "sheet.png")));
  rmSync(dir, { recursive: true, force: true });
  return list.map((c) => crop(sheet, c.y, c.w, c.h, c.max));
}

/** What src/ui/artPass.js holds: [es, en] of each. */
export function passArt() {
  const [pass, es, en, goEs, goEn] = lettered();
  return [
    "// Generated by scripts/render-ui-art.mjs (node scripts/render-ui-art.mjs, needs Chrome). Do not edit by hand.",
    "// The welcome's passport, its word to lay over it and the words of its button, [es, en].",
    `export const PASSPORT = ${JSON.stringify(pass)};`,
    `export const PASSPORT_WORD = ${JSON.stringify([es, en])};`,
    `export const GO = ${JSON.stringify([goEs, goEn])};`,
    "",
  ].join("\n");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const ui = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "ui");
  writeFileSync(join(ui, "art.js"), art());
  writeFileSync(join(ui, "artPass.js"), passArt());
}
