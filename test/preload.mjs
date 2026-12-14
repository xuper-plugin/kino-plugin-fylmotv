// The existing tests exercise the plugin as a supporter's: every kino a test installs reports a verified supporter, unless the
// test sets globalThis.__realSupporter (the paywall tests do); and the home's "add to home screen" card as already answered, unless
// the test sets globalThis.__realPin.
let current;
Object.defineProperty(globalThis, "kino", {
  configurable: true,
  get: () => current,
  set(v) {
    if (!v || !v.storage) { current = v; return; }
    const get = v.storage.get;
    current = { ...v, storage: { ...v.storage, get: (k) => (k === "supporter" && !globalThis.__realSupporter ? { at: 1 } : k === "pinAsked" && !globalThis.__realPin ? "1" : get(k)) } };
  },
});
