import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { evaluate, applyAdvisory } from "../../scripts/evaluate.mjs";
import { renderHtml, renderMarkdown } from "../../scripts/lib/report-render.mjs";
import { deriveResultModel } from "../../scripts/lib/result-render.mjs";
import { metaFor } from "../../scripts/lib/report-meta.mjs";
import { evaluateMarketplace } from "../../scripts/lib/marketplace/evaluate-marketplace.mjs";
import { CHECKS } from "../../scripts/lib/registry.mjs";
import { withCommandOf } from "../../scripts/lib/run-result.mjs";
import { edited, libraryWith, pluginFiles, ROOT, withFiles, withPlugin } from "./_tierless-plugin.mjs";

// The report of a plugin or a single skill (scripts/lib/result-render.mjs, ADR 0067).

const SKILL = "skills/nb-tidy/SKILL.md";
const opts = (dir, extra = {}) => ({ library: null, date: "2026-12-25", exitCode: 0, ...extra });

/** Run what a report prints after `npx agent-skills-toolkit`, in the folder it names, with this copy of the command. */
const asPrinted = (command, cwd, ...more) => spawnSync(process.execPath, [path.join(ROOT, JSON.parse(readFileSync(path.join(ROOT, "package.json"), "utf8")).bin["agent-skills-toolkit"]), ...command.split(" "), ...more], { cwd, encoding: "utf8" });

