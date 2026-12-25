import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluate } from "../../scripts/evaluate.mjs";
import { runGate } from "../../scripts/check.mjs";
import { CHECKS, provenanceByReq } from "../../scripts/lib/registry.mjs";
import { edited, libraryWith, pluginFiles, withPlugin } from "./_tierless-plugin.mjs";

// ADR 0067, AC-1.10: the 22 house rules are off by default and none of them was lost. Each one is broken once,
// in an otherwise complete plugin outside this repository, and has to find its own defect in both ways a
// plugin can ask for it: with the whole `house` profile, and by name.

const SKILL = "skills/nb-tidy/SKILL.md";
const json = (value) => JSON.stringify(value, null, 2) + "\n";
const hooksWith = (change) => { const data = JSON.parse(pluginFiles()["hooks/hooks.json"]); change(data); return { "hooks/hooks.json": json(data) }; };

/** One defect per house rule. `severity` is the severity the rule has when a plugin simply selects `house`. */
const DEFECTS = {
  U1: { change: { "library.json": libraryWith((d) => { delete d.description; }) }, says: /"description"/ },
  U2: { change: { "AGENTS.md": null }, says: /AGENTS\.md is required/ },
  U5: { change: edited(SKILL, /description: .*/.exec(pluginFiles()[SKILL])[0], "description: Something about notebooks, and about other pages that people write by hand."), says: /description scores/, severity: "warn", reindex: true },
  U16: { change: edited(SKILL, "name: nb-tidy\n", "name: nb-tidy\nversion: 1.0.0\n"), says: /declares "version" at the top level/ },
  S1: { change: { "library.json": libraryWith((d) => { delete d["agent-targets"]; }) }, says: /agent-targets/ },
  S2: { change: { "library.json": libraryWith((d) => { delete d.prefix; }) }, says: /prefix/ },
  S3: { change: { "commands/nb-extra.md": "---\ndescription: Tidy one page.\nmaps-to: nb-tidy\n---\nUse the nb-tidy skill.\n" }, says: /nb-extra/ },
  S4: { change: { "agents/_chain-permitted.yaml": "nb-tidy:\n  - nb-checker\n  - nb-nobody\n" }, says: /nb-nobody/ },
  S5: { change: { "_workflows/nb-weekly.md": "---\nname: nb-weekly\ndescription: Checks every notebook once a week.\nsteps:\n  - skill: nb-missing\n---\n# Weekly check\n" }, says: /nb-missing/ },
  S6: { change: { ".codex-plugin/plugin.json": null }, says: /\.codex-plugin\/plugin\.json/ },
  S7: { change: edited("commands/nb-tidy.md", "maps-to: nb-tidy\n", ""), says: /maps-to/ },
  S8: { change: { "library.json": libraryWith((d) => { d.components.skills[0].status = "experimental"; }) }, says: /declares status "experimental"/ },
  G1: { change: hooksWith((d) => { delete d.hooks.PostToolUse[0].matcher; }), says: /matcher/ },
  G2: { change: edited(".github/workflows/ci.yml", "npx agent-skills-toolkit check .", "echo done"), says: /none runs the conformance gate/ },
  G3: { change: { "evals/chain.eval.json": json({ covers: { hook: "PostToolUse" }, cases: [{ id: "a", prompt: "p", expect: "e" }] }) }, says: /nb-tidy -> nb-checker/ },
  G4: { change: { "INDEX.md": "# notebook-tools\n\nWritten by hand.\n" }, says: /INDEX\.md is out of date/ },
  G5: { change: { "RELEASE-NOTES.md": null }, says: /RELEASE-NOTES\.md is missing/ },
  G6: { change: { "library.json": libraryWith((d) => { d.components.subagents[0].status = "deprecated"; }) }, says: /deprecated-by/ },
  G7: { change: edited("docs/reference/skills.md", "audience: both\n", ""), says: /audience/ },
  G8: { change: edited("hooks/README.md", "- `note.mjs` - prints a reminder after a notebook is written\n", ""), says: /note\.mjs/ },
  G9: { change: edited("hooks/note.mjs", "// why:          people forget to run the checker\n", ""), says: /why/ },
  G10: { change: { "docs/tutorials": null }, says: /docs\/tutorials/ },
};

const outcome = (report, reqId) => report.checks.find((c) => c.reqId === reqId).outcome;

test("the complete plugin passes all 35 rules, so each defect below is the only thing wrong with it", () => {
  withPlugin({}, (dir) => {
    const r = evaluate(dir, { profile: "house" });
    assert.deepEqual(r.findings, []);
    assert.equal(r.result, "pass");
    assert.match(r.verdict, /^Pass: 13 core rules, and all 22 house rules this run chose\.$/);
  });
});

test("every house rule has a defect here, and nothing else does", () => {
  const house = CHECKS.map((m) => m.meta.reqId).filter((id) => provenanceByReq().get(id) === "house");
  assert.deepEqual(Object.keys(DEFECTS).sort(), house.sort());
});

for (const [reqId, { change, says, severity = "error", reindex }] of Object.entries(DEFECTS)) {
  test(`${reqId}: off by default, found at its normal severity under house, and fails when named`, () => {
    withPlugin({ change, reindex }, (dir) => {
      const plain = evaluate(dir);
      assert.equal(outcome(plain, reqId), "not-run", "by default the rule did not run, and the report says so");
      assert.equal(plain.result, "pass");

      const full = evaluate(dir, { profile: "house" });
      const hit = full.findings.find((f) => f.reqId === reqId && says.test(f.message));
      assert.ok(hit, `no ${reqId} finding says ${says}; got: ${full.findings.map((f) => `${f.reqId} ${f.message}`).join(" | ")}`);
      assert.equal(hit.effectiveSeverity, severity);
      const gate = runGate(dir, undefined, { profile: "house" });
      assert.equal(gate.exitCode, severity === "error" ? 1 : 0);
      assert.equal(gate.result, full.result, "check and evaluate agree");
    });
    withPlugin({ change, reindex, config: { rules: { [reqId]: "error" } } }, (dir) => {
      const gate = runGate(dir);
      assert.equal(gate.exitCode, 1);
      const failing = gate.findings.filter((f) => f.effectiveSeverity === "error");
      assert.deepEqual([...new Set(failing.map((f) => f.reqId))], [reqId], "only the rule that was named ran, beside the core rules");
      assert.match(evaluate(dir).verdict, /^Fail: 13 core rules, and 1 house rule this plugin chose\. 21 house rules not run\.$/);
    });
  });
}
