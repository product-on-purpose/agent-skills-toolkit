import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { CHECKS } from "../../scripts/lib/registry.mjs";
import { REPORT_META, metaFor } from "../../scripts/lib/report-meta.mjs";
import { evaluate } from "../../scripts/evaluate.mjs";
import { gateExitFromFindings } from "../../scripts/check.mjs";
import { renderMarkdown, renderHtml } from "../../scripts/lib/report-render.mjs";
import { STYLE } from "../../scripts/lib/report-shared.mjs";
import { evaluateMarketplace } from "../../scripts/lib/marketplace/evaluate-marketplace.mjs";
import { assertNoDashes, assertSelfContainedHtml, assertSnapshot } from "./_report-asserts.mjs";
import { edited, ROOT, withFiles, withPlugin } from "./_tierless-plugin.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES = path.resolve(HERE, "../fixtures");
const SF = path.join(FIXTURES, "golden/silver-fixture"); // a plugin that passes the core rules and fails three house rules
const LONE = path.join(FIXTURES, "golden/lone-skill"); // a component

// Build the opts the way the evaluate.mjs CLI does, so tests render against a realistic options bag.
function optsFor(r, target) {
  let library = null;
  if (target) {
    const p = path.join(target, "library.json");
    if (existsSync(p)) library = JSON.parse(readFileSync(p, "utf8"));
  }
  const forGate = r.findings.filter((f) => !f.suppressed).map((f) => ({ ...f, severity: f.effectiveSeverity ?? f.severity }));
  const { exitCode } = gateExitFromFindings(forGate);
  return { library, date: "2026-01-01", exitCode, reportType: "conformance" };
}

// The fixture checked with every rule, so the report has house findings in it to render.
const evaluated = () => evaluate(SF, { profile: "house" });

/** A real report whose only finding is an error of U1 with this message, for text that no fixture can hold. */
function reportWith(message) {
  const f = { check: "library-json", severity: "error", effectiveSeverity: "error", provenance: "objective", message, file: "library.json", reqId: "U1" };
  const r = evaluate(SF);
  return { ...r, result: "fail", exitCode: 1, findings: [f], byRule: { U1: [f] }, checks: r.checks.map((c) => (c.reqId === "U1" ? { ...c, outcome: "fail" } : c)) };
}

// --- report-meta coverage (the dogfood guard for a future spine addition) ---

test("report-meta: every spine reqId has a REPORT_META entry", () => {
  const missing = CHECKS.map((m) => m.meta.reqId).filter((r) => !REPORT_META[r]);
  assert.deepEqual(missing, [], `REPORT_META missing entries for: ${missing.join(", ")}`);
});

test("report-meta: metaFor returns a safe default for an unmapped reqId", () => {
  const d = metaFor("U99");
  assert.equal(typeof d.why, "string");
  assert.equal(d.fixPrompt, "");
  assert.equal(d.effort, "");
});

test("report-meta: no row names a level or tells a reader to declare one", () => {
  for (const { meta } of CHECKS) assert.doesNotMatch(JSON.stringify(metaFor(meta.reqId)), /\b(tiers?|bronze|silver|gold|universal|convergent|medals?)\b|\bAdvanced\b/i, meta.reqId);
});

// --- renderer contract ---

test("rendered MD and HTML contain no em-dash or en-dash", () => {
  const r = evaluated();
  const o = optsFor(r, SF);
  assertNoDashes(renderMarkdown(r, o), "MD");
  assertNoDashes(renderHtml(r, o), "HTML");
});

test("renderHtml is self-contained: no external asset, web font, or network reference", () => {
  const r = evaluate(SF);
  assertSelfContainedHtml(renderHtml(r, optsFor(r, SF)));
});

test("renderHtml links every section from the contents list, in the order and with the number it has on the page", () => {
  const r = evaluated();
  const html = renderHtml(r, optsFor(r, SF));
  const links = [...html.slice(html.indexOf('id="toc"'), html.indexOf("</nav>")).matchAll(/<a href="#([^"]+)"><span class="ix">([^<]+)<\/span><span>([^<]+)</g)].map((m) => m.slice(1, 4));
  const sections = [...html.matchAll(/<section id="([^"]+)"><div class="seclabel"><span class="num">([^<]+)<\/span><h2 class="sec">([^<]+)</g)].map((m) => m.slice(1, 4));
  assert.deepEqual(links, [["s01", "--", "Result"], ...sections]);
  assert.ok(html.includes('id="s01"'), "and the first link has a target as well");
  assert.deepEqual(sections.map(([id]) => id), ["summary", "checked", "rules", "fix", "reading", "why", "advisories", "health"]);
  assert.deepEqual(sections.map(([, n]) => Number(n)), sections.map((_, i) => i + 1));
});

