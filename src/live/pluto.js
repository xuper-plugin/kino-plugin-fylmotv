const BOOT = "https://boot.pluto.tv/v4/start?appName=web&appVersion=9.1.0&deviceVersion=122.0.0&deviceModel=web&deviceMake=chrome&deviceType=web&clientModelNumber=1.0.0";
const STITCHER = "https://cfd-v4-service-channel-stitcher-use1-1.prd.pluto.tv"; // fallback if boot omits servers.stitcher

const uuid4 = () => "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
  const r = (Math.random() * 16) | 0;
  return (c === "x" ? r : (r & 3) | 8).toString(16);
});

// shortcut: stitcher path format (/v2/stitch/hls/channel/<id>/master.m3u8) is from observed Pluto web behaviour; verify on device.
export async function resolvePluto(mediaId, raw) {
  try {
    const id = String(raw?.pluto_id || raw?.id || String(mediaId || "").replace(/^pluto:/, "")).replace(/^pluto:/, "");
    if (!id) return null;
    const r = await kino.fetch(`${BOOT}&clientID=${uuid4()}`, { timeoutMs: 8000 });
    if (!r.ok) return null;
    const j = r.json();
    if (!j?.sessionToken) return null;
    const base = j.servers?.stitcher || STITCHER;
    const params = j.stitcherParams || "";
    const url = `${base}/v2/stitch/hls/channel/${encodeURIComponent(id)}/master.m3u8?${params}${params ? "&" : ""}jwt=${encodeURIComponent(j.sessionToken)}`;
    return { url, mime: "application/x-mpegURL", label: raw?.name };
  } catch {
    return null;
  }
}