test("text written by the plugin under test cannot add markup to the report about it", () => {
  // Every one of these comes from the subject: its name, a link target, a file name and a waiver's reason.
  const nasty = "<img src=x onerror=alert(1)>";
  const library = { name: nasty, version: "1.0.0\n\n## Result: Pass", description: "d".repeat(30), standard: "0.17", prefix: "`x`|y" };
  const change = { "library.json": JSON.stringify(library), ...edited(SKILL, "references/headings.md", "references/gone|<b>x</b>.md") };
  const config = { rules: { G5: "error" }, suppressions: [{ reqId: "G5", reason: `${nasty} | done\n# Heading` }] };
  withPlugin({ change: { ...change, "RELEASE-NOTES.md": null }, config }, (dir) => {
    const report = evaluate(dir);
    const html = renderHtml(report, opts(dir, { library }));
    assert.ok(report.findings.some((f) => f.suppressed), "the waiver took effect, so its reason is in the report");
    assert.doesNotMatch(html, /<img src=x/);
    assert.doesNotMatch(html, /<b>x<\/b>\.md/);
    assert.match(html, /&lt;img src=x/, "it is shown, escaped, and not dropped");

    const md = renderMarkdown(report, opts(dir, { library }));
    assert.doesNotMatch(md, /^## Result: Pass/m, "a line break in a version cannot forge a section");
    assert.doesNotMatch(md, /^# Heading/m, "nor can one in a waiver's reason");
    const columns = (row) => row.replace(/\\\|/g, "").split("|").length;
    const rows = md.split("\n").map((line, i, all) => [line, all[i - 1] ?? ""]).filter(([line]) => line.startsWith("|"));
    for (const [row, above] of rows) if (above.startsWith("|")) assert.equal(columns(row), columns(above), `a pipe added a column: ${row}`);
    assert.ok(rows.some(([row]) => row.includes("\\|")), "the pipes from the plugin are in a table, escaped");
  });
});

test("text written by the plugin cannot put a live image or link into the Markdown report", () => {
  // The second form brings its own backslashes, to undo an escape that does not double them first.
  for (const payload of ["![x](https://example.invalid/p)", "\\[x\\](https://example.invalid/p)", "``![x](https://example.invalid/p)`", "[x]: https://example.invalid/p"]) {
    const library = { name: payload, version: payload, description: "d".repeat(30), standard: "0.17", prefix: payload };
    const config = { rules: { G5: "error" }, suppressions: [{ reqId: "G5", reason: payload }] };
    withPlugin({ change: { "library.json": JSON.stringify(library), "RELEASE-NOTES.md": null, ...edited(SKILL, "references/headings.md", "references/gone![y](z).md") }, config }, (dir) => {
      const md = renderMarkdown(evaluate(dir), opts(dir, { library, exitCode: 1 }));
      const lines = md.split("\n").filter((l) => l.includes("example.invalid") || l.includes("gone"));
      assert.ok(lines.length >= 4, "the text is still in the report, so there is something to escape");
      // Active means: a "]" that can close a link, after an EVEN number of backslashes.
      for (const line of lines) assert.doesNotMatch(line, /(?<!\\)(?:\\\\)*\][([:]/, line);
    });
  }
});

test("the command a report gives to repeat the run, and every fix prompt, run the same rules as the report", () => {
  const change = { "RELEASE-NOTES.md": null, ...edited(SKILL, "references/headings.md", "references/gone.md") };
  const renamed = edited(SKILL, "name: nb-tidy\n", "name: nb-other\n");
  // The last three chose their own rules. A command that names those rules as a flag would make them the caller's,
  // and published-verdict mode trusts the caller: U4 would then be an error where the report has a warning.
  const lowered = { profile: "house", rules: { U4: "warn", U5: "off", G4: "off", S3: "off", S8: "off" } };
  for (const [files, config, options, command, fixes] of [
    [change, undefined, {}, "check .", 1],
    [change, undefined, { profile: "house" }, "check . --profile house", 2],
    [change, undefined, { profile: "house", mode: "published-verdict" }, "check . --profile house --mode published-verdict", 2],
    [change, { profile: "house" }, { profile: "plain-plugin" }, "check . --profile core", 1],
    [change, { profile: "house" }, {}, "check .", 2],
    [renamed, lowered, {}, "check .", 1],
    [renamed, lowered, { mode: "published-verdict" }, "check . --mode published-verdict", 1],
  ]) {
    withPlugin({ change: files, config, reindex: true }, (dir) => {
      const report = evaluate(dir, options);
      const md = renderMarkdown(report, opts(dir, { exitCode: 1 }));
      assert.ok(md.includes(`To repeat it, run \`npx agent-skills-toolkit ${command}\` in the folder of this plugin.`), command);
      const prompts = deriveResultModel(report, opts(dir)).toFix.map((r) => r.fixPrompt);
      assert.equal(prompts.length, fixes, JSON.stringify([config, options, prompts]));
      for (const prompt of prompts) assert.ok(prompt.includes(`Then, in the folder of this plugin, run npx agent-skills-toolkit ${command} and confirm`), prompt);
      const page = renderHtml(report, opts(dir));
      assert.ok(page.includes(`run <code>npx agent-skills-toolkit ${command}</code> in the folder of this plugin`), "the page too");
      assert.ok(!md.includes(dir) && !page.includes(dir), "and neither shows where the folder is");
      // And the command does what the report says, word for word and in that folder.
      const again = asPrinted(command, dir, "--json");
      const live = (list) => [...new Set(list.filter((f) => f.effectiveSeverity !== "off" && !f.suppressed).map((f) => `${f.reqId} ${f.effectiveSeverity}`))].sort();
      assert.deepEqual(live(JSON.parse(again.stdout).findings), live(report.findings), command);
      assert.equal(JSON.parse(again.stdout).result, report.result, command);
      assert.equal(again.status, report.result === "pass" ? 0 : 1, command);
    });
  }
});

test("a severity that the Standard still holds back is explained in both reports, whichever finding leads, and once", () => {
  const real = evaluate(path.join(ROOT, "tests/fixtures/anti/chain-string-orphan-rules-error"));
  const held = real.findings.find((f) => f.migrationNotice);
  assert.equal(held.reqId, "S4", "the fixture asks for S4 as an error, and the check holds it back");
  const failing = { ...held, severity: "error", effectiveSeverity: "error", migrationNotice: null, message: "another one" };
  const also = { ...held, file: "skills/other/SKILL.md" };
  for (const [what, list] of Object.entries({ alone: [held], "behind an error": [failing, held], twice: [held, also] })) {
    const report = { ...real, findings: list, byRule: { S4: list } };
    const md = renderMarkdown(report, {}), html = renderHtml(report, {});
    assert.equal(md.split("> Severity held back for S4: ").length, 2, `${what}: once in Markdown`);
    assert.equal(html.split("<b>Severity held back</b>").length, 2, `${what}: once in HTML`);
    for (const page of [md, html]) assert.match(page.replace(/&quot;/g, '"'), /capped at warn until Standard 0\.\d+ .*severity before the cap was error/, `${what}: with the whole reason`);
  }
  const none = { ...real, findings: [failing], byRule: { S4: [failing] } };
  assert.doesNotMatch(renderMarkdown(none, {}) + renderHtml(none, {}), /Severity held back/, "the control");
});

test("a rule that the plugin switched off and a published verdict brought back is explained in both reports, whichever finding leads, and once", () => {
  withPlugin({ change: edited(SKILL, "name: nb-tidy\n", "name: nb-other\n"), config: { rules: { U4: "off" } } }, (dir) => {
    const real = evaluate(dir, { mode: "published-verdict" });
    const back = real.findings.find((f) => f.reqId === "U4");
    // The older field says the same thing in fewer cases. The reports print one explanation, and it has to be there
    // whenever the older field is, or a reader would see a warning that nobody asked for.
    assert.ok(back.clampNotice && back.trustNotice, "the control: this finding has both notices");
    const failing = { ...back, effectiveSeverity: "error", clampNotice: null, trustNotice: null, message: "another one" };
    const also = { ...back, file: "skills/other/SKILL.md" };
    for (const [what, list] of Object.entries({ alone: [back], "behind an error": [failing, back], twice: [back, also] })) {
      const report = { ...real, findings: list, byRule: { U4: list } };
      const md = renderMarkdown(report, {}), html = renderHtml(report, {});
      assert.equal(md.split("> Published-verdict trust action for U4: ").length, 2, `${what}: once in Markdown`);
      assert.equal(html.split("<b>Published-verdict trust action</b>").length, 2, `${what}: once in HTML`);
      for (const page of [md, html]) {
        assert.match(page, /A published verdict cannot be weakened by the subject it is about/, `${what}: with the reason`);
        assert.doesNotMatch(page, /Severity held back/, `${what}: under a label of its own`);
      }
    }
  });
});

test("a report is never titled '.', whatever the plugin leaves out", () => {
  // The two kinds of report record their folder in two places.
  for (const [scope, fixture] of [["unknown", "golden/hook-documented"], ["plugin", "audit-corpus-labelled/02-excellent-orphan"]]) {
    const folder = path.join(ROOT, "tests/fixtures", fixture), before = process.cwd();
    process.chdir(folder);
    try {
      const report = evaluate(".");
      assert.deepEqual([report.scope, report.library?.name ?? null, report.target], [scope, null, "."], "the control: only the folder has a name");
      const titled = (when) => {
        assert.match(renderMarkdown(report, {}), new RegExp(`^# ${path.basename(folder)} - `), when);
        assert.match(renderHtml(report, {}), new RegExp(`<title>${path.basename(folder)} - `), when);
      };
      titled("in the folder itself");
      process.chdir(before);
      titled("and from another folder, for a report that was saved");
    } finally { process.chdir(before); }
  }
});

test("a report about a folder that is neither a plugin nor a skill repeats its own run, not a check", () => {
  // `check` can pass such a folder, for example one that holds only hooks.
  const report = evaluate(path.join(ROOT, "tests/fixtures/golden/hook-documented"), { profile: "house", mode: "published-verdict" });
  assert.deepEqual([report.scope, report.result], ["unknown", "could-not-run"]);
  assert.ok(renderMarkdown(report, {}).includes("run `npx agent-skills-toolkit evaluate . --profile house --mode published-verdict` in the folder that was checked."));
});

test("no fix prompt sends its reader to a script that only the toolkit's own repository has", () => {
  for (const { meta } of CHECKS) assert.doesNotMatch(withCommandOf(metaFor(meta.reqId).fixPrompt, {}), /node scripts\//, meta.reqId);
});

test("the command in a marketplace report repeats that report", () => {
  const files = { ".claude-plugin/marketplace.json": JSON.stringify({ name: "c", plugins: [{ name: "notebook-tools", version: "1.2.0", source: "./m" }] }) };
  withPlugin({}, (member) => withFiles({ ...files, "askit.marketplace.json": JSON.stringify({ members: { "notebook-tools": member } }) }, (root) => {
    for (const [given, command] of [[{}, "evaluate ."], [{ profile: "house", mode: "published-verdict" }, "evaluate . --profile house --mode published-verdict"]]) {
      const report = evaluateMarketplace(root, given);
      assert.ok(renderHtml(report, {}).includes(`run <code>npx agent-skills-toolkit ${command}</code> in the folder of this catalogue`), command);
      const again = JSON.parse(asPrinted(command, root, "--json").stdout);
      const said = (r) => r.members.map((m) => `${m.result}: ${m.rules}`);
      assert.deepEqual(said(again), said(report));
      assert.match(said(report)[0], given.profile ? /^pass: .*all 22 house rules/ : /^pass: 13 core rules\. 22 house rules not run/, "the control: the options change the rules");
    }
    assert.match(evaluateMarketplace(root, { searchRoots: [path.dirname(member)] }).run.command, /^npx agent-skills-toolkit evaluate \. --members <dir>$/, "it says that a folder was given, and not which");
  }));
});

test("the command for a single skill runs evaluate, because check reads plugins only", () => {
  withPlugin({ change: edited(SKILL, "references/headings.md", "references/gone.md") }, (dir) => {
    const skill = path.join(dir, path.dirname(SKILL));
    const report = evaluate(skill, { profile: "house" });
    const command = "evaluate . --profile house";
    assert.ok(renderMarkdown(report, {}).includes(`To repeat it, run \`npx agent-skills-toolkit ${command}\` in the folder of this skill.`));
    assert.ok(deriveResultModel(report, {}).toFix[0].fixPrompt.includes(`Then, in the folder of this skill, run npx agent-skills-toolkit ${command} and confirm`));
    const again = asPrinted(command, skill, "--json"), live = (list) => list.filter((f) => f.effectiveSeverity !== "off").map((f) => `${f.reqId} ${f.effectiveSeverity} ${f.message}`);
    assert.deepEqual(live(JSON.parse(again.stdout).findings), live(report.findings), "the same findings from inside the folder");
    assert.equal(again.status, 1);
    const title = (r) => renderMarkdown(r, {}).match(/^# .*$/m)[0];
    assert.equal(title(JSON.parse(again.stdout)), title(report), "and the same title, not one that says \".\"");
    assert.ok(title(report).includes(path.basename(skill)));
    assert.equal(asPrinted("check .", skill).status, 2, "the control: check cannot run on it");
  });
});

test("a file name with line breaks cannot close the code fence around a fix prompt", () => {
  // Only possible on a system that allows such a name, so the finding is edited here instead of the disk.
  const name = "skills/x\n```\n![x](https://example.invalid/p)\n\u2028/SKILL.md";
  withPlugin({ change: edited(SKILL, "references/headings.md", "references/gone.md") }, (dir) => {
    const report = evaluate(dir);
    const u6 = report.findings.find((f) => f.reqId === "U6");
    for (const f of [...report.findings, ...Object.values(report.byRule).flat()]) if (f.reqId === "U6") f.file = name;
    assert.ok(u6 && /<component>/.test(metaFor("U6").fixPrompt), "U6 fires, and its prompt names the file");
    const lines = renderMarkdown(report, opts(dir, { exitCode: 1 })).split("\n");
    let inFence = false;
    for (const line of lines) {
      if (/^```/.test(line)) { inFence = !inFence; continue; }
      if (!inFence) assert.doesNotMatch(line, /(?<!\\)(?:\\\\)*\][([:].*example\.invalid/, line);
    }
    assert.equal(inFence, false, "every fence that opens also closes");
    assert.equal(lines.filter((l) => l.startsWith("![")).length, 0);
  });
});

test("a waived finding is listed with its reason, and counts neither as a failure nor as a rule that did not run", () => {
  withPlugin({ change: { "RELEASE-NOTES.md": null }, config: { rules: { G5: "error" }, suppressions: [{ reqId: "G5", reason: "written elsewhere" }] } }, (dir) => {
    const report = evaluate(dir);
    const m = deriveResultModel(report, opts(dir));
    assert.equal(m.word, "Pass");
    assert.deepEqual(m.waived.map((w) => [w.reqId, w.reason]), [["G5", "written elsewhere"]]);
    assert.match(renderMarkdown(report, opts(dir)), /### Waived findings \(1\)/);
  });
});

test("a run that could not happen says why, and shows no rule as passed", () => {
  withPlugin({ config: { profile: "hosue" } }, (dir) => {
    const report = evaluate(dir);
    const md = renderMarkdown(report, opts(dir, { exitCode: 2 }));
    assert.match(md, /^\*\*Could not run/m);
    assert.match(md, /## Problems with this run/);
    assert.match(md, /hosue/);
    assert.match(visible(renderHtml(report, opts(dir, { exitCode: 2 }))), /Could not run/);
  });
  withFiles({ "notes.txt": "x" }, (dir) => {
    const report = evaluate(dir);
    assert.equal(report.scope, "unknown");
    assert.match(renderMarkdown(report, { date: "2026-12-25", exitCode: 2 }), /Could not run[\s\S]*No rule ran\./);
    assert.match(renderHtml(report, { date: "2026-12-25", exitCode: 2 }), /No rule ran, so there is nothing to report/);
  });
});
const visible = (html) => html.replace(/<(style|script)[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ");

test("a single skill is reported as one, with the rules that apply to a skill", () => {
  withFiles({ "nb-tidy/SKILL.md": pluginFiles()[SKILL].replace("[the heading rules](references/headings.md)", "the heading rules") }, (root) => {
    const dir = path.join(root, "nb-tidy"); // the folder name has to match the skill's name (U4)
    const report = evaluate(dir);
    const md = renderMarkdown(report, opts(dir));
    assert.match(md, /^\*\*Pass: \d+ core rules for a single skill\./m);
    assert.match(md, /No Standard edition claimed\./);
  });
});

test("the advisory blocks say that they change nothing, and are numbered with the rest", () => {
  withPlugin({ change: edited(SKILL, "name: nb-tidy\n", "name: nb-other\n") }, (dir) => {
    const report = applyAdvisory(evaluate(dir), "review", { review: { model: "m", effort: "high", date: "2026-12-25", findings: [{ area: "a", severity: "low", provenance: "judgment", message: "one thing" }] }, insights: ["an insight"] });
    const md = renderMarkdown(report, opts(dir, { reportType: "review" }));
    assert.match(md, /It never changes the result or the exit code/);
    assert.match(md, /one thing/);
    const numbers = [...md.matchAll(/^## (\d\d) /gm)].map((m) => Number(m[1]));
    assert.deepEqual(numbers, numbers.map((_, i) => i + 1), "no section number is skipped or repeated");
    assert.match(md, /Pass with warnings/);
  });
});

test("a component listed as its bare name is shown by that name, also when no house rule runs", () => {
  // A real plugin lists all its components like this. S3 (a house rule) is the only rule that says it is wrong.
  const change = { "library.json": libraryWith((l) => { for (const kind of Object.keys(l.components)) l.components[kind] = l.components[kind].map((c) => c.name); }) };
  withPlugin({ change }, (dir) => {
    const report = evaluate(dir);
    const library = JSON.parse(readFileSync(path.join(dir, "library.json"), "utf8"));
    const { inventory } = deriveResultModel(report, opts(dir, { library }));
    assert.deepEqual(inventory.map((c) => [c.name, c.type]), [["nb-tidy", "skill"], ["nb-checker", "subagent"], ["nb-tidy", "command"]]);
    assert.equal(inventory[0].sizeBytes, report.components.find((c) => c.name === "nb-tidy" && c.type === "skill").sizeBytes, "with what the run measured");
    for (const page of [renderMarkdown, renderHtml]) {
      const out = page(report, opts(dir, { library }));
      assert.ok(out.includes("nb-checker"));
      assert.doesNotMatch(out, /\(unnamed\)/);
    }
  });
});

test("an entry in components that is no object and no name is left out of the report, and the finding about it stays", () => {
  const change = { "library.json": libraryWith((l) => l.components.commands.push(null, "text", 5, ["nb-list"], "")) };
  withPlugin({ change }, (dir) => {
    const report = evaluate(dir, { profile: "house" });
    assert.equal(report.findings.filter((f) => f.reqId === "S3" && /components\.commands entry is missing required string "name"/.test(f.message)).length, 5, "one for each odd entry");
    const library = JSON.parse(readFileSync(path.join(dir, "library.json"), "utf8"));
    const inventory = deriveResultModel(report, opts(dir, { library })).inventory.map((c) => [c.name, c.type]);
    assert.deepEqual(inventory, [["nb-tidy", "skill"], ["nb-checker", "subagent"], ["nb-tidy", "command"], ["text", "command"]]);
    for (const page of [renderMarkdown, renderHtml]) assert.match(page(report, opts(dir, { library })), /components\.commands entry is missing/);
  });
});

test("an advisory file that holds only null, or rows that are no objects, still gives a report", () => {
  const row = { area: "a", severity: "low", provenance: "judgment", message: "a real row", kind: "trigger", id: "a real case", verdict: "pass" };
  const odd = [null, "text", 5, ["a"], row];
  const files = {
    "null.json": "null", "rows.json": JSON.stringify({ review: { findings: odd }, behavioral: { cases: odd }, insights: ["a real insight"] }),
    "text.json": JSON.stringify({ review: { findings: "text" }, behavioral: { cases: "text" } }),
    "object.json": JSON.stringify({ review: { findings: {} }, behavioral: { cases: {} } }),
  };
  withPlugin({}, (plugin) => withFiles(files, (dir) => {
    for (const [type, list, shown] of [["review", "findings", "a real row"], ["behavioral", "cases", "a real case"]]) {
      const run = (file, format) => spawnSync(process.execPath, [path.join(ROOT, "scripts/evaluate.mjs"), plugin, `--report=${type}`, "--advisory", path.join(dir, file), "--format", format], { encoding: "utf8" });
      for (const format of ["text", "json", "md", "html"]) for (const file of Object.keys(files)) {
        const r = run(file, format);
        assert.deepEqual([r.status, r.stderr], [0, ""], `${type}, ${file}, ${format}`);
      }
      assert.deepEqual([JSON.parse(run("null.json", "json").stdout).reportType, type in JSON.parse(run("null.json", "json").stdout)], [type, false]);
      assert.deepEqual(JSON.parse(run("rows.json", "json").stdout)[type][list], odd, "the JSON keeps what the file says");
      if (type === "review") {
        assert.deepEqual(JSON.parse(run("rows.json", "json").stdout).insights, ["a real insight"]);
        for (const format of ["md", "html"]) assert.ok(run("rows.json", format).stdout.includes("a real insight"), format);
      }
      const { stdout } = run("rows.json", "md");
      assert.equal(stdout.split(`## ${type === "review" ? "Review" : "Behavioral evidence"} (advisory)`)[1].split("\n## ")[0].split("\n").filter((l) => l.startsWith("| ")).length, 3, "a header, a line below it, and one row");
      assert.ok(stdout.includes(shown) && run("rows.json", "html").stdout.includes(shown), "the row that can be shown is shown");
    }
  }));
});

test("a value in an advisory file that cannot be turned into text is left out, and the rest of its row stays", () => {
  const odd = { toString: 1 };
  const row = { area: odd, severity: [odd], provenance: "judgment", message: "a real row", kind: odd, id: "a real case", expected: odd, observed: [odd], verdict: "pass" };
  const about = { model: odd, effort: odd, date: odd };
  withPlugin({}, (dir) => {
    for (const [type, block, shown] of [["review", { ...about, findings: [row] }, "a real row"], ["behavioral", { ...about, summary: { fired: odd }, cases: [row] }, "a real case"]]) {
      const report = applyAdvisory(evaluate(dir), type, { [type]: block, insights: [odd, "a real insight"] });
      for (const render of [renderMarkdown, renderHtml]) assert.ok(render(report, { ...opts(dir), reportType: type }).includes(shown), type);
    }
  });
});

test("an advisory file that is missing or is no JSON stops the run with a message, and not with a stack trace", () => {
  withPlugin({}, (plugin) => withFiles({ "broken.json": "{", "lines.json": "{\n\"a\": x\n}\n" }, (dir) => {
    for (const type of ["review", "behavioral"]) for (const file of ["broken.json", "lines.json", "missing.json"]) {
      const r = spawnSync(process.execPath, [path.join(ROOT, "scripts/evaluate.mjs"), plugin, `--report=${type}`, "--advisory", path.join(dir, file)], { encoding: "utf8" });
      assert.deepEqual([r.status, r.stdout], [2, ""], `${type}, ${file}`);
      assert.match(r.stderr, new RegExp(`^--advisory: '.*${file}' cannot be read as a JSON file: [^\\r\\n]+\\r?\\n$`), "one line");
    }
  }));
});

test("the report says which edition a plugin pins, and claims none when it cannot be read", () => {
  withPlugin({}, (dir) => {
    const report = evaluate(dir);
    const pinned = JSON.parse(pluginFiles()["library.json"]);
    assert.match(renderMarkdown(report, opts(dir, { library: pinned })), /\| Standard \| edition v0\.17 \|/);
    assert.match(renderMarkdown(report, opts(dir, { library: JSON.parse(libraryWith((d) => { d.standard = "banana"; })) })), /\| Standard \| No Standard edition claimed\. \|/);
  });
});
