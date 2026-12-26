import { test } from "node:test";
import assert from "node:assert/strict";
import { declaresNoTier, TIER_NAME, TIER_ORDER, TIER_SUB } from "../../scripts/lib/retired-tier.mjs";
import * as old from "../../scripts/lib/tier.mjs";

// What is left of the retired tiers (ADR 0067). The names must not change, because files made by earlier
// versions hold them: an INDEX.md, and a README that states a level.

test("TIER_ORDER is universal, convergent, advanced", () => {
  assert.deepEqual(TIER_ORDER, ["universal", "convergent", "advanced"]);
});

test("each old level keeps its two display names", () => {
  assert.deepEqual(TIER_NAME, { universal: "Bronze", convergent: "Silver", advanced: "Gold" });
  assert.deepEqual(TIER_SUB, { universal: "Universal", convergent: "Convergent", advanced: "Advanced" });
});

test("declaresNoTier asks whether the field is there, not what it holds", () => {
  for (const tier of ["advanced", "banana", null, "", 3, undefined]) assert.equal(declaresNoTier({ data: { tier } }), false, `tier ${String(tier)}`);
  assert.equal(declaresNoTier({ data: { name: "x" } }), true);
  assert.equal(declaresNoTier({ data: null }), true, "no library.json has no field");
  assert.equal(declaresNoTier(undefined), true, "and neither has a single skill folder");
  assert.equal(declaresNoTier({ parseError: "bad json" }), false, "nobody can know what an unreadable file holds");
});

// These two go with lib/tier.mjs, when the report renderers that import it are gone.
test("the old module hands out the same names, and still maps a reqId to the level it belonged to", () => {
  assert.equal(old.TIER_ORDER, TIER_ORDER);
  assert.equal(old.TIER_NAME, TIER_NAME);
  assert.equal(old.TIER_SUB, TIER_SUB);
});

test("tierForReq maps prefixes correctly", () => {
  assert.equal(old.tierForReq(null), "universal");
  assert.equal(old.tierForReq("U1"), "universal");
  assert.equal(old.tierForReq("U8"), "universal");
  assert.equal(old.tierForReq("S1"), "convergent");
  assert.equal(old.tierForReq("G3"), "advanced");
  assert.equal(old.tierForReq("A2"), "advanced");
});
