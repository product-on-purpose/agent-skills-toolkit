// what-it-is:   the pin of the two text formats that other repositories read
// what-it-does: reads the text output of the evaluate and the check command the way those repositories do, and compares
//               what it read with the JSON report of the same run
// why:          a release script elsewhere counts `[warn] <RULE>:` lines and the totals line of a run. It stops working,
//               or compares nothing, when either line changes, and no test of this repository would notice
// used-by:      npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { edited, libraryWith, ROOT, withPlugin } from "./_tierless-plugin.mjs";

// The patterns of the reader, as they are over there: the totals are a whole line, and a warning names its rule.
const TOTALS = /^(\d+) error\(s\), (\d+) warning\(s\)\.$/;
const WARNING = /^\s*\[warn\]\s+([A-Z]+\d+):/;

const run = (script, ...args) => {
  const r = spawnSync(process.execPath, [path.join(ROOT, "scripts", `${script}.mjs`), ...args], { encoding: "utf8" });
  return { status: r.status, lines: r.stdout.split(/\r?\n/), text: r.stdout };
};
const SKILL = "skills/nb-tidy/SKILL.md";
const CASES = {
  clean: [{}, [], { errors: 0, warns: 0 }],
  "an error and a warning": [{ change: { ...edited(SKILL, "references/headings.md", "references/gone.md"), "RELEASE-NOTES.md": null }, config: { rules: { G5: "warn", G8: "warn" } } }, [], { errors: 1, warns: 1 }],
  "every house rule": [{ change: { "RELEASE-NOTES.md": null, "INDEX.md": null }, config: { rules: { G4: "warn" } } }, ["--profile", "house"], null],
};

test("the lines about a level and about the two kinds of error are gone from the text of both commands", () => {
  // Version 1.24.0 printed them for a plugin with a tier. The line to read now starts with the result.
  for (const tier of ["advanced", "universal"]) withPlugin({ change: { "library.json": libraryWith((l) => { l.tier = tier; }) } }, (dir) => {
    for (const script of ["check", "evaluate"]) {
      const { text, lines } = run(script, dir);
      assert.doesNotMatch(text, /^\s*(Tier:|Real issues|Profile conformance)/m, `${script}, ${tier}`);
      assert.equal(lines.filter((l) => /^(Pass|Pass with warnings|Fail|Could not run): /.test(l)).length, 1, `${script}, ${tier}`);
    }
  });
});

/** How each command starts the line of a finding. The one of `check` also names the check and says where the rule comes from. */
const START = {
  evaluate: (f) => `  [${f.effectiveSeverity}] ${f.reqId}: ${f.message}`,
  check: (f) => `  [${f.effectiveSeverity}/${f.provenance}] ${f.check} (${f.reqId}): ${f.message}`,
};
const FINDING = /^ {2}\[(error|warn)(\/[a-z-]+)?\] /;

for (const [script, form] of [["evaluate", "  [severity] RULE: message"], ["check", "  [severity/provenance] check (RULE): message"]]) {
  test(`${script} prints each finding as "${form}", and "N error(s), N warning(s)." on a line of its own`, () => {
    for (const [name, [plugin, args, expected]] of Object.entries(CASES)) {
      withPlugin(plugin, (dir) => {
        const { lines, status } = run(script, dir, ...args);
        const report = JSON.parse(run(script, dir, ...args, "--json").text);
        const live = report.findings.filter((f) => !f.suppressed && f.effectiveSeverity !== "off");
        const counts = script === "check" ? { errors: report.errorCount, warns: report.warnCount } : { errors: report.summary.errors, warns: report.summary.warns };
        if (expected) assert.deepEqual(counts, expected, `the control: ${name}`);
        else assert.ok(counts.errors + counts.warns >= 2, `the control: ${name}`);

        const totals = lines.filter((l) => TOTALS.test(l));
        assert.deepEqual(totals, [`${counts.errors} error(s), ${counts.warns} warning(s).`], `${name}: exactly one line of totals`);
        assert.equal(status, counts.errors > 0 ? 1 : 0, name);

        const found = lines.filter((l) => FINDING.test(l));
        assert.equal(found.length, live.length, `${name}: one line for each finding`);
        for (const f of live) assert.ok(found.some((l) => l.startsWith(START[script](f))), `${name}: ${f.reqId}`);
        if (script === "evaluate") assert.deepEqual(lines.map((l) => l.match(WARNING)?.[1]).filter(Boolean).sort(), live.filter((f) => f.effectiveSeverity === "warn").map((f) => f.reqId).sort(), `${name}: the warnings, by rule`);
      });
    }
  });
}

test("a problem with the run is not printed in the form of a finding about the plugin", () => {
  withPlugin({ config: { profile: "hosue" } }, (dir) => {
    for (const script of ["evaluate", "check"]) {
      const { lines, status, text } = run(script, dir);
      assert.equal(status, 2, script);
      assert.match(text, /hosue/, `the control: ${script} says what is wrong`);
      assert.deepEqual(lines.filter((l) => FINDING.test(l)), [], script);
      assert.equal(lines.filter((l) => TOTALS.test(l)).length, 1, `${script} still prints its totals`);
    }
  });
});
