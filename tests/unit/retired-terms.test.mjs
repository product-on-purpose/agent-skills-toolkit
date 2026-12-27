// what-it-is:   the guard that keeps the retired quality levels out of this repository (ADR 0067, AC-4.7)
// what-it-does: reads every text file that git tracks and fails on a name of a level, on a wrong marker of a dated
//               record, and on a part of the allowlist that allows nothing. It then shows itself failing, on
//               text in memory
// why:          a plugin has no tier any more. One forgotten line sends an author looking for a level to reach
// used-by:      npm test. The words, the allowlist and the marker logic are in _retired-terms.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ALLOW, explain, GUARD_FILES, LIVING_INTERNAL, MARKED_PAGES, markersIn, readFiles, RETIRING, scan, termsIn } from "./_retired-terms.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const files = readFiles(ROOT);
const textOf = (file) => files.find((f) => f.file === file).text;
const base = scan(files);
const list = (x) => (Array.isArray(x) ? x : [x]);

/** The words that the scan reports for one file. */
const found = (file, text) => scan([{ file, text }]).findings.map((f) => f.word);
/** What one more paragraph at the end of a real file adds. A real leftover in that file is the business of the first test alone. */
const planted = (file, line) => found(file, `${textOf(file)}\n\n${line}\n`).slice(found(file, textOf(file)).length);

test("AC-4.7: no current page, skill, script, schema, workflow or test names a retired level", () => {
  assert.ok(base.findings.length + base.markers.length + base.idle.length === 0, `\n${explain(base)}`);
});

test("the scan reaches every kind of file", () => {
  const read = new Set(files.filter((f) => f.text).map((f) => f.file));
  assert.ok(read.size > 1000, `only ${read.size} files were read`);
  for (const file of ["README.md", "CHANGELOG.md", "STANDARD.md", "action.yml", "library.json", "package.json", "docs/reference/rules.md", "site/src/content/docs/index.mdx", "site/public/favicon.svg",
    "scripts/check.mjs", "schemas/report.v2.json", "templates/seed-plugin/library.json", ".github/workflows/ci.yml", ...LIVING_INTERNAL]) assert.ok(read.has(file), file);
  for (const folder of ["skills/", "agents/", "commands/", "evals/", "foundation/", "tests/unit/", "tests/fixtures/"]) assert.ok([...read].some((f) => f.startsWith(folder)), folder);
});

// ---------------------------------------------------------------------------------------------------------------
// It fails when it should
// ---------------------------------------------------------------------------------------------------------------

test("RED: a planted line is found in each kind of file", () => {
  for (const [file, line, words] of [
    ["README.md", "This plugin earns Silver.", ["Silver"]],
    ["docs/reference/rules.md", "Every Universal check runs first.", ["Universal"]],
    ["docs/tutorials/start-a-plugin.md", "Your next step is the Gold tier.", ["Gold", "tier"]],
    ["site/src/content/docs/index.mdx", "| Plugin | Advanced |  |", ["Advanced"]],
    ["skills/askit-evaluate/SKILL.md", "Report the declared tier and what blocks the next one.", ["tier"]],
    ["agents/askit-reviewer.md", "metadata:\n  tier: convergent", ["tier", "convergent"]],
    ["templates/seed-plugin/library.json", "\"tier\": \"universal\",", ["tier", "universal"]],
    ["scripts/check.mjs", "const targetTier = GOLD_CHECKS;", ["Tier", "GOLD"]],
    ["scripts/lib/registry.mjs", "// graded Advanced by the toolkit", ["Advanced"]],
    ["schemas/report.v2.json", "\"enum\": [\"bronze\"]", ["bronze"]],
    [".github/workflows/ci.yml", "- name: Tier report", ["Tier"]],
    ["evals/README.md", "A Bronze plugin needs no case.", ["Bronze"]],
    ["tests/unit/config.test.mjs", "// the Convergent checks", ["Convergent"]],
    ["foundation/README.md", "The basis of each tier.", ["tier"]],
    ["docs/internal/RELEASE.md", "Check that the plugin still reads Gold.", ["Gold"]],
  ]) {
    if (!files.some((f) => f.file === file)) assert.fail(`${file} is gone, so choose another file of its kind`);
    assert.deepEqual(planted(file, line), words, `${file}: ${line}`);
  }
});

