import { test } from "node:test";
import assert from "node:assert/strict";
import { TIER_ORDER, tierForReq } from "../../scripts/lib/tier.mjs";

test("TIER_ORDER is universal, convergent, advanced", () => {
  assert.deepEqual(TIER_ORDER, ["universal", "convergent", "advanced"]);
});

test("tierForReq maps prefixes correctly", () => {
  assert.equal(tierForReq(null), "universal");
  assert.equal(tierForReq("U1"), "universal");
  assert.equal(tierForReq("U8"), "universal");
  assert.equal(tierForReq("S1"), "convergent");
  assert.equal(tierForReq("G3"), "advanced");
  assert.equal(tierForReq("A2"), "advanced");
});
