#!/usr/bin/env node
// Merges an M3U8 file into live-tv.json.gz and uploads it to the "live" GitHub release.
// Usage: node scripts/m3u-to-live.mjs <m3u-file> [--dry-run]
//
// Requires: gh CLI authenticated as xuper-plugin.

import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync, gunzipSync } from "node:zlib";
import { execSync } from "node:child_process";

const M3U = process.argv[2];
const DRY = process.argv.includes("--dry-run");
const REPO = "xuper-plugin/kino-plugin-fylmotv";
const RELEASE_TAG = "live";
const ASSET = "live-tv.json.gz";
const OUT = "live-tv.json.gz"; // written in cwd, then uploaded

if (!M3U) { console.error("Usage: node scripts/m3u-to-live.mjs <m3u-file> [--dry-run]"); process.exit(1); }

// ---- category map: M3U group-title → {id (without tv- prefix), title} ----
const CATS = {
  "новости":        { id: "noticias",       title: "TV · Noticias" },
  "спорт":          { id: "deportes",       title: "TV · Deportes" },
  "кино":           { id: "cine-tv",        title: "TV · Cine" },
  "музыка":         { id: "musica",         title: "TV · Música" },
  "детские":        { id: "infantil",       title: "TV · Infantil" },
  "познавательные": { id: "educativos",     title: "TV · Educativos" },
  "развлекательные":{ id: "entretenimiento",title: "TV · Entretenimiento" },
  "взрослые":       { id: "adultos",        title: "TV · Adultos" },
  "HD":             { id: "hd",             title: "TV · HD" },
  "HD Orig":        { id: "hd-orig",        title: "TV · HD Original" },
  "4K":             { id: "4k",             title: "TV · 4K" },
  "другие":         { id: "otros",          title: "TV · Otros" },
  "USA":            { id: "usa",            title: "TV · USA" },
  "moldovenească":  { id: "moldavia",       title: "TV · Moldavia" },
  "türk":           { id: "turco",          title: "TV · Turco" },
  "українські":     { id: "ucrania",        title: "TV · Ucrania" },
  "ישראלי":         { id: "israel",         title: "TV · Israel" },
  "Հայկական":       { id: "armenia",        title: "TV · Armenia" },
  "ქართული":        { id: "georgia",        title: "TV · Georgia" },
  "o'zbek":         { id: "uzbekistan",     title: "TV · Uzbekistán" },
  "azərbaycan":     { id: "azerbaiyan",     title: "TV · Azerbaiyán" },
  "қазақстан":      { id: "kazajistan",     title: "TV · Kazajistán" },
  "беларускія":     { id: "bielorrusia",    title: "TV · Bielorrusia" },
  "точик":          { id: "tayikistan",     title: "TV · Tayikistán" },
};

// ---- parse M3U8 ----
function parseM3u(text) {
  const lines = text.split(/\r?\n/);
  const channels = [];
  for (let i = 0; i < lines.length - 1; i++) {
    if (!lines[i].startsWith("#EXTINF")) continue;
    const info = lines[i];
    const url = lines[++i]?.trim();
    if (!url?.startsWith("http")) continue;
    const name = info.replace(/^#EXTINF:[^,]*,/, "").trim();
    const group = (/group-title="([^"]+)"/.exec(info) || [])[1] || "";
    const logo  = (/tvg-logo="([^"]+)"/.exec(info) || [])[1] || "";
    const cat = (CATS[group] || CATS["другие"]).id;
    channels.push({ ref: `tv:direct:${url}`, name, logo, cat });
  }
  return channels;
}

// ---- fetch existing JSON from release (gh CLI) ----
function fetchExisting() {
  try {
    const buf = execSync(`gh release download ${RELEASE_TAG} --repo ${REPO} --pattern ${ASSET} --output -`, { maxBuffer: 20 * 1024 * 1024 });
    return JSON.parse(gunzipSync(buf).toString("utf8"));
  } catch {
    console.warn("No existing release asset — starting fresh.");
    return null;
  }
}

// ---- main ----
const text = readFileSync(M3U, "utf8");
const newChannels = parseM3u(text);
console.log(`Parsed ${newChannels.length} channels from ${M3U}`);

const existing = fetchExisting();
const existingChannels = existing?.categories ? existing.channels : [];
const existingCats    = existing?.categories || [];

// merge categories: existing first, then new ones not yet present
const catById = new Map(existingCats.map(c => [c.id, c]));
const usedCatIds = new Set(newChannels.map(c => `tv-${c.cat}`));
for (const info of Object.values(CATS)) {
  const fullId = `tv-${info.id}`;
  if (usedCatIds.has(fullId) && !catById.has(fullId))
    catById.set(fullId, { id: fullId, title: info.title });
}

// merge channels: skip refs already in existing
const existingRefs = new Set(existingChannels.map(c => c.ref));
const toAdd = newChannels.filter(c => !existingRefs.has(c.ref));
console.log(`Adding ${toAdd.length} channels (${newChannels.length - toAdd.length} already present)`);

const result = { v: 1, kind: "tv", categories: [...catById.values()], channels: [...existingChannels, ...toAdd] };
const compressed = gzipSync(JSON.stringify(result));
writeFileSync(OUT, compressed);
console.log(`${OUT}: ${result.channels.length} channels total, ${(compressed.length / 1024).toFixed(1)} KB`);

if (DRY) { console.log("--dry-run: not uploading."); process.exit(0); }

// ---- upload ----
try {
  execSync(`gh release upload ${RELEASE_TAG} ${OUT} --repo ${REPO} --clobber`, { stdio: "inherit" });
  console.log("Uploaded.");
} catch (e) {
  console.error("Upload failed:", e.message);
  process.exit(1);
}