test("RED: a term is found when a line end splits it, in a name, in an anchor, in a badge and in the text of an image", () => {
  for (const [text, words] of [
    ["The plugin declares\nAdvanced and stops there.", ["Advanced"]],
    ["These are the Universal\n// checks of the Standard.", ["Universal"]],
    ["> the grade is\n> Universal", ["Universal"]],
    ["[x](../rules.md#the-universal-checks)", ["universal"]],
    ["[x](#gold-checks)", ["gold"]],
    ["![Tier: Gold](https://img.shields.io/badge/tier-Gold%20(advanced)-yellow)", ["Tier", "Gold", "tier", "Gold", "advanced"]],
    ["https://img.shields.io/badge/conformance%3Agold-blue", ["gold"]],
    ["<img alt=\"Silver badge\" src=\"badge.png\">", ["Silver"]],
    ["<text x=\"4\">BRONZE</text>", ["BRONZE"]],
    ["isTierValid, next_tier, multi-tiered", ["Tier", "tier", "tiered"]],
    ["Universal (`U1-U9`)", ["Universal"]],
    ["the plugin was green at\n      // Advanced and then failed", ["Advanced"]],
  ]) assert.deepEqual(termsIn(text).map((t) => t.word), words, text);
  const [byName] = scan([{ file: "docs/tutorials/climb-to-gold.md", text: "# Add house rules\n" }]).findings;
  assert.deepEqual([byName.word, byName.line], ["gold", 0]);
  assert.match(explain({ findings: [byName] }), /climb-to-gold\.md: "gold" in the name of the file/);
});

test("RED: a level name with a capital letter is found in the forms that the old pages gave it", () => {
  for (const [text, words] of [
    ["The full Universal set is documented.", ["Universal"]],
    ["| Skill | 3.1 (Universal) | yes |", ["Universal"]],
    ["| Output style | 2.3 (Advanced) | yes |", ["Advanced"]],
    ["Documentation is Universal (markdown is portable on both agents).", ["Universal"]],
    ["Output styles are an Advanced, agent-specific capability.", ["Advanced"]],
    ["It moves the result from \"Advanced, 0 errors\" to a failure.", ["Advanced"]],
    ["The toolkit stays unchanged: Advanced 0/0.", ["Advanced"]],
    ["The Bronze/Universal/Advanced words.", ["Bronze", "Universal", "Advanced"]],
    ["A triggering eval set is a Universal SHOULD.", ["Universal"]],
    ["Upgrade this plugin from Universal to Advanced.", ["Universal", "Advanced"]],
    ["Move from `universal` to `advanced`.", ["universal", "advanced"]],
    ["This plugin is rated Advanced by the toolkit.", ["Advanced"]],
    ["A plugin must be Advanced or higher.", ["Advanced"]],
    ["It moved from Advanced / 0 errors to None / 2 errors.", ["Advanced"]],
    ["It reports Advanced with 0 errors.", ["Advanced"]],
    ["The settings page declares Advanced, and the options are rated Advanced.", ["Advanced", "Advanced"]],
    ["Universal, then the rest. Universal and Advanced both.", ["Universal", "Advanced"]],
    ["It needs `universal` or higher.", ["universal"]],
  ]) assert.deepEqual(termsIn(text).map((t) => t.word), words, text);
});

test("a capital letter alone makes no level: a label, a longer name and the start of a sentence are no finding", () => {
  for (const text of ["See the Advanced section of the settings page.", "Open the Advanced tab, then save.", "Click **Advanced**, then \"Save\".", "Choose Advanced (at the bottom).", "The \"Advanced\" button is grey.", "Under Advanced, name the folder.",
    "Go to Settings, then Advanced.", "Go to Tools, then to Advanced.", "Go to the repository settings and then to **Advanced**.", "Settings / Advanced.", "In the menu, Advanced (the last entry) has it.", "Open the Advanced tab / the menu.", "The levels are Basic, Advanced / Expert.",
    "A Universal Windows Platform app.", "It reads Universal Analytics data.", "Advanced users write their own rules.", "Universal support is not a goal.", "**Advanced:** pass a second folder.", "- Advanced usage",
    "Useful to a beginner and to an advanced author.", "The advice is universal and advanced.", "From the basics to advanced topics."]) assert.deepEqual(termsIn(text), [], text);
});

test("ordinary words are no finding: grade, golden, frontier, advanced users, and the name of the Standard", () => {
  for (const text of ["12 plugins were graded, and 3 were not-graded.", "The golden fixture reads Pass.", "A frontier model.", "audience: advanced", "level: advanced", "For advanced users.", "Section 8.1 is not universal.",
    "A pin advanced by a tool.", "Conforms to the Advanced Skill Library Standard.", "the Advanced Skill\nLibrary Standard's conformance gate", "Core rules, then house rules.\n\nAdvanced\n\nChecks run on every push."]) assert.deepEqual(termsIn(text), [], text);
});

