import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { scanMissingGlobals, missingGlobalLines } from "../sdk/sandbox.mjs";

// Kino runs plugin.js in QuickJS: no setTimeout, no Buffer, no fetch... Node has them, so unit tests can't catch a use.
test("plugin.js no usa globals que Kino no tiene (setTimeout, Buffer, fetch...)", () => {
  const hits = scanMissingGlobals(readFileSync(new URL("../plugin.js", import.meta.url), "utf8"));
  assert.deepEqual(missingGlobalLines(hits), []);
});
