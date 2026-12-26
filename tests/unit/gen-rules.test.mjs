import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readdirSync, readFileSync } from "node:fs";
import { PAGE, renderRules, ruleRecords, RULE_TEXT } from "../../scripts/gen-rules.mjs";
import { CHECKS, provenanceByReq } from "../../scripts/lib/registry.mjs";
import { describeRules, RULES_URL, tierRetirementNotice } from "../../scripts/lib/run-result.mjs";
import { configFrom } from "../../scripts/lib/config.mjs";
import { evaluate } from "../../scripts/evaluate.mjs";
import { cases as universal } from "./spine-firing/universal.map.mjs";
import { cases as convergent } from "./spine-firing/convergent.map.mjs";
import { cases as advanced } from "./spine-firing/advanced.map.mjs";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (rel) => readFileSync(path.join(REPO, rel), "utf8").replace(/\r\n/g, "\n");

/** The rule IDs in one table of the page, read back from the Markdown. */
const idsUnder = (page, heading) => [...page.split(`\n## ${heading}\n`)[1].split("\n## ")[0].matchAll(/^\| \[`([USG]\d+)`\]/gm)].map((m) => m[1]);

test("AC-1.5: the committed page is what the code generates today", () => {
  assert.equal(read(PAGE), renderRules(), "regenerate it: node scripts/gen-rules.mjs . --write");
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
  for (const { reqId, expect } of [...universal, ...convergent, ...advanced]) assert.equal(RULE_TEXT[reqId].finding, expect.severity, reqId);
  assert.equal(ruleRecords().find((r) => r.reqId === "U4").underCore, "warn", "the core rules lower U4");
});

test("RED: moving a rule between the sets, or adding one, changes the page or stops it", () => {
  const moved = new Map(provenanceByReq()).set("G4", "objective");
  assert.notEqual(renderRules(ruleRecords(CHECKS, moved)), read(PAGE));
  const extra = { meta: { ...CHECKS[0].meta, reqId: "U99" } };
  assert.throws(() => ruleRecords([...CHECKS, extra]), /no sentence for U99/);
  assert.throws(() => ruleRecords(CHECKS.slice(1)), /for a rule that is gone/);
});

/** The rule counts one text states, as [stated, expected] pairs that differ. "2 house rules" of an example is not one. */
function wrongCounts(text, core, house) {
  const stated = (re) => [...text.matchAll(re)].map((m) => Number(m[1]));
  return [...stated(/\b(\d+) core rules\b/gi).filter((n) => n !== core), ...stated(/\b(?:the|all) (\d+) (?:\*\*)?house rules\b/gi).filter((n) => n !== house)];
}

test("every page that says how many core or house rules there are says the right number", () => {
  const records = ruleRecords();
  const house = records.filter((r) => r.house).length;
  const core = records.length - house;
  const under = (dir) => readdirSync(path.join(REPO, dir), { recursive: true }).map((f) => `${dir}/${f}`.replace(/\\/g, "/")).filter((f) => f.endsWith(".md") && !f.includes("/internal/"));
  const files = ["README.md", "QUICKSTART.md", "STANDARD.md", "AGENTS.md", ...under("docs"), ...under("skills"), ...under("commands")];
  const naming = files.filter((f) => /\d+ core rules/.test(read(f)));
  assert.ok(naming.length >= 6, `only ${naming.length} pages name a count, so this scan is not reaching them`);
  assert.deepEqual(files.flatMap((f) => wrongCounts(read(f), core, house).map((n) => `${f}: ${n}`)), []);
  assert.deepEqual(wrongCounts("It runs the 12 core rules and none of the 23 house rules.", core, house), [12, 23], "RED: a wrong count is seen");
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