/** Every file that the scan reads for terms, each with one more paragraph. In the two files with old sections it stands on top, outside each section. */
const readWith = (line) => files.filter(({ file, text }) => text && !GUARD_FILES.includes(file) && !(file.startsWith("docs/internal/") && !LIVING_INTERNAL.includes(file)) && !/package-lock\.json$/.test(file))
  .map(({ file, text }) => ({ file, text: /^(?:CHANGELOG|RELEASE-NOTES)\.md$/.test(file) ? `${line}\n\n${text}` : `${text}\n\n${line}\n` }));
/** How many findings a file has, and how many of them are one word. */
const count = (findings) => (file, word) => findings.filter((f) => f.file === file && (!word || f.word === word)).length;

test("RED: no entry of the allowlist opens a whole file. A medal and a level name are found in every file that is read", () => {
  const LINE = "This plugin reached Silver, and it passes the Convergent checks.";
  const tried = readWith(LINE), heard = count(scan(tried).findings), before = count(base.findings);
  assert.ok(tried.length > 700, `only ${tried.length} files were tried`);
  assert.deepEqual(tried.map((f) => f.file).filter((f) => ["Silver", "Convergent"].some((w) => heard(f, w) !== before(f, w) + 1)), []);
});

test("RED: the word tier is found in every file but the ones that the allowlist names one by one for it", () => {
  const LINE = "It raises the next tier.";
  const heard = count(scan(readWith(LINE)).findings), before = count(base.findings);
  const deaf = readWith(LINE).map((f) => f.file).filter((f) => heard(f) === before(f));
  assert.deepEqual(deaf.filter((f) => !f.startsWith("tests/")), ["docs/how-to/drop-the-tier.md"]);
  const named = new Set(ALLOW.flatMap((e) => list(e.file)).filter((f) => typeof f === "string"));
  assert.deepEqual(deaf.filter((f) => !named.has(f)), []);
});

// ---------------------------------------------------------------------------------------------------------------
// History
// ---------------------------------------------------------------------------------------------------------------

const LEFTOVER = "The gate reports Silver.";

test("a frozen record may name a level, and the four living internal pages may not", () => {
  for (const file of ["docs/internal/decisions/0024-documentation-depth-and-discoverability.md", "docs/internal/RELEASE-HISTORY.md", "docs/internal/release-plans/plan_v1.0.0/PHASE-1-PLAN.md", "site/package-lock.json"]) assert.deepEqual(found(file, LEFTOVER), [], file);
  for (const file of LIVING_INTERNAL) assert.deepEqual(planted(file, LEFTOVER), ["Silver"], file);
});

test("in the changelog and the release notes, a section about 1.24.0 or older is history, and a newer one is read", () => {
  const text = `# x\n\n## [Unreleased]\n\nNEW\n\n## [1.24.0] - 2026-12-25\n\nOLD\n\n### Changed\n\nOLD\n\n## 1.9.3\n\nOLD\n`;
  for (const file of ["CHANGELOG.md", "RELEASE-NOTES.md"]) {
    assert.deepEqual(found(file, text.replaceAll("OLD", LEFTOVER)), [], file);
    assert.deepEqual(found(file, text.replace("NEW", LEFTOVER)), ["Silver"], file);
    for (const heading of ["## [1.24.1] - 2027-01-01", "## 1.25.0", "## 2.0.0"]) assert.deepEqual(found(file, text.replace("## [Unreleased]", heading).replace("NEW", LEFTOVER)), ["Silver"], `${file}, ${heading}`);
  }
});

