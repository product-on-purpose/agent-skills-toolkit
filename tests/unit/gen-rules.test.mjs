import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { PAGE, renderRules, ruleRecords } from "../../scripts/gen-rules.mjs";
import { RULE_FIELDS, RULE_TEXT, ruleTextProblems } from "../../scripts/lib/rule-text.mjs";
import { CHECKS, provenanceByReq } from "../../scripts/lib/registry.mjs";
import { describeRules, RULES_URL, tierRetirementNotice } from "../../scripts/lib/run-result.mjs";
import { configFrom } from "../../scripts/lib/config.mjs";
import { evaluate } from "../../scripts/evaluate.mjs";
import { RULE_TOTAL_CLAIMS } from "../../scripts/lib/stated-counts.mjs";
import { cases as uCases } from "./spine-firing/u-rules.map.mjs";
import { cases as sCases } from "./spine-firing/s-rules.map.mjs";
import { cases as gCases } from "./spine-firing/g-rules.map.mjs";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (rel) => readFileSync(path.join(REPO, rel), "utf8").replace(/\r\n/g, "\n");

/** The rule IDs in one table of the page, read back from the Markdown. */
const idsUnder = (page, heading) => [...page.split(`\n## ${heading}\n`)[1].split("\n## ")[0].matchAll(/^\| \[`([USG]\d+)`\]/gm)].map((m) => m[1]);

test("AC-1.5: the committed page is what the code generates today", () => {
  assert.equal(read(PAGE), renderRules(), "regenerate it: node scripts/gen-rules.mjs . --write");
});

test("the site lists the page once: by its own entry, and not in the group that is filled from the folder", () => {
  // Listed twice, the page sent a reader who pages through "Reference" out of that group.
  const config = read("site/astro.config.mjs");
  assert.match(config, /\{ slug: 'reference\/rules' \}/);
  assert.match(config, /autogenerate: \{ directory: 'reference' \}/);
  assert.match(renderRules().split("\n---\n")[0], /\nsidebar:\n {2}hidden: true$/);
});

test("the two tables are the two sets the toolkit really runs", () => {
  const page = read(PAGE);
  const run = describeRules(configFrom({ profile: "core" }));
  assert.deepEqual(idsUnder(page, "Core rules").sort(), run.core.on.sort());
  assert.deepEqual(idsUnder(page, "House rules").sort(), run.house.off.sort());
});

test("the page says the default is for every plugin, and a tier really changes no rule", () => {
  const intro = read(PAGE).split("\n## Core rules\n")[0];
  assert.match(intro, /They run by default for every plugin\./);
  assert.doesNotMatch(intro, /\btier\b/);
  const ran = (rel) => evaluate(path.join(REPO, rel)).checks.filter((c) => c.outcome !== "not-run").map((c) => c.reqId);
  const house = new Set(ruleRecords().filter((r) => r.house).map((r) => r.reqId));
  assert.equal(ran("templates/seed-plugin").filter((id) => house.has(id)).length, 0, "no tier: no house rule runs");
  assert.equal(ran("tests/fixtures/golden/silver-fixture").filter((id) => house.has(id)).length, 0, "a tier: no house rule runs either");
  assert.ok(ran(".").filter((id) => house.has(id)).length > 0, "this repository asks for house rules in its own config, so they run");
});

test("the stated severity of each rule is the one its check emits", () => {
  // spine-firing proves that each of these cases fires with exactly this severity.
  for (const { reqId, expect } of [...uCases, ...sCases, ...gCases]) assert.equal(RULE_TEXT[reqId].finding, expect.severity, reqId);
  assert.equal(ruleRecords().find((r) => r.reqId === "U4").underCore, "warn", "the core rules lower U4");
});

test("RED: moving a rule between the sets, or adding one, changes the page or stops it", () => {
  const moved = new Map(provenanceByReq()).set("G4", "objective");
  assert.notEqual(renderRules(ruleRecords(CHECKS, moved)), read(PAGE));
  const extra = { meta: { ...CHECKS[0].meta, reqId: "U99" } };
  assert.throws(() => ruleRecords([...CHECKS, extra]), /there is no text for U99/);
  assert.throws(() => ruleRecords(CHECKS.slice(1)), /there is a text for U1, a rule that is gone/);
});

