import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { evaluate } from "../../scripts/evaluate.mjs";
import { runGate } from "../../scripts/check.mjs";
import { evaluateMarketplace } from "../../scripts/lib/marketplace/evaluate-marketplace.mjs";
import { CHECKS, provenanceByReq } from "../../scripts/lib/registry.mjs";
import { describeRules, tierRetirementNotice } from "../../scripts/lib/run-result.mjs";
import { configFrom } from "../../scripts/lib/config.mjs";
import { renderMarkdown } from "../../scripts/lib/report-render.mjs";
import { buildConditional } from "../../scripts/evaluate.mjs";
import { edited, libraryWith, pluginFiles, ROOT, withFiles, withPlugin } from "./_tierless-plugin.mjs";

// ADR 0067: what a plugin gets when it declares no tier. The criteria named here are in
// docs/internal/release-plans/plan_retire-the-tiers/RELEASE-PLAN.md.

const SKILL = "skills/nb-tidy/SKILL.md";
const BROKEN_LINK = edited(SKILL, "references/headings.md", "references/gone.md");
const cliIn = (cwd, script, ...args) => {
  try { return { code: 0, out: execFileSync(process.execPath, [path.join(ROOT, "scripts", script), ...args], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }) }; }
  catch (e) { return { code: e.status, out: String(e.stdout) }; }
};
const cli = (...args) => cliIn(undefined, ...args);
const ran = (report) => report.checks.filter((c) => c.outcome !== "not-run").map((c) => c.reqId).sort();
const CORE = CHECKS.map((m) => m.meta.reqId).filter((id) => provenanceByReq().get(id) !== "house").sort();

test("AC-1.1: with no tier and no config, only the core rules run and a sound plugin passes", () => {
  assert.equal(CORE.length, 13, "ADR 0067 names 13 core rules");
  withPlugin({}, (dir) => {
    const r = evaluate(dir);
    assert.deepEqual(ran(r), CORE);
    assert.equal(r.verdict, "Pass: 13 core rules. 22 house rules not run.");
    assert.equal(cli("check.mjs", dir).code, 0);
  });
});

test("AC-1.1: the same plugin with a broken link fails, and U6 is named", () => {
  withPlugin({ change: BROKEN_LINK }, (dir) => {
    const { code, out } = cli("check.mjs", dir);
    assert.equal(code, 1);
    assert.match(out, /\(U6\)/);
    assert.match(out, /^Fail: 13 core rules\. 22 house rules not run\.$/m);
  });
});

/** The verdict of every entry point that can check one plugin, by name. */
function verdicts(dir) {
  const parse = (script, ...args) => JSON.parse(cli(script, dir, "--json", ...args).out);
  const check = parse("check.mjs");
  const report = evaluate(dir);
  const tier = parse("tier-report.mjs");
  const member = withFiles({ ".claude-plugin/marketplace.json": JSON.stringify({ name: "c", plugins: [{ name: "notebook-tools", version: "1.2.0", source: "./m" }] }), "askit.marketplace.json": JSON.stringify({ members: { "notebook-tools": dir } }) },
    (root) => evaluateMarketplace(root).members[0]);
  return {
    "check (which the GitHub Action runs)": [check.result, check.verdict],
    evaluate: [report.result, report.verdict],
    "tier-report": [tier.result, tier.verdict],
    // The marketplace report states a member's result and its rules in two columns instead of one sentence.
    marketplace: [member.result, check.verdict.includes(member.rules) ? check.verdict : `rules: ${member.rules}`],
  };
}

for (const [name, options] of Object.entries({
  "no configuration": {},
  "three house rules by name": { config: { rules: { G4: "error", S3: "warn", U5: "warn" } } },
  "the house profile": { config: { profile: "house" } },
  "the older profile name": { config: { profile: "plain-plugin" } },
  "published-verdict mode with a core rule switched off": { config: { mode: "published-verdict", rules: { U6: "off" } } },
  "a core rule switched off": { config: { rules: { U7: "off" } } },
  "a failing plugin": { change: BROKEN_LINK },
})) {
  test(`AC-1.3: every entry point picks the same rules - ${name}`, () => {
    withPlugin(options, (dir) => {
      const all = verdicts(dir);
      const [first] = Object.values(all);
      for (const [entry, got] of Object.entries(all)) assert.deepEqual(got, first, entry);
    });
  });
}

