// TV provider public8934: Stremio IPTV addons, /stream/tv/<public_catalog_id>.json (spec §7.4).
import { makeStremio } from "./stremio.js";

const addons = makeStremio({ id: "public8934", hosts: ["https://ip-tv.hatip.dev", "https://fayatv.stravo.site/d"] });

export async function resolvePublicIptv(mediaId, raw) {
  const id = (raw && raw.public_catalog_id) || String(mediaId || "").replace(/^(?:tv:)?public8934[:/]/, "");
  return id ? addons.resolve(id) : null;
}