test("every rule of the registry has a complete text, and each missing field is named", () => {
  const ids = CHECKS.map((c) => c.meta.reqId);
  assert.deepEqual(ruleTextProblems(ids), []);
  assert.deepEqual([...RULE_FIELDS].sort(), ["checks", "finding", "fix", "looksAt", "name", "standard"]);
  for (const field of RULE_FIELDS) {
    for (const empty of [undefined, "", " ", []]) {
      const text = { ...RULE_TEXT, G4: { ...RULE_TEXT.G4, [field]: empty } };
      assert.deepEqual(ruleTextProblems(ids, text), [`the text for G4 has no "${field}"`]);
      assert.throws(() => ruleRecords(CHECKS, provenanceByReq(), text), /the text for G4 has no/, "the page is not made from half a text");
    }
  }
  assert.deepEqual(ruleTextProblems(ids, { ...RULE_TEXT, G4: { ...RULE_TEXT.G4, standard: "5" } }), ['the text for G4 has no "standard"'], "the sections are a list");
});

test("the three rules with a second case that only warns say so on the page", () => {
  const withCase = Object.keys(RULE_TEXT).filter((id) => RULE_TEXT[id].also);
  assert.deepEqual(withCase.sort(), ["U11", "U2", "U8"]);
  const page = renderRules();
  for (const id of withCase) assert.ok(page.includes(RULE_TEXT[id].also), `${id}: the page does not name the case that only warns`);
});

/** The anchor that GitHub and the site give a heading of this page. */
const anchor = (title) => title.toLowerCase().replace(/[^a-z0-9 -]/g, "").replace(/ /g, "-");