test("AC-1.9: every rule has exactly one outcome, and the counts a report shows add up to 35", () => {
  // Three inputs that between them produce five of the six outcomes; the sixth needs a pinned edition.
  const pinned = { change: { "library.json": libraryWith((d) => { d.standard = "0.9"; }), ...edited(SKILL, "name: nb-tidy\n", "name: nb-tidy\nversion: 1.0.0\n") }, config: { profile: "house" } };
  const seen = new Set();
  for (const options of [{}, { change: BROKEN_LINK, config: { rules: { U5: "warn" } } }, pinned]) {
    withPlugin(options, (dir) => {
      const r = evaluate(dir);
      assert.equal(r.checks.length, 35);
      assert.equal(new Set(r.checks.map((c) => c.reqId)).size, 35);
      const counts = {};
      for (const c of r.checks) { counts[c.outcome] = (counts[c.outcome] ?? 0) + 1; seen.add(c.outcome); }
      const md = renderMarkdown(r, { library: null, conditional: buildConditional(dir), date: "2026-12-25", exitCode: 0 });
      const stated = /^Of 35 rules: (.*)\.$/m.exec(md)[1].split(", ").map((part) => Number(part.split(" ")[0]));
      assert.equal(stated.reduce((a, b) => a + b, 0), 35);
      assert.deepEqual(stated.sort(), Object.values(counts).sort(), "each outcome that occurs is shown, and no other");
    });
  }
  assert.deepEqual([...seen].sort(), ["fail", "not-applicable", "not-run", "pass", "waived-by-pin", "warn"].filter((o) => seen.has(o)).sort());
  for (const outcome of ["fail", "not-applicable", "not-run", "pass", "waived-by-pin"]) assert.ok(seen.has(outcome), `no input produced ${outcome}`);
});