// Notes as somebody may write them. None of them has to name a tier, a level or an old address, and each of them may.
const NOTES_2 = [
  "The tiers are gone, and so is `computeTierReport`. The page /reference/gold-checks/ leads to the rules.",
  "The quality tiers are retired. Every plugin runs the 13 core rules, and you choose the house rules. Read `docs/how-to/drop-the-tier.md` if your `library.json` still has a `tier`.",
  "Bronze, Silver and Gold are gone. A plugin runs the core rules, and it chooses its house rules.",
  "Every plugin runs the 13 core rules now. You choose the house rules.",
].map((text) => `## 2.0.0 - 2027-01-01\n\n${text}\n\n`);
/** The real files as a release leaves them: `change` gets the changelog, and the notes get a section for 2.0.0 while they have none. */
const released = (change, notes) => files.map((f) => (f.file === "CHANGELOG.md" ? { ...f, text: change(f.text.replaceAll("\r\n", "\n")) } : f.file === "RELEASE-NOTES.md" && !/^## 2\.0\.0 /m.test(f.text) ? { ...f, text: f.text.replaceAll("\r\n", "\n").replace("\n## ", `\n${notes}## `) } : f));

test("a release changes the headings and adds its notes, and that alone gives no finding and makes no entry idle", () => {
  // By file and word. The line of a finding moves with the headings, and a real leftover is the business of the first test alone.
  const places = (r) => [r.findings.map((f) => `${f.file}: ${f.word}`), r.idle];
  const at = /^## \[(?:Unreleased|2\.0\.0)\].*$/m, later = "## [2.1.0] - 2027-06-01\n\n- A new option.\n\n";
  for (const [name, change] of [
    ["the section gets its number", (t) => t.replace(at, "## [2.0.0] - 2027-01-01")],
    ["and an empty section stands above it", (t) => t.replace(at, "## [Unreleased]\n\n## [2.0.0] - 2027-01-01")],
    ["and later versions do", (t) => t.replace(at, `## [Unreleased]\n\n${later}## [2.0.1] - 2027-02-01\n\n- A fix.\n\n## [2.0.0] - 2027-01-01`)],
  ]) for (const notes of NOTES_2) assert.deepEqual(places(scan(released(change, notes))), places(base), `${name}: ${notes}`);
});

test("RED: the changelog and the notes may speak of tiers in the section about the version that retires them, and in no other", () => {
  const SAYS = "A plugin can raise its `tier` again.";
  const page = (...sections) => ["# x", "", "HEAD", "", ...sections.flatMap((s) => [s, "", "TEXT", ""])].join("\n");
  for (const file of ["CHANGELOG.md", "RELEASE-NOTES.md"]) for (const eol of ["\n", "\r\n"]) for (const [sections, open] of [
    [["## [Unreleased]", "## [1.24.0] - 2026-12-25"], "## [Unreleased]"],
    [["## [2.0.0] - 2027-01-01", "## [1.24.0] - 2026-12-25"], "## [2.0.0] - 2027-01-01"],
    [["## [Unreleased]", "## 3.1.0", "## 2.0.1", "## 2.0.0", "## 1.24.1", "## 1.24.0"], "## 2.0.0"],
  ]) {
    const text = page(...sections);
    // 1.24.0 is history. Every other place but one is read, and a tier there is found.
    const places = ["HEAD", ...sections.filter((s) => !/1\.24\.0/.test(s))];
    for (const place of places) {
      const planted = (place === "HEAD" ? text.replace("HEAD", SAYS) : text.replace(`${place}\n\nTEXT`, `${place}\n\n${SAYS}`)).replaceAll("\n", eol);
      assert.ok(planted.includes(SAYS));
      assert.deepEqual(found(file, planted), place === open ? [] : ["tier"], `${file}, ${place} of ${sections.join(", ")}`);
      assert.deepEqual(found(file, planted.replace(SAYS, LEFTOVER)), ["Silver"], `a medal is found in each of them: ${place}`);
    }
  }
  // An entry with the exact text still works in a later section: the next major version has to name what it removes.
  const text = page("## 3.0.0", "## 2.0.0").replace("TEXT", "`tierRetirementNotice` is gone.");
  const exact = { file: "CHANGELOG.md", text: "`tierRetirementNotice` is gone", why: "x" };
  assert.deepEqual([scan([{ file: "CHANGELOG.md", text }], []).findings.length, scan([{ file: "CHANGELOG.md", text }], [exact]).findings.length], [1, 0]);
});

test("an entry for that one section is never idle, and the same entry for the whole file is", () => {
  const entry = { file: "RELEASE-NOTES.md", text: /tier/, why: "x" };
  const idle = (text, e) => scan([{ file: "RELEASE-NOTES.md", text }], [e]).idle.length;
  for (const text of ["# x\n\n## 1.24.0\n\nA tier.\n", "# x\n\n## 2.0.0\n\nNothing.\n\n## 1.24.0\n\nA tier.\n"]) assert.deepEqual([idle(text, { ...entry, only: RETIRING }), idle(text, entry)], [0, 2], text);
});

// ---------------------------------------------------------------------------------------------------------------
// The markers of dated records
// ---------------------------------------------------------------------------------------------------------------

const OPEN = "<!-- dated record: 2026-10-25 -->", CLOSE = "<!-- end of dated record -->";

test("RED: a line outside a marked block is found in each page with markers, and a line inside one is history", () => {
  for (const file of MARKED_PAGES) {
    const lines = textOf(file).split(/\r?\n/), { blocks } = markersIn(textOf(file)), before = found(file, textOf(file)).length;
    assert.ok(blocks.length > 0, `${file} has a marked block`);
    const insert = (at) => found(file, [...lines.slice(0, at), "", LEFTOVER, "", ...lines.slice(at)].join("\r\n")).length - before;
    for (const [from, to] of blocks) {
      assert.equal(insert(from), 1, `${file}: right before line ${from + 1}`);
      assert.equal(insert(to), 1, `${file}: right after line ${to}`);
      assert.equal(insert(from + 1), 0, `${file}: right after the marker in line ${from + 1}`);
      assert.equal(insert(to - 1), 0, `${file}: right before the marker in line ${to}`);
    }
  }
});

test("RED: a marker that is not closed, not opened, nested or misspelled fails, and hides nothing", () => {
  const [page] = MARKED_PAGES;
  const block = (open, close) => `# x\n\n${open}\n\n${LEFTOVER}\n\n${close}\n\nMore text.\n`;
  const read = (text) => { const r = scan([{ file: page, text }], []); return { hidden: r.findings.length === 0, what: r.markers.map((m) => m.what).join(" | ") }; };
  assert.deepEqual(read(block(OPEN, CLOSE)), { hidden: true, what: "" }, "the control");
  assert.deepEqual(read(block(OPEN, CLOSE).replace(/\n/g, "\r\n")), { hidden: true, what: "" }, "the control, with the line ends of Windows");
  for (const [name, text, what] of [
    ["not closed", block(OPEN, ""), /no marker closes/],
    ["not opened", block("", CLOSE), /no marker opens/],
    ...["<!-- dated records: 2026-10-25 -->", "<!-- datde record: 2026-10-25 -->", "<!-- Dated record: 2026-10-25 -->", "<!--dated record: 2026-10-25-->", "<!-- dated record 2026-10-25 -->", "<!-- dated record: 25.10.2026 -->", "<!-- dated record: 2026-13-45 -->",
      "<!-- dated record: 2026-10-25 -- >", "<!- dated record: 2026-10-25 -->", "<!-- record: 2026-10-25 -->", "  <!-- dated record: 2026-10-25 -->", "Text <!-- dated record: 2026-10-25 -->", "<!-- dated-record: 2026-10-25 -->"].map((open) => [`misspelled: ${open}`, block(open, CLOSE), /is none.*\| .*no marker opens/]),
    ...["<!-- end of dated records -->", "<!-- end dated record -->", "<!-- end of the dated record -->", "<!-- End of dated record -->", "<!-- end of dated recrod -->", "<!--end of dated record-->", "<!-- end of record -->"].map((close) => [`misspelled: ${close}`, block(OPEN, close), /is none.*\| .*no marker closes/]),
  ]) {
    const r = read(text);
    assert.match(r.what, what, name);
    assert.equal(r.hidden, false, `${name}: the text behind it is read`);
  }
  const nested = read(block(OPEN, `${OPEN}\n\nMore text.\n\n${CLOSE}\n\n${CLOSE}`));
  assert.match(nested.what, /inside the one that line 3 opens.*no marker opens/, "nested");
  assert.equal(nested.hidden, false, "nested: the text between the two is read");
  assert.match(explain({ findings: [], markers: [{ file: page, line: 3, what: "x" }] }), /Write `<!-- dated record: YYYY-MM-DD -->` on a line of its own/);
  for (const comment of ["<!-- superseded 2026-08-20, kept for the record of what was true before -->", "<!-- askit:generated start -->", "The dated record of a survey.", `Write \`${OPEN}\` before the record and \`${CLOSE}\` after it.`]) assert.equal(read(`# x\n\n${comment}\n`).what, "", comment);
});

test("RED: a marker in any other file fails, and it hides nothing there", () => {
  for (const file of ["README.md", "docs/internal/RELEASE.md", "docs/internal/backlog/enhancements.md", "scripts/check.mjs"]) {
    const { markers, findings } = scan([{ file, text: `${OPEN}\n\n${LEFTOVER}\n\n${CLOSE}\n` }], []);
    assert.deepEqual(markers.map((m) => m.line), [1, 5], file);
    assert.match(markers[0].what, /works only in docs\/internal\/STATUS\.md, /);
    assert.equal(findings.length, file.includes("backlog") ? 0 : 1, file);
  }
});

// ---------------------------------------------------------------------------------------------------------------
// The allowlist and the message
// ---------------------------------------------------------------------------------------------------------------

test("each entry names a file, a text and a reason, and none is wide in its files and loose in its text", () => {
  for (const entry of ALLOW) {
    const name = `${list(entry.file)[0]}: ${list(entry.text)[0]}`;
    assert.deepEqual(Object.keys(entry).filter((k) => k !== "only").sort(), ["file", "text", "why"], name);
    if ("only" in entry) assert.deepEqual([entry.only, list(entry.file)], [RETIRING, ["CHANGELOG.md", "RELEASE-NOTES.md"]], name);
    assert.ok(entry.why.length > 10, name);
    // A text that allows a bare word goes with files that are named one by one.
    if (list(entry.file).some((f) => f instanceof RegExp)) for (const text of list(entry.text)) for (const bare of ["the tier", "Silver", "Convergent checks", "a Gold plugin"]) {
      assert.notEqual(scan([{ file: "a.md", text: bare }], [{ file: "a.md", text, why: "" }]).findings.length, 0, `${name} allows "${bare}" in a whole folder`);
    }
  }
});

test("RED: the level line of an old INDEX.md opens the tests for itself alone, and not for a sentence with the same words", () => {
  const file = "tests/unit/check-runner.test.mjs";
  assert.deepEqual(planted(file, "const old = \"**Tier:** Gold (advanced).\";"), []);
  assert.deepEqual(planted(file, "// A plugin earns Gold (advanced) if every rule passes."), ["Gold"]);
});

test("RED: an entry allows only its own text, and a part that allows nothing is reported", () => {
  const page = { file: "a.md", text: "A `tier` field does nothing. Reach the next tier. It reads\nGold.\n" };
  const run = (...allow) => { const r = scan([page], allow); return [r.findings.map((f) => `${f.line} ${f.word}`), r.idle.length]; };
  assert.deepEqual(run(), [["1 tier", "1 tier", "2 Gold"], 0]);
  assert.deepEqual(run({ file: "a.md", text: "A `tier` field", why: "x" }), [["1 tier", "2 Gold"], 0], "the second term on the same line still counts");
  assert.deepEqual(run({ file: "a.md", text: ["A `tier` field", "next tier", "reads Gold"], why: "x" }), [[], 0], "a line may end inside an allowed text");
  assert.deepEqual(run({ file: "b.md", text: "A `tier` field", why: "x" })[1], 2, "another file: neither the file nor the text is used");
  assert.deepEqual(run({ file: ["a.md", "b.md"], text: ["next tier", "does nothing", "no such text"], why: "x" })[1], 3, "one file and two texts allow nothing");
  assert.match(explain(scan([page], [{ file: "b.md", text: "x", why: "x" }])), /allow nothing any more\. Take them out:\n {2}the file b\.md in the entry for b\.md: x\n/);
});

test("the message says where the term stands, what to write in its place, and what to do when it has to stay", () => {
  const message = explain(scan([{ file: "docs/internal/STATUS.md", text: "# x\n\nThe plugin declares a tier, reads Gold and passes the Universal checks.\n" }], []));
  for (const part of ["docs/internal/STATUS.md:3: \"Gold\" in: ", "passes the 13 core rules", "A plugin has no tier. Say which rules it runs", "core rules, which every plugin runs, and house rules, which a plugin selects", "add an entry with a reason to ALLOW", "If it is a dated record, mark it."]) assert.ok(message.includes(part), part);
});

test("a folder without git, and a file that is no UTF-8 text, stop the scan and do not pass it", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "askit-terms-"));
  try {
    assert.throws(() => readFiles(path.join(dir, "gone")));
    writeFileSync(path.join(dir, "page.md"), Buffer.from("Gold", "utf16le"));
    assert.throws(() => readFiles(dir, ["page.md"]), /page\.md is not UTF-8 text/);
    writeFileSync(path.join(dir, "gold-badge.png"), Buffer.from([0, 1]));
    assert.deepEqual(scan(readFiles(dir, ["gold-badge.png"]), []).findings.map((f) => f.word), ["gold"], "the name of an image is read");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
