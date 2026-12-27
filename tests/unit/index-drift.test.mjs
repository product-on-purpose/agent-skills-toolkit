import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadPlugin } from "../../scripts/lib/load-plugin.mjs";
import { check, meta } from "../../scripts/checks/index-drift.mjs";
import { runGate } from "../../scripts/check.mjs";

const FIXTURES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../fixtures");
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

test("meta declares G4, a house rule", () => {
  assert.equal(meta.reqId, "G4");
  assert.equal(meta.provenance, "house");
});

test("index-stale fixture: a hand-edited INDEX that differs from gen-index is a G4 error", () => {
  const r = check(loadPlugin(path.join(FIXTURES, "anti/index-stale")));
  assert.ok(r.some((f) => f.reqId === "G4" && /out of date/.test(f.message)));
});

test("a tier that is no text cannot stop the check of a stale INDEX.md, or the whole run", () => {
  // The house rules run before the core-only profile drops their findings, so this once ended every check with a stack trace.
  for (const tier of [{ toString: null }, ["advanced"], "constructor", 5, null]) {
    const ctx = loadPlugin(path.join(FIXTURES, "anti/index-stale"));
    ctx.library.data.tier = tier;
    assert.deepEqual(check(ctx).map((f) => [f.reqId, /out of date/.test(f.message)]), [["G4", true]], JSON.stringify(tier));
    assert.equal(typeof runGate(ctx.root, ctx).result, "string", JSON.stringify(tier));
  }
});

test("a plugin with no INDEX.md is a G4 error", () => {
  const r = check(loadPlugin(path.join(FIXTURES, "golden/minimal-skill")));
  assert.ok(r.some((f) => f.reqId === "G4" && /missing/.test(f.message)));
});

test("the toolkit's INDEX.md matches gen-index (generated) -> no G4 findings", () => {
  assert.deepEqual(check(loadPlugin(REPO_ROOT)), []);
});
