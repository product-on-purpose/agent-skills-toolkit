import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import path from "node:path";

const REPO = process.cwd();

// The toolkit passes its own check with the house rules on: its askit.config.json asks for them.
// execFileSync throws on any exit code but 0.
test("repo tier-report: passes all 35 rules, core and house, with no error and no warning", () => {
  const out = execFileSync(process.execPath, [path.join(REPO, "scripts/tier-report.mjs"), REPO, "--json"], { encoding: "utf8" });
  const t = JSON.parse(out);
  assert.equal(t.result, "pass");
  // "Pass" alone, and not "Pass with warnings", is also what says there is no warning.
  assert.equal(t.verdict, "Pass: 13 core rules, and all 22 house rules this plugin chose.");
});
