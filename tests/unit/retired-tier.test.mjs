import { test } from "node:test";
import assert from "node:assert/strict";
import { declaresNoTier, TIER_NAME, TIER_ORDER } from "../../scripts/lib/retired-tier.mjs";

// What is left of the retired tiers (ADR 0067). The names must not change, because an INDEX.md made by an
// earlier version holds them.

test("TIER_ORDER is universal, convergent, advanced", () => {
  assert.deepEqual(TIER_ORDER, ["universal", "convergent", "advanced"]);
});

test("each old level keeps its display name", () => {
  assert.deepEqual(TIER_NAME, { universal: "Bronze", convergent: "Silver", advanced: "Gold" });
});

test("declaresNoTier asks whether the field is there, not what it holds", () => {
  for (const tier of ["advanced", "banana", null, "", 3, undefined]) assert.equal(declaresNoTier({ data: { tier } }), false, `tier ${String(tier)}`);
  assert.equal(declaresNoTier({ data: { name: "x" } }), true);
  assert.equal(declaresNoTier({ data: null }), true, "no library.json has no field");
  assert.equal(declaresNoTier(undefined), true, "and neither has a single skill folder");
  assert.equal(declaresNoTier({ parseError: "bad json" }), false, "nobody can know what an unreadable file holds");
});