test("AC-1.9: a report about a plugin that declares a tier does not call a switched-off rule a pass", () => {
  const declaring = { "library.json": libraryWith((d) => { d.tier = "universal"; }) };
  withPlugin({ change: { ...BROKEN_LINK, ...declaring }, config: { rules: { U6: "off" } } }, (dir) => {
    for (const format of ["md", "html"]) {
      const { out } = cli("evaluate.mjs", dir, "--format", format);
      if (format === "md") {
        assert.match(out, /^### Rules not run \(23\)\n\n.*\bU6 \(reference-links\)/m);
        assert.doesNotMatch(out, /^\| U6 [^|]*\| (?:PASS|WARN|FAIL|N\/A) \|/m, "U6 has no row among the rules that ran");
      } else {
        assert.match(out, /id="row-U6">(?:(?!class="lrow)[\s\S])*?This rule did not run\./);
      }
    }
  });
});

test("AC-1.11: in published-verdict mode a plugin cannot switch off, waive or lower a core rule that blocks", () => {
  for (const [how, config] of Object.entries({
    "switched off": { rules: { U6: "off" } },
    waived: { suppressions: [{ reqId: "U6", reason: "we like this link" }] },
    lowered: { rules: { U6: "warn" } },
  })) {
    withPlugin({ change: BROKEN_LINK, config }, (dir) => {
      assert.equal(runGate(dir).exitCode, 0, `${how}: the control - in local mode the plugin's own setting holds`);
      const published = runGate(dir, undefined, { mode: "published-verdict" });
      assert.equal(published.exitCode, 1, `${how}: published mode`);
      assert.ok(published.findings.some((f) => f.reqId === "U6" && f.effectiveSeverity === "error" && !f.suppressed), how);
    });
  }
});

test("AC-1.15: a name that differs from its folder only warns, in local and in published-verdict mode", () => {
  withPlugin({ change: edited(SKILL, "name: nb-tidy\n", "name: nb-other\n") }, (dir) => {
    for (const mode of ["local", "published-verdict"]) {
      const r = runGate(dir, undefined, { mode });
      assert.deepEqual(r.findings.filter((f) => f.reqId === "U4").map((f) => f.effectiveSeverity), ["warn"], mode);
      assert.equal(r.exitCode, 0, mode);
    }
  });
  // Writing down the profile it would get anyway changes nothing. The published verdict compares a plugin's own
  // profile with the default for THAT plugin, so it must not restore a severity from the full rule set.
  withPlugin({ change: edited(SKILL, "name: nb-tidy\n", "name: nb-other\n"), config: { profile: "core" } }, (dir) => {
    const r = runGate(dir, undefined, { mode: "published-verdict" });
    assert.deepEqual(r.findings.filter((f) => f.reqId === "U4").map((f) => f.effectiveSeverity), ["warn"]);
    assert.equal(r.exitCode, 0);
  });
  // The control: a plugin can still ask for the error it had, which is what the seven family plugins do.
  withPlugin({ change: edited(SKILL, "name: nb-tidy\n", "name: nb-other\n"), config: { rules: { U4: "error" } } }, (dir) => assert.equal(runGate(dir).exitCode, 1));
});

test("AC-1.14: without a library.json, or without a readable edition in it, no Standard edition is claimed", () => {
  const says = (dir) => [cli("check.mjs", dir).out, evaluate(dir).verdict];
  withPlugin({ change: { "library.json": null } }, (dir) => { for (const text of says(dir)) assert.match(text, /No Standard edition claimed\./); });
  for (const standard of [undefined, "0.x", "banana"]) {
    withPlugin({ change: { "library.json": libraryWith((d) => { if (standard === undefined) delete d.standard; else d.standard = standard; }) } }, (dir) => {
      for (const text of says(dir)) assert.match(text, /No Standard edition claimed\./, String(standard));
    });
  }
  withPlugin({}, (dir) => { for (const text of says(dir)) assert.doesNotMatch(text, /No Standard edition claimed/, "the control: this one pins 0.17"); });
});

test("AC-1.16: a library.json nobody can read fails U8 under the core rules, whatever is wrong with it", () => {
  for (const content of ["{ \"name\": ", "null", "[]", "\"text\""]) {
    withPlugin({ change: { "library.json": content }, config: { profile: "core" } }, (dir) => {
      const { code, out } = cli("check.mjs", dir);
      assert.equal(code, 1, content);
      assert.match(out, /\(U8\)/, content);
    });
  }
});

test("AC-1.17: a folder with nothing to check could not be run, and is never a pass", () => {
  for (const [files, says] of [
    [{}, /found nothing to check/],
    [{ "AGENTS.md": "# Notes\n" }, /found nothing to check/],
    [{ "SKILL.md": pluginFiles()[SKILL] }, /with `npx agent-skills-toolkit evaluate \.` in this folder/],
  ]) {
    withFiles(files, (dir) => {
      const { code, out } = cli("check.mjs", dir);
      assert.equal(code, 2);
      assert.match(out, says);
      assert.doesNotMatch(out, /\bPass\b/);
    });
  }
});

test("AC-1.17: a single skill is not a pass because an agent, a hook or a manifest sits beside it", () => {
  // The root SKILL.md has a broken link, so a "Pass" here would be about everything except the skill.
  const skill = { "SKILL.md": Object.values(BROKEN_LINK)[0] };
  for (const beside of [
    { "agents/grader.md": "---\nname: grader\ndescription: Grades one answer. Use when an answer needs a score.\n---\n\nGrade it.\n" },
    { "commands/go.md": "---\ndescription: Go\n---\n\nGo.\n" },
    { "hooks/hooks.json": "{ \"hooks\": {} }" },
    { ".mcp.json": "{ \"mcpServers\": {} }" },
    { ".claude-plugin/plugin.json": "{ \"name\": \"one-skill\" }" },
  ]) {
    withFiles({ ...skill, ...beside }, (dir) => {
      const { code, out } = cli("check.mjs", dir);
      assert.equal(code, 2, Object.keys(beside)[0]);
      assert.match(out, /agent-skills-toolkit evaluate/);
      assert.equal(/move it to skills\/<name>\/SKILL\.md/.test(out), ".claude-plugin/plugin.json" in beside, "a plugin is told how to have all of it checked");
      assert.doesNotMatch(out, /\bPass\b/);
      assert.equal(cli("evaluate.mjs", dir).code, 1, "the command it names does read the skill");
    });
  }
  // The control: with a skills/ folder the runtime does not load the root file, so this is an ordinary plugin.
  withPlugin({ change: { ...skill, "library.json": null } }, (dir) => assert.equal(cli("check.mjs", dir).code, 0));
});

test("a Claude manifest with a byte order mark is read, as Claude Code reads it, and is still compared", () => {
  const manifest = (version) => ({ ".claude-plugin/plugin.json": `\uFEFF${JSON.stringify({ name: JSON.parse(pluginFiles()["library.json"]).name, version })}` });
  const { version } = JSON.parse(pluginFiles()["library.json"]);
  withPlugin({ change: manifest(version) }, (dir) => assert.equal(cli("check.mjs", dir).code, 0));
  withPlugin({ change: manifest("9.9.9") }, (dir) => {
    const { code, out } = cli("check.mjs", dir);
    assert.equal(code, 1);
    assert.match(out, /version "9\.9\.9" differs/);
  });
});

test("tier-report runs the rules its --mode and --profile name, and refuses a name it does not know", () => {
  withPlugin({ change: { "AGENTS.md": null } }, (dir) => {
    assert.equal(cli("tier-report.mjs", dir).code, 0, "the control: AGENTS.md is a house rule");
    for (const flags of [["--profile", "house"], ["--profile=house"]]) {
      const got = cli("tier-report.mjs", dir, ...flags);
      assert.equal(got.code, 1, flags.join(" "));
      assert.match(got.out, /all 22 house rules this run chose/);
      assert.equal(cli("check.mjs", dir, ...flags).code, 1);
    }
    for (const flags of [["--profile", "hosue"], ["--mode", "publshed"]]) assert.equal(cli("tier-report.mjs", dir, ...flags).code, 2, flags.join(" "));
  });
  withPlugin({ change: BROKEN_LINK, config: { rules: { U6: "off" } } }, (dir) => {
    assert.equal(cli("tier-report.mjs", dir).code, 0);
    assert.equal(cli("tier-report.mjs", dir, "--mode", "published-verdict").code, 1);
  });
});

test("tier-report says why it could not run, in both of its outputs", () => {
  withFiles({ "notes.txt": "x" }, (empty) => {
    const run = (...args) => spawnSync(process.execPath, [path.join(ROOT, "scripts/tier-report.mjs"), empty, ...args], { encoding: "utf8" });
    const text = run(), json = run("--json");
    assert.deepEqual([text.status, json.status], [2, 2]);
    assert.equal(text.stdout.split("nothing to check").length, 2, "once");
    assert.match(JSON.parse(json.stdout).operatorFindings[0].message, /nothing to check/);
    assert.match(json.stderr, /nothing to check/, "and where a person who pipes the JSON sees it");
  });
});

test("tier-report never checks the current folder in place of a path it was given", () => {
  withPlugin({}, (dir) => {
    const here = (...args) => cliIn(dir, "tier-report.mjs", ...args);
    assert.equal(here().code, 0, "the control: this folder passes");
    for (const args of [["-x"], ["--profile", "core", "-x"], ["-x", "--json"], [""]]) {
      const got = here(...args);
      assert.equal(got.code, 2, args.join(" "));
      assert.doesNotMatch(got.out, /\bPass\b/);
    }
    assert.match(here("--profile", "house").out, /all 22 house rules/, "a value is not taken for the path");
  });
});

/** What tier-report printed, without the line about the retired field, and how many such lines there were. */
const withoutNotice = ({ code, out }) => ({ code, out: out.replace(/^Tiers are retired .*\n/gm, ""), notices: out.match(/^Tiers are retired /gm)?.length ?? 0 });

test("tier-report gives a plugin that declares a tier the result of the same plugin without one, plus one line, whatever the flags", () => {
  const change = { "library.json": libraryWith((d) => { d.tier = "universal"; }), "AGENTS.md": null };
  withPlugin({ change: { "AGENTS.md": null } }, (without) => {
    withPlugin({ change }, (dir) => {
      for (const [flags, code] of [[[], 0], [["--profile", "core"], 0], [["--mode", "published-verdict"], 0], [["--profile", "house"], 1], [["--profile", "hosue"], 2]]) {
        const plain = cli("tier-report.mjs", without, ...flags);
        assert.equal(plain.code, code, flags.join(" "));
        assert.deepEqual(withoutNotice(cli("tier-report.mjs", dir, ...flags)), { ...plain, notices: code === 2 ? 0 : 1 }, flags.join(" "));
      }
    });
  });
});

test("tier-report started in a folder with a tier gives the result of the path it was given, and stops on a flag it cannot use", () => {
  const tiered = libraryWith((d) => { d.tier = "universal"; });
  withPlugin({ change: { "library.json": tiered } }, (here) => {
    const run = (...args) => cliIn(here, "tier-report.mjs", ...args);
    assert.match(run().out, /^Pass: /m, "the control: the current folder has another result");
    withPlugin({ change: { ...BROKEN_LINK, "library.json": tiered } }, (there) => {
      for (const args of [[there], ["--profile", "core", there], [there, "--profile=core"]]) {
        const got = run(...args);
        assert.match(got.out, /^Fail: /m, args.join(" "));
        assert.equal(got.code, 1, args.join(" "));
      }
      // A missing or misspelled value stops the run, as in check. The word after the flag can be a folder that exists.
      for (const args of [["--profile", there], ["--mode", there], [there, "--profile"], [there, "--profile", "hosue"], ["--profile", "hosue", there], ["--profile", here, there]]) {
        const got = run(...args);
        assert.equal(got.code, 2, args.join(" "));
        assert.doesNotMatch(got.out, /\bPass\b|\bFail\b/, args.join(" "));
      }
      assert.equal(run("--profile", "hosue").code, 2, "a misspelled profile is not a reason to check the current folder");
      assert.equal(run("").code, 2, "nor is an empty path");
    });
    withPlugin({}, (there) => {
      assert.equal(run("--profile", there).code, 2, "a plugin without a tier: the missing value stops the run, as in check");
      assert.equal(run("--profile", "hosue", there).code, 2, "and so does a misspelled one");
    });
  });
});

test("--profile or --mode without a value stops a run instead of choosing the rules itself", () => {
  withPlugin({}, (dir) => {
    for (const script of ["check.mjs", "evaluate.mjs", "tier-report.mjs"]) {
      for (const flag of ["--profile", "--mode"]) {
        const { code, out } = cli(script, dir, flag);
        assert.equal(code, 2, `${script} ${flag}`);
        assert.doesNotMatch(out, /\bPass\b/, `${script} ${flag}`);
      }
    }
  });
});

test("evaluate refuses a flag it does not know, as check does, instead of running other rules", () => {
  withPlugin({}, (dir) => {
    assert.equal(cli("evaluate.mjs", dir, "--profile=core", "--json", "--no-advisory", "--format", "json").code, 0, "the control: flags it knows");
    for (const args of [["--proflie", "house"], ["--proflie=house"], ["--json=true"], ["--profile=core", "--profile"]]) {
      const { code, out } = cli("evaluate.mjs", dir, ...args);
      assert.equal(code, 2, args.join(" "));
      assert.doesNotMatch(out, /\bPass\b|"pass"/, args.join(" "));
    }
  });
});

test("a report about a plugin that declares a tier does not say that a switched-off rule had nothing to validate", () => {
  const change = { "library.json": libraryWith((d) => { d.tier = "universal"; }), "hooks/hooks.json": null };
  withPlugin({ change, config: { profile: "core" } }, (dir) => {
    const listedAs = {
      md: (out) => [...out.matchAll(/^\| (\w+) [\w-]+ \| N\/A \|/gm)].map((m) => m[1]),
      html: (out) => out.split('class="lrow').filter((row) => row.includes("Nothing here to check.")).map((row) => /id="row-(\w+)"/.exec(row)[1]),
    };
    for (const [format, list] of Object.entries(listedAs)) {
      const listed = list(cli("evaluate.mjs", dir, "--format", format).out);
      assert.deepEqual(listed.filter((id) => !CORE.includes(id)), [], format);
      assert.ok(listed.includes("U11"), `${format}: the control, a rule that ran and found no MCP file`);
    }
  });
});

test("a marketplace report names the setting that stopped a member, in every format", () => {
  const member = Object.fromEntries(Object.entries({ ...pluginFiles(), "askit.config.json": "{ \"profile\": \"hosue\" }" }).map(([file, content]) => ["plugins/one/" + file, content]));
  const catalogue = { ".claude-plugin/marketplace.json": JSON.stringify({ name: "shop", owner: { name: "o" }, plugins: [{ name: "one", source: "./plugins/one" }] }) };
  withFiles({ ...catalogue, ...member }, (dir) => {
    for (const format of ["text", "json", "md", "html"]) {
      const { code, out } = cli("evaluate.mjs", dir, "--format", format);
      assert.equal(code, 1, format);
      assert.match(out, /unknown profile (?:'|&#39;)hosue/, format);
    }
  });
  // The reason quotes the member's own file, so it must not be able to add a line that reads like a verdict.
  const forged = JSON.stringify({ profile: "x\n  [ok] two: Pass: all\r\u0085\u001b[2K  [ok] three: Pass" });
  withFiles({ ...catalogue, ...member, "plugins/one/askit.config.json": forged }, (dir) => {
    const { out } = cli("evaluate.mjs", dir, "--format", "text");
    assert.match(out, /\[ok\] two: Pass: all/, "the control: the setting is quoted");
    assert.doesNotMatch(out, /^\s*\[ok\] (?:two|three)/m);
    assert.doesNotMatch(out, /[\u0085\u001b]/);
  });
  // A member that declares a tier is stopped by a file nobody can parse, and its reader needs the reason too.
  const tiered = { ...member, "plugins/one/library.json": libraryWith((d) => { d.tier = "universal"; }), "plugins/one/askit.config.json": "{ \"rules\": " };
  withFiles({ ...catalogue, ...tiered }, (dir) => {
    for (const format of ["text", "json", "md", "html"]) assert.match(cli("evaluate.mjs", dir, "--format", format).out, /askit\.config\.json is present but not valid JSON/, format);
  });
});

test("AC-1.18: a setting the tool cannot honour stops the run of a plugin without a tier, and names the setting", () => {
  const bad = { "an unknown profile": [{ profile: "hosue" }, /hosue/], "an unknown rule": [{ rules: { Z9: "error" } }, /Z9/], "an unknown severity": [{ rules: { G4: "eror" } }, /eror/], "broken JSON": ["{ \"rules\": ", /askit\.config\.json/],
    "a file that holds null": ["null", /contains null/], "rules as a list": [{ rules: [] }, /config\.rules is a list/],
    "a rule with a limit it cannot have": [{ rules: { U6: { severity: "off", file: "docs/**" } } }, /rule 'U6' has a key it cannot use: 'file'/],
    // Each of these waivers has a limit the matcher would skip, and would then waive every U6 finding.
    "a waiver's file as a number": [{ suppressions: [{ reqId: "U6", file: 0, reason: "r" }] }, /'file' that is not text/], "a waiver's empty message": [{ suppressions: [{ reqId: "U6", message: "", reason: "r" }] }, /'message' that is not text/],
    "a waiver's misspelled key": [{ suppressions: [{ reqId: "U6", files: "docs/**", reason: "r" }] }, /unknown key 'files'/], "a waiver without a rule": [{ suppressions: [{ reason: "r" }] }, /a string reqId is required/],
    "a waiver for an unknown rule": [{ suppressions: [{ reqId: "u6", reason: "r" }] }, /unknown rule id 'u6'/],
    "a list of rules written twice": ["{ \"rules\": { \"G5\": \"error\" }, \"rules\": {} }", /'rules' is written twice/],
    "one rule written twice": ["{ \"rules\": { \"G5\": \"error\", \"\\u0047\\u0035\": \"off\" } }", /'G5' is written twice/] };
  const tiered = { "library.json": libraryWith((d) => { d.tier = "universal"; }) };
  // v1.24.0 said something about these, so they stop the run of a plugin with a tier too. It ignored the others without
  // a word, and there they only warn.
  const announced = new Set(["an unknown profile", "an unknown rule", "an unknown severity", "a waiver without a rule"]);
  // The control: two waivers have the same keys, and that is not a key written twice.
  withPlugin({ config: { suppressions: ["U6", "U7"].map((reqId) => ({ reqId, reason: "r" })) } }, (dir) => assert.equal(cli("check.mjs", dir).code, 0, "two waivers"));
  for (const [what, [config, says]] of Object.entries(bad)) {
    withPlugin({ config }, (dir) => {
      const { code, out } = cli("check.mjs", dir);
      assert.equal(code, 2, what);
      assert.match(out, says, what);
      assert.doesNotMatch(out, /\bPass\b/, what);
      assert.equal(out.split("\n").filter((l) => l.includes("[operator/") && says.test(l)).length, 1, `${what}: one mistake, one line`);
      assert.equal(evaluate(dir).result, "could-not-run", what);
    });
    if (what === "broken JSON") continue; // this one stopped a run before ADR 0067 too, tier or not
    withPlugin({ change: tiered, config }, (dir) => {
      const { code, out } = cli("check.mjs", dir);
      assert.equal(code, announced.has(what) ? 2 : 0, `${what}, with a tier`);
      assert.match(out, announced.has(what) ? /\[operator\/error\]/ : /\[operator\/warn\]/, `${what}, with a tier`);
    });
  }
});

test("a plugin that still declares a tier gets one line about it, and no error is held back", () => {
  const library = libraryWith((d) => { d.tier = "universal"; });
  const missing = { "RELEASE-NOTES.md": null };
  const change = { ...missing, "library.json": library };
  withPlugin({ change }, (dir) => {
    const { code, out } = cli("check.mjs", dir);
    assert.equal(code, 0);
    assert.match(out, /^Tiers are retired \(ADR 0067\)\..*drop-the-tier\/$/m);
    assert.match(out, /This run used the core rules/);
  });
  const config = { rules: { G5: "error" } };
  withPlugin({ change: missing, config }, (without) => {
    withPlugin({ change, config }, (dir) => {
      const [plain, tiered] = [without, dir].map((root) => JSON.parse(cli("check.mjs", root, "--json").out));
      assert.match(plain.verdict, /^Fail: /, "the control: there is a verdict to compare");
      assert.equal(tiered.exitCode, 1, "the error counts");
      assert.deepEqual([tiered.exitCode, tiered.errorCount, tiered.verdict, tiered.result], [plain.exitCode, plain.errorCount, plain.verdict, plain.result]);
      const out = cli("check.mjs", dir).out;
      assert.equal(out.match(/^Tiers are retired /gm)?.length, 1);
      assert.doesNotMatch(out, /This run used the core rules|will start to count/, "somebody chose a rule, and nothing waits");
    });
  });
  assert.equal(tierRetirementNotice({ data: {} }, configFrom({})), "");
});

test("tier-report exits like check, whether or not the plugin declares a tier", () => {
  const broken = edited("skills/nb-tidy/SKILL.md", "references/headings.md", "references/gone.md");
  withPlugin({}, (dir) => assert.equal(cli("tier-report.mjs", dir, "--json").code, 0));
  withPlugin({ change: broken }, (dir) => assert.equal(cli("tier-report.mjs", dir, "--json").code, 1));
  withPlugin({ config: { profile: "hosue" } }, (dir) => assert.equal(cli("tier-report.mjs", dir).code, 2));
  withPlugin({ change: { ...broken, "library.json": libraryWith((d) => { d.tier = "universal"; }) } }, (dir) => {
    assert.equal(cli("tier-report.mjs", dir, "--json").code, 1);
    assert.equal(cli("check.mjs", dir).code, 1);
  });
});

test("a description U5 could not read is mentioned only where U5 ran", () => {
  const terse = { "skills/nb-tidy/SKILL.md": pluginFiles()["skills/nb-tidy/SKILL.md"].replace(/^description: .*$/m, "description: Raeumt Notizbuecher auf und ordnet Ueberschriften. Fuer kleine Forschungsgruppen gedacht.") };
  withPlugin({ change: terse }, (dir) => {
    assert.doesNotMatch(cli("check.mjs", dir).out, /NOT SCORED/);
    assert.match(cli("check.mjs", dir, "--profile=house").out, /1 description\(s\) NOT SCORED/);
  });
});

test("a tierless plugin gets no line about tiers at all", () => {
  withPlugin({}, (dir) => {
    assert.doesNotMatch(cli("check.mjs", dir).out, /retired/i);
    assert.equal(Object.hasOwn(JSON.parse(cli("check.mjs", dir, "--json").out), "tierRetirementNotice"), false);
  });
});

test("describeRules says who switched a house rule on", () => {
  assert.equal(describeRules(configFrom({ profile: "core" })).houseChosenBy, null);
  assert.equal(describeRules(configFrom({ profile: "core", rules: { G4: "error" } }, "subject")).houseChosenBy, "plugin");
  assert.equal(describeRules(configFrom({ profile: "house" }, "grader")).houseChosenBy, "run");
});
