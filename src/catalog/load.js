// Imports the published catalog (index-v2.json, unencrypted gzip parts) through kino.catalog.importFile, once per base:
// {tag, checkedAt} is cached in kino.storage; the index is re-read at most every 6 h and only if the catalog is still there.
const INDEX_V2_URL = "https://github.com/xuper-plugin/kino-plugin-fylmotv/releases/download/catalog/index-v2.json";
const KEY = "catalogBase";
const POLL_MS = 500;
const FRESH_MS = 6 * 3600 * 1000;

let inflight; // Kino rejects a 2nd import with `busy`: concurrent callers share one run

export function ensureCatalog() {
  return (inflight ||= run().finally(() => { inflight = undefined; }));
}

function saved() {
  try { const v = kino.storage.get(KEY); const o = typeof v === "string" ? JSON.parse(v) : v; return o && typeof o.tag === "string" ? o : null; } catch { return null; }
}

async function run() {
  const prev = saved();
  const have = !!prev && (await kino.catalog.count()) > 0;
  if (have && Date.now() - (prev.checkedAt || 0) < FRESH_MS) return;
  let ix, tag;
  try {
    const r = await kino.fetch(INDEX_V2_URL, { timeoutMs: 8000 });
    if (!r.ok) throw new Error(`catalog index HTTP ${r.status}`);
    ix = r.json();
    if (!ix || ix.schema !== 2 || !ix.base || !Array.isArray(ix.base.parts)) throw new Error("bad catalog index");
    tag = `${ix.base.id}:${ix.base.parts.map((p) => p.sha256).join(",")}`;
  } catch (e) {
    if (have) return; // offline / GitHub down: keep serving what is imported
    throw e;
  }
  const done = () => kino.storage.set(KEY, JSON.stringify({ tag, checkedAt: Date.now() }));
  if (have && prev.tag === tag) return done();
  if (prev && prev.tag !== tag) await kino.catalog.clear();
  for (const p of ix.base.parts) {
    const { job } = await kino.catalog.importFile({ url: p.url, sha256: p.sha256, gzip: true });
    for (;;) {
      const st = await kino.catalog.importStatus(job);
      if (st.state === "done") break;
      if (st.state === "failed") throw Object.assign(new Error(st.error?.message || "import failed"), { code: st.error?.code });
      await kino.sleep(POLL_MS);
    }
  }
  done();
}