// F4 (E12): one table says why each rule matters, once per report, and covers EVERY rule, the ones that passed or did not
// run included. It comes from REPORT_META, so it costs no model tokens.
test("both reports say why every rule matters, and which kind of rule it is", () => {
  const r = evaluated();
  const md = renderMarkdown(r, optsFor(r, SF)), html = renderHtml(r, optsFor(r, SF));
  const inMd = md.slice(md.search(/^## \d\d Why each rule matters/m)), inHtml = html.slice(html.indexOf('<section id="why"'));
  const escaped = (s) => s.replace(/'/g, "&#39;").replace(/"/g, "&quot;");
  for (const { meta } of CHECKS) {
    const kind = meta.provenance === "house" ? "House" : "Core", why = REPORT_META[meta.reqId].why;
    assert.ok(inMd.includes(`| ${meta.reqId} ${meta.id} | ${kind} | ${why} |`), `Markdown: ${meta.reqId}`);
    assert.ok(inHtml.includes(`<td><code>${meta.reqId}</code> ${meta.id}</td><td>${kind}</td><td>${escaped(why)}</td>`), `HTML: ${meta.reqId}`);
  }
});

test("renderHtml has a left TOC, a print control, and a print stylesheet", () => {
  const r = evaluate(SF);
  const html = renderHtml(r, optsFor(r, SF));
  assert.ok(/id="toc"/i.test(html), "a TOC nav element");
  assert.ok(/window\.print\(\)/.test(html), "a print control");
  assert.ok(/@media print/.test(html), "a print stylesheet");
  assert.ok(/#5c7cfa/i.test(html), "the on-brand accent");
});

test("a hostile finding message is escaped in HTML and does not break the MD table", () => {
  const hostile = reportWith("bad <script>alert(1)</script> and a | pipe");
  const html = renderHtml(hostile, optsFor(hostile));
  assert.ok(!/<script>alert\(1\)<\/script>/.test(html), "raw <script> must not survive into the HTML");
  assert.ok(/&lt;script&gt;/.test(html), "the angle brackets must be escaped");
  const md = renderMarkdown(hostile, optsFor(hostile));
  const pipeLines = md.split("\n").filter((l) => l.startsWith("|") && l.includes("pipe"));
  assert.equal(pipeLines.length, 2, "the finding is in the summary table and in the table of the core rules");
  for (const line of pipeLines) assert.ok(/a \\\| pipe/.test(line), "a literal pipe in a cell must be escaped so it does not add a column");
});

// CodeQL js/incomplete-sanitization (high), pre-existing since v1.4.0 and surfaced by the workflow's
// first PR run. Escaping the pipe WITHOUT escaping backslashes first is self-defeating: the two
// characters \| became \\| , which Markdown reads as one literal backslash followed by a BARE pipe, so
// the payload walked out of the cell and opened a new column. The test above uses a bare pipe and
// therefore could never catch it. This one uses the escape-the-escape payload.
const BACKSLASH = String.fromCharCode(92);
test("a backslash-pipe payload cannot escape a Markdown table cell (CodeQL js/incomplete-sanitization)", () => {
  const hostile = reportWith(`safe${BACKSLASH}| INJECTED | tail`);
  const rowsWith = (md, text) => md.split("\n").filter((l) => l.startsWith("|") && l.includes(text));
  const rows = rowsWith(renderMarkdown(hostile, optsFor(hostile)), "INJECTED");

  // Count pipes the way Markdown actually reads them, left to right: a pipe is ESCAPED only when the
  // run of backslashes immediately before it is ODD. Naive textual stripping of the substring "\|" is
  // exactly the mistake that let this defect live - in `safe\\|` it "finds" an escape, but Markdown has
  // already consumed `\\` as one literal backslash and meets a BARE pipe.
  const unescapedPipes = (line) => {
    let n = 0;
    for (let i = 0; i < line.length; i++) {
      if (line[i] !== "|") continue;
      let slashes = 0;
      for (let j = i - 1; j >= 0 && line[j] === BACKSLASH; j--) slashes++;
      if (slashes % 2 === 0) n++; // even run (including zero) means the pipe itself is live
    }
    return n;
  };

  // The control: the same row shape with a message carrying no pipe at all. Its live-pipe count IS the
  // table's structural column count, so this survives the table gaining a column later.
  const control = reportWith("benign message");
  const controlRows = rowsWith(renderMarkdown(control, optsFor(control)), "benign message");
  assert.equal(rows.length, 2, "the payload is in two tables");
  assert.deepEqual(rows.map(unescapedPipes), controlRows.map(unescapedPipes), `the payload must contribute no LIVE pipe: ${rows.join("\n")}`);
});

test("component scope renders without a tier or climb and does not throw", () => {
  const r = evaluate(LONE);
  assert.equal(r.scope, "component");
  let md;
  assert.doesNotThrow(() => { md = renderMarkdown(r, optsFor(r, LONE)); renderHtml(r, optsFor(r, LONE)); });
  assert.ok(!/Tier:/.test(md), "a component must not print a Tier line");
  assert.ok(!/The climb/i.test(md), "a component must not render the climb section");
});

test("the renderer is a pure projection: it mutates nothing and renders the source verdict", () => {
  const r = evaluated(), before = structuredClone(r);
  const o = optsFor(r, SF);
  const md = renderMarkdown(r, o);
  renderHtml(r, o);
  assert.deepEqual(r, before, "the report must be unchanged after render");
  assert.ok(md.includes(`**${r.verdict}**`), "the rendered verdict must equal the source verdict");
});

test("a saved report without a verdict is refused, and never shown as a pass", () => {
  // Version 1.23.0 and older wrote neither field, and the result of such a report would read "Pass".
  const { result, verdict, ...older } = evaluated();
  assert.equal(result, "fail", "the control: the run it came from failed");
  for (const render of [renderMarkdown, renderHtml]) {
    assert.throws(() => render(older, {}), /has no verdict.*Version 1\.24\.0 or an older one wrote it\. Run evaluate again/);
    assert.throws(() => render({ ...older, verdict }, {}), /has no verdict/, "a sentence alone is not enough");
    // This is what 1.24.0 wrote for a plugin with a tier: it passed, although rules above its tier failed.
    assert.throws(() => render({ ...older, result: "pass", tier: "convergent" }, {}), /has no verdict/, "nor a machine value alone");
    assert.throws(() => render({ ...older, result: "green", verdict }, {}), /has no verdict/, "nor a word that is not a result");
  }
});

test("a report rendered without an exit code states the one that goes with its result", () => {
  const r = evaluated();
  assert.match(renderMarkdown(r, {}), /^\| Exit code \| 1 \|$/m);
  assert.match(renderHtml(r, {}), />Exit code 1</);
  // A saved report of format 1 carries none, and its result answers the question.
  const { exitCode, ...older } = r;
  assert.equal(exitCode, 1);
  assert.match(renderMarkdown(older, {}), /^\| Exit code \| 1 \|$/m);
});

// ADR 0063 sec 1: "a section of its own, after the conformance findings" - rendered only when there is
// something to show. Exercised with a hand-built advisory array spliced onto a real evaluate() report,
// rather than through a live fixture run.
test("renderMarkdown and renderHtml render an Advisory section only when advisoryFindings is non-empty", () => {
  const base = evaluated();
  const withFinding = { ...base, advisoryFindings: [{ advisoryId: "ADV1", provenance: "vendor-cited", message: "frontmatter key outside the Skills API whitelist", file: "skills/x/SKILL.md" }] };
  const withoutFinding = { ...base, advisoryFindings: [] };

  const mdWith = renderMarkdown(withFinding, optsFor(withFinding, SF));
  const mdWithout = renderMarkdown(withoutFinding, optsFor(withoutFinding, SF));
  assert.match(mdWith, /^## 07 Advisory \(informational\)/m);
  assert.match(mdWith, /ADV1/);
  assert.doesNotMatch(mdWithout, /Advisory \(informational\)/);

  const htmlWith = renderHtml(withFinding, optsFor(withFinding, SF));
  const htmlWithout = renderHtml(withoutFinding, optsFor(withoutFinding, SF));
  assert.match(htmlWith, /id="advisories"/);
  assert.match(htmlWith, /href="#advisories"/, "the TOC must link to the section when it exists");
  assert.match(htmlWith, /ADV1/);
  assert.doesNotMatch(htmlWithout, /id="advisories"/);
  assert.doesNotMatch(htmlWithout, /href="#advisories"/);
});

// --- every report type, for every result, through the command itself ---

const HEADINGS = "references/headings.md", GONE = "references/gone.md", SKILL = "skills/nb-tidy/SKILL.md";
/** The one file that the plugin lacks for a "go", so that only its result can turn the release report into a "no-go". */
const RELEASED = { "package.json": JSON.stringify({ name: "notebook-tools", version: "1.2.0" }) };
/** The four results a run can have, and a plugin for each. */
const STATES = [
  ["Pass", 0, { change: RELEASED }],
  ["Pass with warnings", 0, { change: { ...RELEASED, ...edited(SKILL, "name: nb-tidy\n", "name: nb-other\n") } }],
  ["Fail", 1, { change: { ...RELEASED, ...edited(SKILL, HEADINGS, GONE) } }],
  ["Could not run", 2, { change: RELEASED, config: { profile: "hosue" } }],
];
const ADVISORY = {
  review: { model: "model-r", effort: "high", date: "2026-01-01", findings: [{ area: "scoping", severity: "major", provenance: "judgment", message: "a review finding" }] },
  insights: ["an insight"],
  behavioral: { model: "model-b", effort: "low", date: "2026-01-01", cases: [{ kind: "trigger", id: "a-case", expected: "fires", observed: "silent", verdict: "fail" }], summary: { fired: 0, missed: 1, behaviorPass: 0, behaviorFail: 0 } },
};
const TYPES = {
  conformance: { args: [], md: /^\| Report type \| Rule check \|$/m, html: /<h2>All 35 rules<\/h2>/ },
  release: { args: [], md: /^## Release readiness$/m, html: /<h2>Release readiness: (NO-)?GO<\/h2>/ },
  review: { args: ["--advisory"], md: /^\| scoping \| major \| judgment \| a review finding \|$/m, html: /<td>a review finding<\/td>/ },
  behavioral: { args: ["--advisory"], md: /^\| trigger \| a-case \| fires \| silent \| fail \|$/m, html: /<td>silent<\/td>/ },
};

for (const [word, exit, plugin] of STATES) {
  test(`the four report types state "${word}" in Markdown and in HTML, and the command exits ${exit}`, () => {
    withPlugin(plugin, (dir) => withFiles({ "advisory.json": JSON.stringify(ADVISORY) }, (beside) => {
      for (const [type, expected] of Object.entries(TYPES)) {
        const run = (format) => {
          const more = expected.args.length ? ["--advisory", path.join(beside, "advisory.json")] : [];
          const r = spawnSync(process.execPath, [path.join(ROOT, "scripts/evaluate.mjs"), dir, "--report", type, "--format", format, ...more], { encoding: "utf8" });
          assert.deepEqual([r.status, r.stderr], [exit, ""], `${type} ${format}`);
          return r.stdout;
        };
        const md = run("md"), html = run("html");
        assert.match(md, new RegExp(`^\\*\\*${word}: `, "m"), `${type}: the headline`);
        assert.match(md, new RegExp(`^\\| Result \\| ${word} \\|\\n\\| Exit code \\| ${exit} \\|$`, "m"), type);
        assert.match(md, expected.md, `${type}: its own block`);
        const tone = { Pass: "pass", "Pass with warnings": "warn" }[word] ?? "fail";
        assert.ok(html.includes(`<div class="seal ${tone}"><div><div class="word">${word}</div></div></div>`), `${type}: the seal`);
        assert.ok(html.includes(`<div class="vg">${word}</div>`), type);
        assert.match(html, expected.html, `${type}: its own block in HTML`);
        assertSelfContainedHtml(html);
        for (const page of [md, html]) assert.doesNotMatch(page, /undefined|\[object Object\]|NaN/, type);
        if (type === "release") {
          const go = exit === 0 ? "GO" : "NO-GO";
          assert.ok(md.includes(`**Verdict: ${go} for release.**`), "a plugin that fails or could not be checked is no-go");
          assert.ok(md.includes(`| Gate exit code | ${exit} (${exit === 0 ? "clean" : "fails"}) |`));
          assert.ok(html.includes(`Release readiness: ${go}<`));
        }
      }
    }));
  });
}

// --- the page style ---

test("a name or a version in library.json that is no text does not stop a report, and a number stays visible", () => {
  // An object like this one cannot be turned into text. The Markdown and the HTML report ended with a stack trace.
  const odd = { toString: 1 };
  const library = { name: odd, version: odd, prefix: odd, components: { skills: [{ name: odd, version: odd }, { name: [odd] }, { name: 7, version: 2 }, { name: "tfs-hello", version: "1.0.0" }] } };
  const r = evaluate(SF);
  const md = renderMarkdown(r, { ...optsFor(r, SF), library }), html = renderHtml(r, { ...optsFor(r, SF), library });
  assert.match(md, /^# silver-fixture - /m, "the name of the folder stands in");
  assert.equal(md.split("\n").filter((l) => l.startsWith("| (unnamed) | skill |  |")).length, 2, "each odd component keeps its row");
  assert.match(md, /^\| 7 \| skill \| 2 \|/m);
  assert.match(md, /^\| tfs-hello \| skill \| 1\.0\.0 \|/m);
  assert.equal(html.split("(unnamed)").length - 1, 2);
  assert.match(html, /<h1>silver-fixture</);
});

test("the page style has no rule, no variable and no name that the reports do not use, and none for a level", () => {
  const pages = [];
  const page = (report, type, extra) => pages.push(renderHtml({ ...report, reportType: type, ...extra }, { reportType: type }));
  for (const [word, , plugin] of STATES) {
    withPlugin(plugin, (dir) => {
      const report = evaluate(dir, { profile: word === "Fail" ? "house" : undefined });
      const release = { goNoGo: "go", gateExit: 0, versionConsistency: { ok: true, detail: "" }, notesPresent: true, summary: null };
      page(report, "release", { release });
      page(report, "review", { review: { ...ADVISORY.review, findings: [...ADVISORY.review.findings, { severity: "minor" }] }, insights: ADVISORY.insights });
      page(report, "behavioral", { behavioral: ADVISORY.behavioral });
    });
  }
  const catalogue = (plugins) => ({ ".claude-plugin/marketplace.json": JSON.stringify({ name: "c", plugins }), "one/library.json": JSON.stringify({ name: "one", version: "1.0.0", description: "One plugin.", standard: "0.17" }) });
  const one = { name: "one", version: "1.0.0", source: "./one" }, gone = { name: "gone", source: "./gone" }, remote = { name: "far", source: { source: "url", url: "https://example.com/far.git" } };
  for (const plugins of [[one], [one, gone, remote], [remote]]) withFiles(catalogue(plugins), (root) => pages.push(renderHtml(evaluateMarketplace(root), {})));

  const used = new Set(pages.flatMap((html) => [...html.matchAll(/\bclass="([^"]*)"/g)].flatMap((m) => m[1].split(/\s+/))));
  for (const byScript of ["active", "ok"]) used.add(byScript); // the page's own script sets these two
  const selectors = STYLE.replace(/\{[^{}]*\}/g, "{}");
  const styled = new Set([...selectors.matchAll(/\.([a-z][\w-]*)/gi)].map((m) => m[1]));
  assert.ok(styled.size > 60, `the control: the scan read ${styled.size} class names`);
  assert.deepEqual([...styled].filter((c) => !used.has(c)), [], "a class that no report writes");

  const defined = [...STYLE.matchAll(/(--[\w-]+):/g)].map((m) => m[1]);
  assert.ok(defined.length > 25, "the control: the scan read the variables");
  const read = new Set(pages.flatMap((html) => [...html.matchAll(/var\((--[\w-]+)\)/g)].map((m) => m[1])));
  assert.deepEqual(defined.filter((v) => !read.has(v)), [], "a variable that nothing reads");
  assert.deepEqual([...read].filter((v) => !defined.includes(v)), [], "a variable that nobody defines");
  assert.doesNotMatch(STYLE, /bronze|silver|gold|tier/i);
  for (const html of pages) assert.doesNotMatch(html, /class="[^"]*\b(bronze|silver|gold|\w*-?tier)\b/i);
});

// --- golden snapshots: the byte-for-byte regression lock (regenerate with UPDATE_SNAPSHOTS=1) ---

const SNAP_DIR = path.join(FIXTURES, "golden/report-render");

for (const [name, render] of [["silver-fixture.expected.md", renderMarkdown], ["silver-fixture.expected.html", renderHtml]]) {
  test(`renderer matches the committed golden snapshot: ${name}`, () => {
    const r = evaluated();
    assertSnapshot(render(r, optsFor(r, SF)), SNAP_DIR, name);
  });
}
