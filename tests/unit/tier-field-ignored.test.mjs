import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { cpSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { runGate } from "../../scripts/check.mjs";
import { evaluate } from "../../scripts/evaluate.mjs";
import { evaluateMarketplace, formatMarketplaceReport } from "../../scripts/lib/marketplace/evaluate-marketplace.mjs";
import { renderHtml, renderMarkdown } from "../../scripts/lib/report-render.mjs";
import { renderStepSummary } from "../../scripts/gha-step-summary.mjs";
import { matchSuppression } from "../../scripts/lib/suppressions.mjs";
import { describeRules, tierRetirementNotice } from "../../scripts/lib/run-result.mjs";
import { configFrom, resolveRunConfig } from "../../scripts/lib/config.mjs";
import { loadPlugin } from "../../scripts/lib/load-plugin.mjs";
import { renderLegacyIndex } from "../../scripts/generators/gen-index.mjs";
import { edited, libraryWith, ROOT, withFiles, withPlugin } from "./_tierless-plugin.mjs";

// ADR 0067, second half: a `tier` in library.json does nothing any more. These tests hold what a plugin that
// still has the field sees, including the two kinds of plugin that may fail now although v1.24.0 passed them.

const SKILL = "skills/nb-tidy/SKILL.md";
const withTier = (tier, extra = () => {}) => ({ "library.json": libraryWith((l) => { l.tier = tier; extra(l); }) });
const LEVEL = /\b(bronze|silver|gold|convergent|universal|advanced)\b/i;
// An INDEX.md as an earlier version wrote it. The generator writes no level any more, so a test that needs
// such a file puts the words in by hand, at the start of the line that states the Standard and the version.
const asWritten = (index, words) => index.replace(/^(?=.*Self-validating: )/m, `**Tier:** ${words}. `);
const cli = (script, ...args) => {
  try { return { code: 0, out: execFileSync(process.execPath, [path.join(ROOT, "scripts", script), ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }) }; }
  catch (e) { return { code: e.status, out: String(e.stdout) }; }
};
const outcome = (dir, opts) => { const r = runGate(dir, undefined, opts); return [r.result, r.errorCount, r.warnCount, r.exitCode]; };
const messages = (dir, id) => runGate(dir).findings.filter((f) => f.reqId === id).map((f) => f.message);

test("AC-4.3: a plugin marked advanced runs the core rules, passes, names no level, and is told how to keep the house rules", () => {
  withPlugin({ change: withTier("advanced"), reindex: true }, (dir) => {
    for (const script of ["check.mjs", "evaluate.mjs"]) {
      const { code, out } = cli(script, dir);
      assert.equal(code, 0, script);
      assert.match(out, /^Pass: 13 core rules\. 22 house rules not run\.$/m, script);
      assert.doesNotMatch(out, LEVEL, script);
    }
    const lines = cli("check.mjs", dir).out.split("\n").filter((l) => l.includes("Tiers are retired"));
    assert.equal(lines.length, 1, "one line, once");
    assert.match(lines[0], /"profile": "house"/);
  });
});

test("whatever the field holds, the result is the one the plugin gets without it", () => {
  const broken = edited(SKILL, "references/headings.md", "references/gone.md");
  for (const change of [{}, broken]) for (const config of [undefined, { profile: "house" }]) {
    const without = withPlugin({ change, config }, (dir) => outcome(dir));
    for (const tier of ["universal", "convergent", "advanced", "banana", null, 3]) {
      withPlugin({ change: { ...change, ...withTier(tier) }, config }, (dir) => {
        assert.deepEqual(outcome(dir), without, `tier ${JSON.stringify(tier)}, config ${JSON.stringify(config)}`);
        assert.match(runGate(dir).tierRetirementNotice, /^Tiers are retired/, `tier ${JSON.stringify(tier)}`);
      });
    }
  }
});

test("an INDEX.md that names the tier stays valid when the tier changes or goes, and any other edit is still drift", () => {
  const g4 = (dir) => runGate(dir, undefined, { profile: "house" }).findings.filter((f) => f.reqId === "G4").length;
  withPlugin({ change: withTier("advanced"), reindex: true }, (dir) => {
    const file = path.join(dir, "INDEX.md"), made = readFileSync(file, "utf8"), named = "**Tier:** Gold (advanced). ";
    assert.ok(!made.includes("**Tier:**"), "the generator writes no level");
    const index = asWritten(made, "Gold (advanced)");
    assert.ok(index.includes(named), "the control: this file names the tier");
    for (const tier of ["advanced", "universal", "convergent", "banana", undefined]) {
      writeFileSync(path.join(dir, "library.json"), withTier(tier)["library.json"]);
      for (const text of [made, ...["Bronze (universal)", "Silver (convergent)", "Gold (advanced)"].map((words) => asWritten(made, words))]) {
        writeFileSync(file, text);
        assert.equal(g4(dir), 0, `tier ${tier}: ${text.split("\n").find((l) => l.includes("Self-validating"))}`);
      }
    }
    for (const [what, text] of Object.entries({
      "more words on the same line": index.replace(named, "**Tier:** Gold (advanced), the best. "),
      "a level that does not exist": index.replace(named, "**Tier:** Platinum (advanced). "),
      "the name of one level with the value of another": index.replace(named, "**Tier:** Gold (universal). "),
      "the tier twice": index.replace(named, named + "\n" + named),
      "the same words in another place": index.replace(named, "").replace("## Components", named + "## Components"),
      "another version": index.replace(/Version \d+/, "Version 99"),
      "a component that is not there": index + "\n- a new line\n",
    })) {
      assert.notEqual(text, index, what);
      for (const eol of ["\n", "\r\n"]) {
        writeFileSync(file, text.replace(/\r?\n/g, eol));
        assert.equal(g4(dir), 1, `${what}, ${JSON.stringify(eol)}`);
      }
    }
    writeFileSync(file, index.replace(/\r?\n/g, "\r\n"));
    assert.equal(g4(dir), 0, "the control: Windows line endings are not drift");
  });
});

test("a warning about a setting reaches every report, because the result does not show it", () => {
  withPlugin({ change: withTier("convergent"), config: { profil: "house" } }, (dir) => {
    const catalogue = { ".claude-plugin/marketplace.json": JSON.stringify({ name: "c", plugins: [{ name: "notebook-tools", version: "1.2.0", source: "./m" }] }), "askit.marketplace.json": JSON.stringify({ members: { "notebook-tools": dir } }) };
    const market = withFiles(catalogue, (root) => evaluateMarketplace(root));
    const report = evaluate(dir), date = { date: "2026-12-25" };
    const surfaces = {
      "check text": cli("check.mjs", dir).out, "check --json": cli("check.mjs", dir, "--json").out, "annotations": cli("check.mjs", dir, "--gha").out,
      "job summary": renderStepSummary(JSON.parse(cli("check.mjs", dir, "--json").out)),
      "evaluate text": cli("evaluate.mjs", dir).out, "Markdown report": renderMarkdown(report, date), "HTML report": renderHtml(report, date),
      "marketplace text": formatMarketplaceReport(market), "marketplace JSON": JSON.stringify(market),
      "marketplace Markdown": renderMarkdown(market, date), "marketplace HTML": renderHtml(market, date),
    };
    for (const [name, text] of Object.entries(surfaces)) assert.match(text, /unknown setting (?:'|&#39;|&apos;)profil(?:'|&#39;|&apos;)/, name);
    assert.equal(cli("check.mjs", dir).code, 0, "and it stays a warning");
    assert.equal(market.members[0].warns, 0, "it is not a warning about the plugin");
  });
});

test("a waiver written for v1.24.0 still matches when the plugin's own words named a level", () => {
  // v1.24.0 took " at Gold" out of the whole message for a plugin without a tier, this link included.
  const change = edited(SKILL, "references/headings.md", "references/Guide at Gold.md");
  const run = (message, extra = {}) => withPlugin({ change: { ...change, ...extra }, config: { suppressions: [{ reqId: "U6", message, reason: "known" }] } }, (dir) => runGate(dir));
  assert.equal(run("references/Guide.md").exitCode, 0, "the words v1.24.0 printed");
  assert.equal(run("references/Guide at Gold.md").exitCode, 0, "the words printed now");
  assert.equal(run("references/Guide at Silver.md").exitCode, 1, "and no other words");
  assert.ok(run("x").findings.every((f) => !("formerMessage" in f)), "the old words are for matching, not for the report");
  // A plugin with a tier was always shown the full words, so the short form there names another file.
  assert.equal(run("references/Guide.md", withTier("advanced")).exitCode, 1, "it waives nothing its author did not name");
  assert.equal(run("references/Guide at Gold.md", withTier("advanced")).exitCode, 0, "the control");
});

test("an INDEX.md with the oldest layout keeps the message that v1.24.0 gave it", () => {
  // A waiver can quote either message, so a finding must not move from one to the other.
  const legacy = (words) => (dir) => { const text = renderLegacyIndex(loadPlugin(dir)); return words ? asWritten(text, words) : text; };
  const g4 = (index, standard, tier) => withPlugin({ change: { "library.json": libraryWith((l) => { l.standard = standard; if (tier !== undefined) l.tier = tier; }) } }, (dir) => {
    writeFileSync(path.join(dir, "INDEX.md"), index(dir));
    return runGate(dir, undefined, { profile: "house" }).findings.filter((f) => f.reqId === "G4").map((f) => [f.message.split(/ with library| rendering/)[0], f.effectiveSeverity]);
  });
  const exact = "INDEX.md matches the pre-v1.13.0", other = "INDEX.md is out of date";
  // Up to Standard 0.13 both only warn, because our own generator wrote that layout.
  for (const [standard, severity] of [["0.13", "warn"], ["0.17", "error"]]) {
    // The first message is for the file that names exactly what library.json declares.
    assert.deepEqual(g4(legacy(), standard), [[exact, severity]]);
    assert.deepEqual(g4(legacy(), standard, "banana"), [[exact, severity]], "a value that was never a level wrote no line");
    assert.deepEqual(g4(legacy("Gold (advanced)"), standard, "advanced"), [[exact, severity]]);
    // The second one is what is left when the two disagree, for example when a plugin takes the tier out, as the
    // migration page asks.
    assert.deepEqual(g4(legacy("Gold (advanced)"), standard), [[other, severity]], "the file names a tier that the plugin does not have");
    assert.deepEqual(g4(legacy(), standard, "advanced"), [[other, severity]], "the plugin declares a tier that the file does not name");
    assert.deepEqual(g4(legacy("Silver (convergent)"), standard, "advanced"), [[other, severity]], "the two name different tiers");
    assert.deepEqual(g4((dir) => legacy("Gold (advanced)")(dir) + "\n- a new line\n", standard), [[other, "error"]], "any other edit is an error");
  }
});

test("a component whose name looks like our own words does not bring the old words into a message", () => {
  const f = (reqId, message) => ({ reqId, file: "library.json", message });
  const waived = (reqId, message, quote) => matchSuppression(f(reqId, message), [{ reqId, message: quote, reason: "known" }]) !== null;
  const own = 'library.json components.skills entry "publish (required; v2)" is missing on disk; this rule requires more. A plugin may be empty';
  for (const [reqId, quote] of [["S3", "REQUIRED at Convergent+"], ["S6", "REQUIRED at Convergent+"], ["G2", "Gold requires"], ["U2", "A Bronze plugin"]]) assert.equal(waived(reqId, own, quote), false, reqId);
  assert.equal(waived("S3", 'library.json is missing "components" index (required; Standard sec 5.1).', "REQUIRED at Convergent+"), true, "the control");
});

test("the old words of a house rule count for that rule only", () => {
  const f = (reqId) => ({ reqId, file: null, message: "RELEASE-NOTES.md is empty; this rule requires c" });
  const old = (reqId) => [{ reqId, message: "; Gold requires c", reason: "known" }];
  assert.ok(matchSuppression(f("G5"), old("G5")), "the control: G5 did say that");
  assert.equal(matchSuppression(f("U6"), old("U6")), null, "U6 never did");
});

test("text from a skill adds no image or link to the job summary", () => {
  withPlugin({ change: edited(SKILL, "name: nb-tidy", "name: \"![image](marker.png) [x](https://example.invalid/p)\"") }, (dir) => {
    const line = renderStepSummary(JSON.parse(cli("check.mjs", dir, "--json").out)).split("\n").find((l) => l.includes("marker.png"));
    assert.match(line, /U4/, "the sample of the rule quotes the name");
    assert.doesNotMatch(line, /(?<!\\)(?:\\\\)*\][([:]/);
  });
});

test("no text of a catalogue adds an image or a link to the Markdown report about it", () => {
  const nasty = (what) => `${what} ![image](marker-${what}.png)`;
  withPlugin({ change: withTier("advanced") }, (dir) => {
    const copy = path.join(dir, "docs"); // any folder that is a plugin of its own
    writeFileSync(path.join(copy, "library.json"), libraryWith((l) => { l.tier = "advanced"; }));
    cpSync(path.join(dir, "skills"), path.join(copy, "skills"), { recursive: true });
    cpSync(path.join(dir, "commands"), path.join(copy, "commands"), { recursive: true });
    writeFileSync(path.join(copy, ".mcp.json"), "{ nope");
    const plugins = [["one", "./m"], ["two", "./n"], ["gone", { source: nasty("kind"), url: nasty("url") }]].map(([name, source]) => ({ name: nasty(name), version: nasty("entry"), source }));
    withFiles({
      ".claude-plugin/marketplace.json": JSON.stringify({ name: nasty("catalogue"), version: nasty("version"), metadata: { version: nasty("version") }, owner: { name: nasty("owner") }, plugins }),
      "askit.marketplace.json": JSON.stringify({ members: { [nasty("one")]: dir, [nasty("two")]: copy } }),
    }, (root) => {
      const page = renderMarkdown(evaluateMarketplace(root), { date: "2026-12-26" });
      for (const what of ["catalogue", "version", "owner", "one", "two", "gone", "entry"]) assert.ok(page.includes(`marker-${what}.png`), `${what}: the text is there, so there is something to escape`);
      for (const part of ["Members that fail: **two", "still have a `tier`", "not graded, and why", "trigger-surface overlap:** one", "Content lineage between members:** one"]) assert.ok(page.includes(part), part);
      for (const line of page.split("\n").filter((l) => l.includes("marker-"))) assert.doesNotMatch(line, /(?<!\\)(?:\\\\)*\][([:]/);
      assert.match(page, /To repeat the run on the same checkouts, run `npx agent-skills-toolkit evaluate \.` in the folder of this catalogue\./);
    });
  });
});

test("a marketplace report says when a member can fail although its own check passes", () => {
  const change = edited(SKILL, "references/headings.md", "references/gone.md");
  withPlugin({ change, config: { suppressions: [{ reqId: "U6", reason: "not now" }] } }, (dir) => {
    assert.equal(runGate(dir).result, "pass", "the control: in its own check the waiver counts");
    const page = (opts) => withFiles({
      ".claude-plugin/marketplace.json": JSON.stringify({ name: "c", plugins: [{ name: "notebook-tools", version: "1.2.0", source: "./m" }, { name: "two", version: "1.2.0", source: "./n" }] }),
      "askit.marketplace.json": JSON.stringify({ members: { "notebook-tools": dir, two: path.join(ROOT, "tests/fixtures/anti/bad-frontmatter") } }),
    }, (root) => renderMarkdown(evaluateMarketplace(root, opts), { date: "2026-12-26" }));
    assert.match(page({}), /^Members that fail: \*\*two\*\*\. A graded member is listed here exactly when its own check, run with the same options, would not pass\.$/m);
    assert.match(page({ mode: "published-verdict" }), /^Members that fail: \*\*notebook-tools, two\*\*\. .* would not pass\. In the published-verdict mode, a member's own waivers of core rules do not count\.$/m);
  });
});

test("text from a member's settings adds no image, link or heading to a Markdown report about it", () => {
  const nasty = ["![image](marker.png)", "[x]: https://example.invalid/p", "x\n\n## Example\n\n| a | b |"];
  for (const text of nasty) for (const [config, tier] of [[{ profile: text }, "advanced"], [{ [text]: 1 }, "advanced"], [{ rules: { [text]: "off" } }, "advanced"]]) {
    withPlugin({ change: withTier(tier), config }, (dir) => {
      const catalogue = { ".claude-plugin/marketplace.json": JSON.stringify({ name: "c", plugins: [{ name: "notebook-tools", version: "1.2.0", source: "./m" }] }), "askit.marketplace.json": JSON.stringify({ members: { "notebook-tools": dir } }) };
      const pages = {
        "marketplace report": renderMarkdown(withFiles(catalogue, (root) => evaluateMarketplace(root)), { date: "2026-12-25" }),
        "job summary": renderStepSummary(JSON.parse(cli("check.mjs", dir, "--json").out)),
        "Markdown report": renderMarkdown(evaluate(dir), { date: "2026-12-25" }),
      };
      for (const [name, page] of Object.entries(pages)) {
        const lines = page.split("\n").filter((l) => /marker\.png|example\.invalid|Example/.test(l));
        assert.ok(lines.length > 0, `${name}: the text is there, so there is something to escape`);
        for (const line of lines) {
          assert.doesNotMatch(line, /(?<!\\)(?:\\\\)*\][([:]/, name);
          assert.doesNotMatch(line, /^\s*(#|\|\s*a)/, name);
        }
      }
    });
  }
});

test("the shareable reports carry the line too, and none of them for a plugin without the field", () => {
  const pages = (dir) => { const r = evaluate(dir); return [renderMarkdown(r, { date: "2026-12-25" }), renderHtml(r, { date: "2026-12-25" })]; };
  withPlugin({ change: withTier("advanced") }, (dir) => { for (const page of pages(dir)) assert.equal(page.split("Tiers are retired").length, 2, "once"); });
  withPlugin({}, (dir) => { for (const page of pages(dir)) assert.doesNotMatch(page, /Tiers are retired/); });
});

test("a warning about askit.config.json does not turn the headline of a report into a warning about the plugin", () => {
  withPlugin({ change: withTier("universal"), config: { profil: "core" } }, (dir) => {
    const report = evaluate(dir);
    assert.match(report.verdict, /^Pass: /);
    const html = renderHtml(report, { date: "2026-12-25" });
    assert.match(html, /<div class="vg">Pass<\/div>/);
    assert.match(html, /unknown setting &#39;profil&#39;|unknown setting 'profil'/, "the warning itself is in the report");
  });
});

test("a plugin that chose its rules is not told to choose them, and one without the field is told nothing", () => {
  withPlugin({ change: withTier("advanced"), config: { rules: { S3: "error" } } }, (dir) => {
    const notice = runGate(dir).tierRetirementNotice;
    assert.match(notice, /^Tiers are retired/);
    assert.doesNotMatch(notice, /"profile"/);
  });
  withPlugin({}, (dir) => assert.equal("tierRetirementNotice" in runGate(dir), false));
});

test("the line about the field is the same whatever the field holds, and quotes nothing back", () => {
  const library = (data) => ({ data, parseError: null });
  const line = tierRetirementNotice(library({ tier: "universal" }), configFrom({}));
  assert.match(line, /^Tiers are retired/);
  // Presence is the question, not nullishness: `null` and "" are fields somebody wrote.
  for (const tier of ["advanced", "banana", "ADVANCED", "Gold", "", null, 3]) {
    assert.equal(tierRetirementNotice(library({ tier }), configFrom({})), line, JSON.stringify(tier));
  }
  assert.equal(tierRetirementNotice(library({}), configFrom({})), "", "a MISSING field gets no line");
});

test("a declared tier holds no house rule back and asks for none, whether it is too low or too high", () => {
  const gate = (fixture, opts) => {
    const r = runGate(path.join(ROOT, "tests/fixtures", fixture), undefined, opts);
    return { exitCode: r.exitCode, errors: r.findings.filter((f) => f.effectiveSeverity === "error").map((f) => f.reqId) };
  };
  // This one declares the lowest tier and has no agent-targets, prefix or components. That tier used to hold those back.
  const low = gate("golden/minimal-skill", { profile: "house" });
  for (const reqId of ["S1", "S2", "S3"]) assert.ok(low.errors.includes(reqId), `${reqId} expected`);
  assert.equal(low.exitCode, 1);
  assert.equal(gate("golden/minimal-skill").exitCode, 0, "and nobody who did not ask hears of them");
  // This one declares the highest tier and fails U2, a house rule.
  assert.ok(gate("anti/overclaim-advanced", { profile: "house" }).errors.includes("U2"));
  assert.ok(!gate("anti/overclaim-advanced").errors.includes("U2"));
});

test("a run that stopped does not claim that it used the core rules, or tell the author to choose a profile", () => {
  // The rejected setting may be the very profile the author chose.
  for (const config of [{ profile: "hose" }, { rules: { S99: "error" } }, "{ nope"]) {
    withPlugin({ change: withTier("advanced"), config }, (dir) => {
      const r = runGate(dir);
      assert.equal(r.result, "could-not-run");
      const report = evaluate(dir);
      assert.deepEqual([...new Set(report.checks.map((c) => c.outcome))], ["not-run"], "no rule has an outcome");
      for (const page of [renderMarkdown(report, {}), renderHtml(report, {})]) assert.doesNotMatch(page, /Nothing failed or warned|\d+ passed/, JSON.stringify(config));
      for (const notice of [r.tierRetirementNotice, evaluate(dir).tierRetirementNotice, JSON.parse(cli("check.mjs", dir, "--json").out).tierRetirementNotice]) {
        assert.match(notice, /^Tiers are retired/);
        assert.doesNotMatch(notice, /This run used|"profile"/, JSON.stringify(config));
      }
    });
  }
});

test("exception 1: an error of a house rule the plugin asked for counts, however low its tier is", () => {
  // v1.24.0 let both of these pass, because G5 belonged above the declared tier.
  const change = { ...withTier("universal"), "RELEASE-NOTES.md": null };
  for (const config of [{ rules: { G5: "error" } }, { profile: "house", rules: { G4: "off" } }]) {
    withPlugin({ change, config }, (dir) => {
      const r = runGate(dir);
      assert.deepEqual([r.result, r.errorCount, r.exitCode], ["fail", 1, 1], JSON.stringify(config));
      assert.deepEqual(r.findings.filter((f) => f.effectiveSeverity === "error").map((f) => f.reqId), ["G5"]);
    });
  }
});

const waiver = (extra) => ({ suppressions: [{ reqId: "U5", reason: "agreed", ...extra }] });
/** Settings v1.24.0 already warned about when the plugin had a tier. */
const ANNOUNCED = {
  "an unknown mode": { mode: "banana" }, "an unknown profile": { profile: "banana" }, "an unknown rule": { rules: { Z9: "error" } },
  "a severity that does not exist": { rules: { U5: "loud" } }, "rules that are text": { rules: "U5" },
  "a waiver without a rule": { suppressions: [{ reason: "agreed" }] }, "waivers that are not a list": { suppressions: {} },
};
/** Settings v1.24.0 ignored without a word when the plugin had a tier. */
const SILENT = {
  "a file that holds null": "null", "an empty list of rules": { rules: [] }, "an extra key in a rule": { rules: { U5: { severity: "warn", file: "docs/**" } } },
  "a waiver for an unknown rule": waiver({ reqId: "Z9" }), "a waiver whose file is not text": waiver({ file: 3 }), "a waiver whose message is not text": waiver({ message: [] }),
  "an unknown key in a waiver": waiver({ path: "x" }), "an unknown setting": { profil: "core" },
  "a key written twice": '{ "rules": { "U5": "warn" }, "rules": { "U7": "warn" } }',
};

test("exception 2: with a tier, a setting v1.24.0 warned about stops the run, and one it ignored silently only warns", () => {
  const run = (config, change = {}) => withPlugin({ change, config }, (dir) => {
    const r = runGate(dir);
    const said = r.findings.filter((f) => f.check === "operator/config-loader" || f.reqId === null).map((f) => [f.effectiveSeverity, f.message]);
    return { exit: r.exitCode, said };
  });
  for (const [what, config] of Object.entries(ANNOUNCED)) {
    for (const change of [{}, withTier("universal")]) {
      const { exit, said } = run(config, change);
      assert.equal(exit, 2, what);
      assert.equal(said.filter(([s]) => s === "error").length, 1, `${what}: said once`);
    }
  }
  for (const [what, config] of Object.entries(SILENT)) {
    assert.equal(run(config).exit, 2, `${what}, without a tier`);
    const { exit, said } = run(config, withTier("universal"));
    assert.equal(exit, 0, `${what}, with a tier`);
    assert.deepEqual(said.map(([s]) => s), ["warn"], what);
    assert.match(said[0][1], /the next major version stops the run here$/, what);
  }
});

test("a setting that stops one run and a setting that only warns are told apart in the same file", () => {
  withPlugin({ change: withTier("universal"), config: { profil: "core", profile: "banana" } }, (dir) => {
    const { findings } = resolveRunConfig(dir, loadPlugin(dir).library);
    assert.deepEqual(findings.map((f) => f.severity).sort(), ["error", "warn"]);
    assert.match(findings.find((f) => f.severity === "error").message, /^unknown profile 'banana'/);
    assert.match(findings.find((f) => f.severity === "warn").message, /^unknown setting 'profil'/);
  });
});

/** A plugin that breaks the rule, the words its message had in v1.24.0, and the words it has now. */
const REWORDED = [
  ["S2", { "library.json": libraryWith((l) => { delete l.prefix; }) }, 'missing "prefix" (REQUIRED at Convergent+; ', 'missing "prefix" (required; '],
  ["S3", { "library.json": libraryWith((l) => { delete l.components; }) }, 'missing "components" index (REQUIRED at Convergent+; ', 'missing "components" index (required; '],
  ["S6", { ".claude-plugin/plugin.json": null }, "is missing on disk (REQUIRED at Convergent+; ", "is missing on disk (required; "],
  ["U2", { "AGENTS.md": null }, "required at the repository root at every tier (Standard", "required at the repository root (Standard"],
  ["U2", { skills: null }, "A Bronze plugin may be empty", "A plugin may be empty"],
  ["G3", { "evals/chain.eval.json": null }, "at least one eval case at Gold - G3", "at least one eval case - G3"],
  ["G4", { "INDEX.md": "# An older index\n" }, "is an error at Gold, Standard", "is an error, Standard"],
  ["G5", { "RELEASE-NOTES.md": "" }, "RELEASE-NOTES.md is empty; Gold requires a", "RELEASE-NOTES.md is empty; this rule requires a"],
  ["G2", { ".github/workflows/ci.yml": "name: ci\non: [push]\njobs: {}\n" }, "runs the conformance gate; Gold requires the plugin", "runs the conformance gate; this rule requires the plugin"],
  ["S1", { "library.json": libraryWith((l) => { l.tier = "convergent"; delete l["agent-targets"]; }) }, "REQUIRED at Convergent+", "(required; Standard"],
  ["G5", { ...withTier("advanced"), "RELEASE-NOTES.md": null }, "Gold requires a", "this rule requires a"],
  ["G2", { ...withTier("advanced"), ".github/workflows/ci.yml": null }, "Gold requires self-hosting CI", "this rule requires self-hosting CI"],
  ["G4", { ...withTier("advanced"), "INDEX.md": null }, "at Gold it is generated by gen-index", "it is generated by gen-index"],
];

test("a waiver that quotes the old words of a house rule still works, and so does one that quotes the new words", () => {
  for (const [reqId, change, then, now] of REWORDED) {
    for (const message of [then, now]) {
      withPlugin({ change, config: { rules: { [reqId]: "error" }, suppressions: [{ reqId, message, reason: "agreed" }] } }, (dir) => {
        const hit = runGate(dir).findings.filter((f) => f.reqId === reqId);
        assert.ok(hit.length > 0, `${reqId} fires`);
        assert.ok(hit.every((f) => f.suppressed), `${reqId}: "${message}" waives it`);
        assert.ok(hit.every((f) => !LEVEL.test(f.message)), `${reqId}: the message names no level`);
      });
    }
    withPlugin({ change, config: { rules: { [reqId]: "error" }, suppressions: [{ reqId, message: "words of another rule", reason: "agreed" }] } }, (dir) => {
      assert.ok(runGate(dir).findings.some((f) => f.reqId === reqId && !f.suppressed), `${reqId}: other words waive nothing`);
    });
  }
});

test("an INDEX.md generated while the plugin had a tier is not out of date", () => {
  withPlugin({ change: withTier("advanced"), reindex: true, config: { rules: { G4: "error" } } }, (dir) => {
    assert.deepEqual(messages(dir, "G4"), []);
    assert.equal(runGate(dir).exitCode, 0);
  });
});

test("a library.json that cannot be read gets no line about a tier, and a silent setting beside it only warns", () => {
  // Nobody can say whether the field is there, so the run does not claim that it is.
  withPlugin({ change: { "library.json": "{ nope" }, config: { profil: "core" } }, (dir) => {
    const r = runGate(dir);
    assert.equal("tierRetirementNotice" in r, false);
    assert.ok(r.findings.some((f) => /^unknown setting 'profil'/.test(f.message) && f.effectiveSeverity === "warn"));
  });
});

test("a catalogue member with a tier is checked like any other member, and its line names no level", () => {
  withPlugin({ change: withTier("advanced") }, (dir) => {
    withFiles({
      ".claude-plugin/marketplace.json": JSON.stringify({ name: "c", plugins: [{ name: "notebook-tools", version: "1.2.0", source: "./m" }] }),
      "askit.marketplace.json": JSON.stringify({ members: { "notebook-tools": dir } }),
    }, (root) => {
      const report = evaluateMarketplace(root);
      const [member] = report.members;
      assert.equal(member.result, "pass");
      assert.deepEqual(["declaredTier", "earnedTier", "noTier"].filter((key) => key in member), []);
      assert.equal(member.library.tier, "advanced", "the control: the field is still in the member's own file");
      assert.match(member.tierRetirementNotice, /^Tiers are retired/);
      assert.doesNotMatch(formatMarketplaceReport(report), LEVEL);
      for (const page of [formatMarketplaceReport(report), renderMarkdown(report, {}), renderHtml(report, {})]) assert.equal(page.split("Tiers are retired").length, 2, "once, for its one member");
    });
  });
});

test("this repository still checks itself with all 35 rules, because its askit.config.json asks for them", () => {
  const { config } = resolveRunConfig(ROOT, loadPlugin(ROOT).library);
  const { core, house } = describeRules(config);
  assert.deepEqual([core.on.length, house.on.length, house.off.length], [13, 22, 0]);
  const report = evaluate(ROOT);
  assert.equal(report.result, "pass");
});
