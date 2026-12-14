import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as plugin from "../src/plugin.js";

const m = JSON.parse(readFileSync(new URL("../kino-plugin.json", import.meta.url), "utf8"));

test("manifest", () => {
  assert.equal(m.id, "fylmotv");
  assert.equal(m.name, "FYLMOTV");
  assert.equal(m.author, "xuper-plugin");
  for (const c of "home,browse,search,resolve,episodes,screen,catalog,channels".split(",")) assert.ok(m.capabilities.includes(c), c);
  for (const c of ["movies", "series", "live"]) assert.ok(m.categories.includes(c), c);
  assert.equal(m.catalogLarge, true);
  assert.equal(m.consumes.resolver.repo, "xuper-plugin/kino-plugin-kino-resolver");
  assert.ok(m.theme.accent.includes("#10bd8e") && m.color.includes("#10bd8e"));
});

test("exports", () => {
  for (const f of "home,browse,search,details,episodes,resolve,screen,screenEvent".split(",")) assert.equal(typeof plugin[f], "function", f);
});

test("manifest: fetchHosts, sin tmdbKey ni hosts muertos, 0.3.0", () => {
  assert.equal(m.fetchHosts, "any");
  assert.equal(m.version, "0.3.0");
  assert.equal(m.secrets, undefined);
  assert.ok(!m.hosts.includes("api.themoviedb.org") && !m.hosts.includes("fayatv.stravo.site") && m.hosts.includes("image.tmdb.org"));
});
test("parseRef", () => {
  assert.deepEqual(plugin.parseRef("e:12:1:3"), { kind: "e", id: "12", season: 1, episode: 3 });
  assert.equal(plugin.parseRef("tv:abc").kind, "tv");
  assert.equal(plugin.parseRef("x:1"), null);
});