/** What is wrong with the links of one page: an anchor with no heading, two headings with one anchor, or a missing file. */
function brokenLinks(page, dir) {
  const anchors = [...page.matchAll(/^#{1,6} (.+)$/gm)].map((m) => anchor(m[1]));
  const targets = [...page.replace(/`[^`\n]*`/g, "").matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1]).filter((t) => !/^https?:/.test(t));
  return [
    ...anchors.filter((a, i) => anchors.indexOf(a) !== i).map((a) => `two headings give #${a}`),
    ...targets.filter((t) => (t.startsWith("#") ? !anchors.includes(t.slice(1)) : !existsSync(path.join(dir, t.split("#")[0])))),
  ];
}

test("each rule in the two tables leads to its own part of the page, and no link of the page is broken", () => {
  const page = read(PAGE);
  const dir = path.join(REPO, path.dirname(PAGE));
  const rows = [...page.matchAll(/^\| \[`([USG]\d+)`\]\(#([^)]+)\) ([^|]+) \| ([^|]*) \|/gm)];
  const details = page.split("\n## Each rule in detail\n")[1].split("\n## ")[0].split("\n#### ").slice(1);
  assert.equal(rows.length, CHECKS.length);
  for (const [, id, target, name, checks] of rows) {
    assert.equal(checks, RULE_TEXT[id].checks, `${id}: the sentence in the table`);
    assert.equal(target, anchor(`${id} ${name}`), id);
    const { meta } = CHECKS.find((c) => c.meta.reqId === id);
    const part = details.find((d) => anchor(d.split("\n")[0]) === target);
    assert.ok(part, `${id} has no part of its own`);
    for (const text of [RULE_TEXT[id].looksAt, RULE_TEXT[id].fix, `scripts/checks/${meta.id}.mjs`]) assert.ok(part.includes(text), `${id}: ${text}`);
    const stated = part.match(/^- \*\*Stated in:\*\* the Standard, sections? (.+)\.$/m)?.[1].split(" and ");
    assert.deepEqual(stated, RULE_TEXT[id].standard, `${id}: the sections`);
    assert.match(part, meta.since === "0.x" ? /an edition before 0\.10\./ : new RegExp(`edition ${meta.since.replace(".", "\\.")}\\.`), `${id}: the edition`);
  }
  assert.deepEqual(brokenLinks(page, dir), []);
  assert.deepEqual(brokenLinks(page.replace("#### G4 index current", "#### G4 index"), dir), ["#g4-index-current"], "RED: a link without its heading is seen");
  assert.deepEqual(brokenLinks("## A\n\n### a\n\n[x](gone.md)\n", dir), ["two headings give #a", "gone.md"], "RED: the two other kinds are seen");
});

/** The pages that exist only on the site. Its build adds copies of docs/ in folders beside them, which are not read again. */
const SITE = "site/src/content/docs";

/** The wrong rule counts that one text states. Counts that belong to an example are not among them: "2 house rules", or the core rules of a single skill. */
function wrongCounts(text, core, house) {
  const wrong = (re, right) => [...text.matchAll(re)].map((m) => Number(m[1])).filter((n) => n !== right);
  return [
    ...RULE_TOTAL_CLAIMS.flatMap((re) => wrong(re, core + house)),
    ...wrong(/\b(\d+) core rules\b(?! for a single skill)/gi, core),
    ...wrong(/\b(?:the|all|core rules and) (\d+) (?:\*\*)?house rules\b/gi, house),
    ...wrong(/\b(\d+) house rules run\b/gi, house),
  ];
}

test("every page that says how many core or house rules there are says the right number", () => {
  const records = ruleRecords();
  const house = records.filter((r) => r.house).length;
  const core = records.length - house;
  const under = (dir) => readdirSync(path.join(REPO, dir), { recursive: true }).map((f) => `${dir}/${f}`.replace(/\\/g, "/")).filter((f) => f.endsWith(".md") && !f.includes("/internal/"));
  const files = ["README.md", "QUICKSTART.md", "STANDARD.md", "AGENTS.md", ...under("docs"), ...under("skills"), ...under("commands"), ...readdirSync(path.join(REPO, SITE)).filter((f) => /\.mdx?$/.test(f)).map((f) => `${SITE}/${f}`)];
  assert.ok(files.includes(`${SITE}/index.mdx`), "the home page of the site states both counts, so it has to be read");
  const naming = files.filter((f) => /\d+ core rules/.test(read(f)));
  assert.ok(naming.length >= 6, `only ${naming.length} pages name a count, so this scan is not reaching them`);
  assert.deepEqual(files.flatMap((f) => wrongCounts(read(f), core, house).map((n) => `${f}: ${n}`)), []);
  assert.deepEqual(wrongCounts("It runs the 12 core rules and none of the 23 house rules.", core, house), [12, 23], "RED: a wrong count is seen");
  assert.deepEqual(wrongCounts("All 35: 13 core rules and 21 house rules. The 24 house rules wait, and 20 house rules run when you ask for them.", 13, 22), [21, 24, 20], "RED: a wrong count of house rules is seen in each wording");
  assert.deepEqual(wrongCounts("All 36 rules run. The Standard has 34 rules, a check with 33 rules is old, and the 37 rules do not change.", core, house), [36, 34, 33, 37], "RED: a wrong total is seen in each wording");
  assert.deepEqual(wrongCounts("Pass: 4 core rules for a single skill. It is one of the 13 rules, and all 35 rules run.", 13, 22), [], "the count of a single skill, and a part of the rules, are left alone");
  assert.deepEqual(wrongCounts("Pass: 13 core rules, and 2 house rules this plugin chose. 20 house rules not run.", 13, 22), [], "an example's own counts are left alone");
});

test("the two addresses that reports print lead to pages this repository publishes", () => {
  const routes = read("site/scripts/route-manifest.txt");
  const notice = tierRetirementNotice({ data: { tier: "advanced" } }, configFrom({ profile: "core" }));
  for (const url of [RULES_URL, /https:\S+/.exec(notice)[0]]) {
    const route = new URL(url).pathname.replace("/agent-skills-toolkit", "");
    assert.ok(routes.includes(`${route}index.html`), `${route} is not in the route manifest`);
  }
});
