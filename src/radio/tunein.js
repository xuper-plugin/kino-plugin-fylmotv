// TuneIn station id (sNNN) -> direct stream. Never throws: any failure resolves to null.
const bad = (u) => !/^https?:\/\//i.test(u) || /cdn-cms\.tunein\.com/i.test(u); // geo-restriction notices live on cdn-cms

function firstUrl(text) {
  const t = String(text || "").trim();
  if (t.startsWith("{")) {
    const body = JSON.parse(t).body;
    return (Array.isArray(body) ? body : []).map((b) => b && b.url).find((u) => typeof u === "string" && u);
  }
  const pls = /^\s*File1\s*=\s*(\S+)/im.exec(t);
  if (pls) return pls[1];
  return t.split(/\r?\n/).map((l) => l.trim()).find((l) => l && !l.startsWith("#") && !l.startsWith("["));
}

export async function resolveRadio(id) {
  try {
    const r = await kino.fetch(`https://opml.radiotime.com/Tune.ashx?id=${encodeURIComponent(id)}&formats=mp3,aac&render=json`, { timeoutMs: 8000 });
    if (!r || !r.ok) return null;
    let url = firstUrl(await r.text());
    // The JSON may point at a playlist rather than the stream; follow one level.
    if (url && /\.(pls|m3u)(\?|$)/i.test(url) && !bad(url)) {
      const p = await kino.fetch(url, { timeoutMs: 8000 });
      url = p && p.ok ? firstUrl(await p.text()) : null;
    }
    if (!url || bad(url)) return null;
    return { url, mime: /\.m3u8(\?|$)/i.test(url) ? "application/x-mpegURL" : "audio/mpeg", label: id, expiresInSeconds: 3600 };
  } catch {
    return null;
  }
}
