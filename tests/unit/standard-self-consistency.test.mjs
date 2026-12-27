// what-it-is:   a self-consistency guard over STANDARD.md as a PUBLISHED normative document
// what-it-does: asserts the component-wide contract in sec 3.8 does not contradict the component-specific
//               sections, that the present-tense counts and versions are true, and that sec 2.5, 2.6 and 4.2
//               list the core rules and the house rules of the registry
// why:          review wave 2 found the shipped Standard contradicting itself: sec 3.8 made the sec 8.1
//               discoverability bar mandatory for EVERY component while sec 3.2 demoted it to a SHOULD for
//               commands and sec 8.1 excluded them outright, so a command could simultaneously conform to
//               and violate the same document. Every other claim in this repository is machine-checked;
//               the normative text a consumer actually diffs was not
// used-by:      npm test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CHECKS, ruleKind } from "../../scripts/lib/registry.mjs";
import { ruleRecords } from "../../scripts/gen-rules.mjs";
import { RULE_TEXT } from "../../scripts/lib/rule-text.mjs";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const STANDARD = readFileSync(path.join(REPO, "STANDARD.md"), "utf8");
const LIBRARY = JSON.parse(readFileSync(path.join(REPO, "library.json"), "utf8"));

/** The body of one `### N.N` section, so a claim is attributed to the section that makes it. */
function section(num) {
  const start = STANDARD.indexOf(`### ${num} `);
  assert.notEqual(start, -1, `sec ${num} not found`);
  const rest = STANDARD.slice(start);
  const end = rest.indexOf("\n### ", 1);
  return end === -1 ? rest : rest.slice(0, end);
}

