import test from "node:test";
import assert from "node:assert/strict";
import { createCipheriv, randomBytes } from "node:crypto";
import { gzipSync } from "node:zlib";
import { openPart, cardsByTmdb } from "../scripts/gen-colecciones.mjs";

test("colecciones: una parte cifrada (AES-256-GCM, tag al final, gzip) se abre", () => {
  const key = randomBytes(32), iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  const ct = Buffer.concat([c.update(gzipSync(JSON.stringify({ v: 1, upsert: [{ id: "t:7", data: { k: "m", t: "X" } }] }))), c.final()]);
  const doc = openPart(Buffer.concat([ct, c.getAuthTag()]), key.toString("hex"), iv.toString("hex"));
  assert.equal(doc.upsert[0].id, "t:7");
});

test("colecciones: tmdb -> tarjeta por tipo, solo registros t: con tm; el primero gana", () => {
  const by = cardsByTmdb([
    { id: "t:10", data: { k: "m", t: "Casino Royale", tm: 36557, p: "/a.jpg", y: 2006 } },
    { id: "t:11", data: { k: "m", t: "Duplicado", tm: 36557 } },
    { id: "t:20", data: { k: "s", t: "Los Simpson", tm: 456, p: "https://x/p.jpg" } },
    { id: "v:10:0", data: { tm: 1 } },
    { id: "t:30", data: { k: "m", t: "Sin tmdb" } },
  ]);
  assert.deepEqual(by.m.get(36557), { id: "m10", ref: "m:10", title: "Casino Royale", kind: "movie", poster: "https://image.tmdb.org/t/p/w342/a.jpg", year: 2006 });
  assert.equal(by.s.get(456).ref, "s:20");
  assert.equal(by.s.get(456).poster, "https://x/p.jpg");
  assert.equal(by.m.size, 1);
});
