// Refs: tv:<id> | radio:<id> | m:<tmdbId> | s:<tmdbId> | e:<tmdbId>:<season>:<episode> | browse:<id>
export function parseRef(ref) {
  const [kind, ...p] = String(ref || "").split(":");
  if (kind === "e") return { kind, id: p[0], season: Number(p[1]), episode: Number(p[2]) };
  if (["tv", "radio", "m", "s", "browse"].includes(kind) && p.length) return { kind, id: p.join(":") };
  return null;
}

// Stubs: se implementan en tareas siguientes.
export async function home() { return []; }
export async function browse() { return { items: [], next: null }; }
export async function search() { return []; }
export async function details() { return null; }
export async function episodes() { return []; }
export async function resolve() { return null; }
export async function screen() { return null; }
export async function screenEvent() { return null; }

// Capability "channels" (stubs).
export async function liveCategories() { return []; }
export async function liveChannels() { return []; }
export async function section() { return []; }