test("sec 3.8's component-wide description rule does NOT contradict sec 3.2 and sec 8.1", () => {
  // The defect, exactly: sec 3.8 said the description MUST satisfy the 8.1 bar, full stop, for every
  // component. Sec 3.2 says a command's agreement with its skill is a SHOULD, and sec 8.1 scopes itself
  // to skills. A command therefore conformed to and violated the document at once - and it shipped.
  const s38 = section("3.8");
  const unqualified = /`description` MUST satisfy the discoverability bar \(8\.1\)\./.test(s38);
  assert.equal(
    unqualified,
    false,
    "sec 3.8 must not make the 8.1 bar unconditional: sec 3.2 and sec 8.1 both exclude commands from it"
  );
  // and it must say WHICH component type the bar applies to, or the exclusion is only implied
  assert.match(s38, /SKILL'?s? description MUST/i, "sec 3.8 must scope the bar to skills explicitly");
  assert.match(s38, /COMMAND/i, "sec 3.8 must state the command exception where the contract is stated");
});

test("sec 8.1 scopes itself, and sec 3.2 agrees with it", () => {
  const s81 = section("8.1");
  const s32 = section("3.2");
  assert.match(s81, /applies to a SKILL'?s? description/i, "sec 8.1 must state its own scope");
  assert.match(s32, /not held to the sec 8\.1 discoverability bar/i, "sec 3.2 must state the exclusion");
  // The two sections must not disagree about whether a command is in scope.
  assert.doesNotMatch(s32, /a command'?s? `?description`? MUST satisfy the discoverability bar/i);
});

test("every present-tense count of all rules in STANDARD.md matches the registry", () => {
  // Historical version notes record what the count WAS at an earlier version and must not be rewritten;
  // present-tense claims must be true today. The distinguishing marker is the leading "> vX.Y:" quote.
  // "35 rules" is the count of all of them. "13 core rules" and "22 house rules" belong to gen-rules.test.mjs.
  const n = CHECKS.length;
  const claims = (text) => text.split("\n").filter((l) => !l.startsWith("> v")).flatMap((l) => [...l.matchAll(/\b(\d+) rules\b/g)].map((m) => Number(m[1])));
  const stated = claims(STANDARD);
  assert.ok(stated.length >= 2, `only ${stated.length} counts found, so this test is not reading the ones in sec 2 and 2.6`);
  assert.deepEqual(stated.filter((c) => c !== n), [], `the registry has ${n} rules`);
  assert.deepEqual(claims("It has 34 rules.\n> v0.13: it had 31 rules."), [34], "RED: a wrong count is seen, and an old note is left alone");
});

test("sec 2.5 and 2.6 list exactly the core rules and the house rules of the registry", () => {
  const rows = (num) => [...section(num).matchAll(/^\| `?([USG]\d+)\b/gm)].map((m) => m[1]).sort();
  const kind = (k) => CHECKS.map((c) => c.meta.reqId).filter((r) => ruleKind(r) === k).sort();
  assert.deepEqual(rows("2.5"), kind("core"));
  assert.deepEqual(rows("2.6"), kind("house"));
});

test("the last column of sec 2.5 gives each core rule the severity that the core rules use", () => {
  const lines = section("2.5").split("\n").filter((l) => /^\| `[USG]\d+`/.test(l));
  const stated = lines.map((l) => [l.match(/^\| `([USG]\d+)`/)[1], l.trim().split("|").at(-2).trim()]);
  const core = new Map(ruleRecords().filter((r) => !r.house).map((r) => [r.reqId, r]));
  assert.equal(stated.length, core.size, "one row for each core rule");
  for (const [id, cell] of stated) {
    const { underCore, also } = core.get(id);
    assert.match(cell, underCore === "warn" ? /^a warning\b/ : /^an error\b/, `${id} is "${underCore}" under the core rules, and its row says "${cell}"`);
    const exception = also ? `; ${also[0].toLowerCase()}${also.slice(1).replace(" only warns.", " is a warning")}` : "";
    assert.equal(cell.replace(/^an? (?:warning|error)/, ""), exception, `${id}: the row and RULE_TEXT disagree on the case that only warns`);
  }
});

/** rule -> the sections its row in sec 2.5 or 2.6 names under "Stated in". "here" is the section of the table. */
function statedIn(textOf = section) {
  return Object.fromEntries(["2.5", "2.6"].flatMap((num) => {
    const rows = textOf(num).split("\n").filter((l) => l.startsWith("|")).map((l) => l.split("|").slice(1, -1).map((c) => c.trim()));
    const column = rows[0].indexOf("Stated in");
    assert.notEqual(column, -1, `sec ${num} has no column "Stated in"`);
    return rows.slice(2).map((r) => [r[0].match(/[USG]\d+/)[0], r[column].split(", ").map((s) => (s === "here" ? num : s))]);
  }));
}

test("the text of each rule names the sections that sec 2.5 and 2.6 name for it, and each of them exists", () => {
  const ours = Object.fromEntries(Object.entries(RULE_TEXT).map(([id, r]) => [id, r.standard]));
  assert.deepEqual(ours, statedIn());
  for (const [id, list] of Object.entries(ours)) for (const s of list) assert.match(STANDARD, new RegExp(`^#{2,3} ${s.replace(".", "\\.")}\\.? `, "m"), `${id} names sec ${s}`);
  const moved = statedIn((num) => section(num).replace("| 3.1, 3.8 |", "| 3.1 |"));
  assert.deepEqual(moved.U3, ["3.1"], "RED: a change of one cell in the Standard is seen");
  assert.deepEqual([ours.U6, ours.G8], [["2.5"], ["2.6"]], '"here" is the section of the table');
});

test("sec 4.2 names every rule once, in the list of its own kind", () => {
  const lists = Object.fromEntries([["core", "Core rules"], ["house", "House rules"]].map(([k, lead]) => [k, section("4.2").split("\n").find((l) => l.startsWith(`- **${lead}`)) ?? ""]));
  for (const k of ["core", "house"]) {
    const named = [...lists[k].matchAll(/`([USG]\d+)`/g)].map((m) => m[1]).sort();
    assert.deepEqual(named, CHECKS.map((c) => c.meta.reqId).filter((r) => ruleKind(r) === k).sort(), k);
  }
});

test("the historical version notes are NOT rewritten when the spine grows", () => {
  // The v0.13 note records a 31-check spine and the U11-U14 range. Those are facts about 0.13 and stay
  // true forever; a bulk find-and-replace over spine counts would silently falsify the release history.
  const v013 = STANDARD.split("\n").find((l) => l.startsWith("> v0.13:"));
  assert.ok(v013, "the v0.13 version note must still exist");
  assert.match(v013, /= \*\*31\*\*/, "the v0.13 note records a 31-check spine and must keep doing so");
  assert.match(v013, /`U11-U14`/, "the v0.13 note records the U11-U14 range and must keep doing so");
});

test("STANDARD.md's declared version matches the pin this repository adopts", () => {
  // A Standard that authors 0.14 while its own plugin pins something else is not credible, and the two
  // drifting apart is exactly the class of records defect this repository keeps finding.
  const declared = STANDARD.match(/\*\*Standard version (\d+\.\d+)\*\*/);
  assert.ok(declared, "STANDARD.md must declare its version in the header");
  assert.equal(
    declared[1],
    LIBRARY.standard,
    `STANDARD.md declares ${declared[1]} but library.json pins ${LIBRARY.standard}`
  );
});
