import test from "node:test";
import assert from "node:assert/strict";
import { playlistNext, pickPreview, refOf } from "../scripts/gen-live.mjs";

test("gen-live: un master HLS lleva a su primera variante (relativa a la URL)", () => {
  const p = playlistNext("#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1\nlow/index.m3u8\n", "https://cdn.x/live/master.m3u8");
  assert.deepEqual(p, { master: true, next: "https://cdn.x/live/low/index.m3u8" });
});

test("gen-live: una media playlist lleva a su primer segmento; sin #EXTM3U no es HLS", () => {
  assert.deepEqual(playlistNext("#EXTM3U\n#EXTINF:6,\nseg1.ts\n", "https://cdn.x/a/i.m3u8"), { master: false, next: "https://cdn.x/a/seg1.ts" });
  assert.equal(playlistNext("<html>403</html>", "https://cdn.x/"), null);
});

test("gen-live: el preview pone fútbol primero, golf/críquet abajo, y solo canales con logo", () => {
  const tv = [
    { name: "Golf Channel", cat: "deportes", logo: "g" },
    { name: "Cricket Gold", cat: "deportes", logo: "c" },
    { name: "ESPN", cat: "deportes", logo: "e", country: "Estados Unidos" },
    { name: "TyC Sports", cat: "deportes", logo: null },
    { name: "Noticias 24", cat: "noticias", logo: "n" },
  ];
  const p = pickPreview(tv, [{ name: "Hot 97", logo: "h" }, { name: "Sin logo", logo: null }]);
  assert.deepEqual(p.tv.map((c) => c.name), ["ESPN", "Golf Channel", "Cricket Gold"]); // igual puntaje: orden original
  assert.deepEqual(p.radio.map((c) => c.name), ["Hot 97"]);
});

test("gen-live: refs de public8934 sin prefijos; los demás kind:media_id", () => {
  assert.equal(refOf({ provider: "public8934", kind: "tv", media_id: "public8934:espn", raw: JSON.stringify({ public_catalog_id: "public-ESPN.us" }) }), "tv:public8934:ESPN.us");
  assert.equal(refOf({ provider: "pluto", kind: "tv", media_id: "pluto:abc" }), "tv:pluto:abc");
});
