// Imports the published catalog (index-v2.json, unencrypted gzip parts) through kino.catalog.importFile, once per base:
// the base id + part hashes are cached in kino.storage, so later calls are a single index read.
const INDEX_V2_URL = "https://github.com/xuper-plugin/kino-plugin-fylmotv/releases/download/catalog/index-v2.json";
const KEY = "catalogBase";
const POLL_MS = 500;

export async function ensureCatalog() {
  const r = await kino.fetch(INDEX_V2_URL, { timeoutMs: 8000 });
  if (!r.ok) throw new Error(`catalog index HTTP ${r.status}`);
  const ix = r.json();
  if (!ix || ix.schema !== 2 || !ix.base || !Array.isArray(ix.base.parts)) throw new Error("bad catalog index");
  const tag = `${ix.base.id}:${ix.base.parts.map((p) => p.sha256).join(",")}`;
  if (kino.storage.get(KEY) === tag) return;
  for (const p of ix.base.parts) {
    const { job } = await kino.catalog.importFile({ url: p.url, sha256: p.sha256, gzip: true });
    for (;;) {
      const st = await kino.catalog.importStatus(job);
      if (st.state === "done") break;
      if (st.state === "failed") throw Object.assign(new Error(st.error?.message || "import failed"), { code: st.error?.code });
      await kino.sleep(POLL_MS);
    }
  }
  kino.storage.set(KEY, tag);
}
