import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { readdirSync, readFileSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { evaluate, formatReport, buildConditional } from "../../scripts/evaluate.mjs";
import { formatGithubAnnotations } from "../../scripts/check.mjs";
import { renderHtml, renderMarkdown } from "../../scripts/lib/report-render.mjs";
import { evaluateMarketplace, formatMarketplaceReport } from "../../scripts/lib/marketplace/evaluate-marketplace.mjs";
import { renderStepSummary } from "../../scripts/gha-step-summary.mjs";
import { renderBanner, withBanner } from "../../scripts/gen-family-registry.mjs";
import { RETIRED_OPTIONS } from "../../scripts/lib/gate-args.mjs";
import { buildResultBadgePayload } from "../../scripts/gen-tier-badge.mjs";
import { renderIndex } from "../../scripts/gen-site-reports.mjs";
import { edited, libraryWith, ROOT, withFiles, withPlugin } from "./_tierless-plugin.mjs";

// AC-1.8 (ADR 0067): nothing a person reads names a level, says "None" or says a plugin "earns" something. The
// defect this guards against was real: a plugin that declared no tier was told in six outputs that it had earned
// Gold. A plugin that still has a tier reads the same, apart from the one line that says the field does nothing.

const LEVEL = /\b(bronze|silver|gold|universal|convergent|tiers?|earn(?:s|ed|ing)?|medals?)\b|\bAdvanced\b|\bNone\b/i;
// "None" and "Advanced" are ordinary words in lower case, so only their capitalised forms count.
const ORDINARY = /^(none|advanced)$/;

/** Every level word in `text`, with a little of what surrounds it. */
function levelsIn(text) {
  const hits = [];
  for (const m of text.matchAll(new RegExp(LEVEL.source, "gi"))) {
    if (!ORDINARY.test(m[0])) hits.push(text.slice(Math.max(0, m.index - 40), m.index + 40).replace(/\s+/g, " "));
  }
  return hits;
}

/** What a browser shows of a page: no styles, scripts or tags, but with the texts of title attributes. */
const visible = (html) => [
  ...[...html.matchAll(/\b(?:title|alt|aria-label)="([^"]*)"/g)].map((m) => m[1]),
  html.replace(/<(style|script)[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " "),
].join("\n");

/** Every human-readable text inside a SARIF document. */
function sarifTexts(node) {
  if (Array.isArray(node)) return node.flatMap(sarifTexts);
  if (node === null || typeof node !== "object") return [];
  return Object.entries(node).flatMap(([key, value]) => (typeof value === "string" ? (/^(text|markdown|name|description)$/.test(key) ? [value] : []) : sarifTexts(value)));
}

function check(dir, ...args) {
  try { return execFileSync(process.execPath, [path.join(ROOT, "scripts/check.mjs"), dir, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }); }
  catch (e) { return String(e.stdout); }
}

/** Everything a person can read about one plugin, by name. */
function outputs(dir) {
  const report = evaluate(dir);
  const opts = { library: JSON.parse(readFileSync(path.join(dir, "library.json"), "utf8")), conditional: buildConditional(dir), date: "2026-12-25", exitCode: report.result === "pass" ? 0 : 1 };
  const json = JSON.parse(check(dir, "--json"));
  const catalogue = { ".claude-plugin/marketplace.json": JSON.stringify({ name: "c", plugins: [{ name: "notebook-tools", version: "1.2.0", source: "./m" }] }), "askit.marketplace.json": JSON.stringify({ members: { "notebook-tools": dir } }) };
  const market = withFiles(catalogue, (root) => evaluateMarketplace(root));
  const marketOpts = { date: "2026-12-25", exitCode: 0 };
  return {
    "check text": check(dir),
    "check annotations": formatGithubAnnotations(json.findings, undefined, json.advisoryFindings),
    "check verdict": json.verdict,
    "evaluate text": formatReport(report),
    "Markdown report": renderMarkdown(report, opts),
    "HTML report": visible(renderHtml(report, opts)),
    SARIF: sarifTexts(JSON.parse(check(dir, "--sarif"))).join("\n"),
    "job summary": renderStepSummary(json),
    "marketplace text": formatMarketplaceReport(market),
    "marketplace Markdown": renderMarkdown(market, marketOpts),
    "family registry": visible(withBanner(renderHtml(market, marketOpts), renderBanner({ measuredAt: "2026-12-25", catalogueSha: "abc1234", failures: [], anyTier: false }))),
    badge: buildResultBadgePayload({ result: report.result, warns: report.summary.warns, core: 13, house: 0, standard: "0.17", sha: "abc1234", gradedAt: "2026-12-25" }).message,
    "published verdict page": visible(renderIndex({ verdict: report.verdict, sha: "abc1234", gradedAt: "2026-12-25", standard: "0.17", registryAvailable: true })),
  };
}

const NOT_A_RESULT = new Set(["check annotations", "SARIF"]); // these list findings, and a sound plugin has none

for (const [name, options, word] of [
  ["a passing plugin", {}, /\bpass\b/i],
  ["a plugin that passes with warnings from house rules it lowered",
    { change: { "library.json": libraryWith((d) => { delete d["agent-targets"]; delete d.prefix; delete d.components; }), "RELEASE-NOTES.md": null, "INDEX.md": null, "AGENTS.md": null, ".github/workflows/ci.yml": null },
      config: { rules: Object.fromEntries(["U2", "S1", "S2", "S3", "G2", "G3", "G4", "G5"].map((r) => [r, "warn"])) } }, /\bpass\b/i],
  ["a failing plugin", { change: edited("skills/nb-tidy/SKILL.md", "references/headings.md", "references/gone.md") }, /\bfail\b/i],
]) {
  test(`AC-1.8: no output names a level - ${name}`, () => {
    withPlugin(options, (dir) => {
      for (const [output, text] of Object.entries(outputs(dir))) {
        assert.equal(typeof text, "string", output);
        assert.deepEqual(levelsIn(text), [], output);
        if (!NOT_A_RESULT.has(output)) assert.match(text, word, `${output} states the result`);
      }
    });
  });
}

// The marketplace report puts that line under a heading of its own, which has to name the field.
const HEADING = /Members that still have a `?tier`?/g;

test("the guard sees a level when there is one: the line about the retired field, and nowhere else", () => {
  const change = { "library.json": libraryWith((d) => { d.tier = "universal"; }), "RELEASE-NOTES.md": null, "AGENTS.md": null };
  withPlugin({ change, config: { profile: "house" } }, (dir) => {
    const notice = evaluate(dir).tierRetirementNotice;
    assert.notDeepEqual(levelsIn(notice), [], "the control: the line names tiers");
    const all = outputs(dir);
    for (const output of ["check text", "evaluate text"]) assert.ok(all[output].includes(notice), `the control: ${output} prints the line`);
    for (const [output, text] of Object.entries(all)) assert.deepEqual(levelsIn(text.replace(/\s+/g, " ").split(notice).join("").replace(HEADING, "").replace(/\bTIER\b/g, "")), [], output);
    assert.match(check(dir), /^Fail: /m, "the control: house rules ran and found errors, so their messages were read");
  });
  assert.deepEqual(levelsIn("none of these, in advanced use"), []);
  assert.equal(levelsIn("Tier: None").length, 2);
});

test("the help of evaluate names no level, and only its two refusals of a retired option say what is retired", () => {
  const evaluateCli = (...args) => {
    const r = spawnSync(process.execPath, [path.join(ROOT, "scripts/evaluate.mjs"), ...args], { encoding: "utf8" });
    return r.stdout + r.stderr;
  };
  const help = evaluateCli("--help");
  assert.match(help, /--report/, "the control: this is the help");
  assert.deepEqual(levelsIn(help), []);
  // Exempt by name: exactly these two messages, and nothing else that the command prints beside them.
  assert.deepEqual(Object.keys(RETIRED_OPTIONS), ["--target-tier", "--report=migration"]);
  for (const [option, message] of Object.entries(RETIRED_OPTIONS)) {
    const printed = evaluateCli(option);
    assert.ok(printed.includes(message), `the control: ${option} prints its own message`);
    assert.notDeepEqual(levelsIn(printed), [], `the control: the message for ${option} does name what is retired`);
    assert.deepEqual(levelsIn(printed.split(message).join("")), [], option);
  }
});

test("no rule message names a level, for a plugin with a tier or without one", () => {
  // Read from the source and not from findings, so a message that no fixture triggers is covered as well.
  const dir = path.join(ROOT, "scripts/checks");
  let scanned = 0;
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".mjs"))) {
    const source = readFileSync(path.join(dir, file), "utf8").replace(/^\s*(\/\/|\*|\/\*).*$/gm, "");
    for (const call of source.matchAll(/\bfinding\(/g)) {
      scanned++;
      const text = callAt(source, call.index);
      assert.match(text, /\breqId: .*\)$/s, `${file}: the scan read the whole call`);
      assert.deepEqual(levelsIn(text.replace(/\$\{[^}]*\}/g, "")), [], `${file}: ${text.slice(0, 160)}`);
    }
  }
  assert.ok(scanned >= 120, `the scan read only ${scanned} messages, so it may have stopped reading them`);
});

/** The source of one call, up to the bracket that closes it. Brackets inside a string do not count. */
function callAt(source, start) {
  let depth = 0, quote = null;
  for (let i = source.indexOf("(", start); i < source.length; i++) {
    const c = source[i];
    if (c === "\\") { i++; continue; }
    if (quote) { if (c === quote) quote = null; continue; }
    if (c === '"' || c === "'" || c === "`") quote = c;
    else if (c === "(") depth++;
    else if (c === ")" && --depth === 0) return source.slice(start, i + 1);
  }
  return source.slice(start);
}
