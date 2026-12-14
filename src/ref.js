// Refs: tv:<id> | radio:<id> | m:<tmdbId> | s:<tmdbId> | e:<tmdbId>:<season>:<episode> | browse:<id>
export function parseRef(ref) {
  const [kind, ...p] = String(ref || "").split(":");
  if (kind === "e") return { kind, id: p[0], season: Number(p[1]), episode: Number(p[2]) };
  if (["tv", "radio", "m", "s", "browse", "col", "qf"].includes(kind) && p.length) return { kind, id: p.join(":") };
  return null;
}
