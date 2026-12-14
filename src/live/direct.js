/** tv:direct:<url>  → stream directo sin resolver; la URL es el ref. */
export function resolveDirect(ref) {
  const url = String(ref || "").replace(/^tv:direct:/, "");
  if (!/^https?:\/\//i.test(url)) return Promise.resolve(null);
  return Promise.resolve({ url, mime: "application/x-mpegURL", expiresInSeconds: 3600 });
}
