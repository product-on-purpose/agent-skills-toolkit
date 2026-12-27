// what-it-is:   the test of the two retired options of `evaluate`
// what-it-does: gives --target-tier and --report=migration in both spellings, with and without a folder that could
//               confuse them, and checks that nothing runs, that the exit code is 2, and what the message says
// why:          "unknown flag" would exit 2 as well, so only the text of the message shows that somebody who has the
//               option in a script is told what to run instead (ADR 0067)
// used-by:      npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { retiredOptions } from "../../scripts/lib/gate-args.mjs";
import { libraryWith, ROOT, withFiles, withPlugin } from "./_tierless-plugin.mjs";

const evaluateIn = (cwd, ...args) => spawnSync(process.execPath, [path.join(ROOT, "scripts/evaluate.mjs"), ...args], { cwd, encoding: "utf8" });
// `evaluate`, because it takes a plugin, a single skill and a marketplace, as the two options did. `check` reads one plugin.
const TARGET_TIER = /^--target-tier is retired\b.*\bevaluate <folder> --profile house$/m;
const MIGRATION = /^--report=migration is retired\b.*\bevaluate <folder> --profile house$/m;

test("the command that replaces them shows the house rules a plugin, a single skill and a marketplace would have to fix", () => {
  const houseErrors = (...args) => {
    const report = JSON.parse(evaluateIn(ROOT, ...args, "--json").stdout);
    // The filter that the changelog gives to a script that used to read `blockedFindings`.
    const errors = (findings) => findings.filter((f) => f.effectiveSeverity === "error" && !f.suppressed && !f.operator).map((f) => f.reqId);
    return report.members ? report.members.map((m) => [m.result, m.errors > 0]) : errors(report.findings);
  };
  // S2 asks for a prefix. A plugin that declared the lowest tier was told so, as something that blocks the next one.
  const change = { "library.json": libraryWith((l) => { l.tier = "universal"; delete l.prefix; }) };
  withPlugin({ change }, (dir) => {
    assert.deepEqual(houseErrors(dir), [], "without the profile the house rules do not run");
    assert.deepEqual(houseErrors(dir, "--profile", "house"), ["S2"]);
    const catalogue = {
      ".claude-plugin/marketplace.json": JSON.stringify({ name: "c", metadata: { version: "1.0.0" }, plugins: [{ name: "a", source: { source: "url", url: "https://example.com/a.git" } }] }),
      "askit.marketplace.json": JSON.stringify({ members: { a: dir } }),
    };
    withFiles(catalogue, (market) => {
      assert.deepEqual(houseErrors(market), [["pass", false]]);
      assert.deepEqual(houseErrors(market, "--profile", "house"), [["fail", true]]);
    });
  });
  withFiles({ "a-skill/SKILL.md": "---\nname: a-skill\ndescription: Notes.\n---\n\n# A skill\n" }, (dir) => {
    const run = (...args) => JSON.parse(evaluateIn(dir, "a-skill", ...args, "--json").stdout).checks.filter((c) => c.kind === "house" && c.outcome !== "not-run").map((c) => c.reqId);
    assert.deepEqual([run(), run("--profile", "house")], [[], ["U5"]], "U5 is the one house rule that reads a single skill");
  });
});

test("--target-tier and --report=migration exit 2 and name the command to run instead, in both spellings", () => {
  withFiles({}, (cwd) => {
    // The value of --target-tier used to be read as a folder when the option was unknown, so one has that name.
    mkdirSync(path.join(cwd, "advanced"));
    for (const [message, ...args] of [
      [TARGET_TIER, "--target-tier=advanced"],
      [TARGET_TIER, "--target-tier", "advanced"],
      [TARGET_TIER, "--target-tier"],
      [TARGET_TIER, ".", "--target-tier", "gold"],
      [MIGRATION, "--report=migration"],
      [MIGRATION, "--report", "migration"],
      [MIGRATION, ".", "--report", "migration", "--format=md"],
    ]) {
      const r = evaluateIn(cwd, ...args);
      assert.equal(r.status, 2, args.join(" "));
      assert.match(r.stderr, message, args.join(" "));
      assert.equal(r.stdout, "", `${args.join(" ")}: nothing was evaluated`);
    }
  });
});

test("they are refused before the folder is looked for, and before any other option is", () => {
  withFiles({}, (cwd) => {
    const missing = evaluateIn(cwd, "no-such-folder", "--report=migration", "--target-tier=advanced");
    assert.equal(missing.status, 2);
    assert.match(missing.stderr, TARGET_TIER);
    assert.match(missing.stderr, MIGRATION);
    assert.doesNotMatch(missing.stderr, /no-such-folder/);
    const beside = evaluateIn(cwd, "--no-such-flag", "--report", "migration");
    assert.equal(beside.status, 2);
    assert.match(beside.stderr, MIGRATION);
    assert.doesNotMatch(beside.stderr, /unknown flag/, "that would say nothing about the option that is gone");
  });
});

test("the other report types and a folder named migration are not mistaken for them", () => {
  for (const argv of [[], ["migration"], ["--report=release"], ["--report", "review", "migration"], ["--profile", "house"]]) assert.deepEqual(retiredOptions(argv), [], argv.join(" "));
});
