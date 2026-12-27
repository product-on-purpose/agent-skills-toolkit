import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { buildRows, render, readCommitted, extractMusts, ruleSetOf, ADR_0059_CLAUSES, PAGE, STATED_REASON } from "../../scripts/gen-standard-coverage.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const norm = (s) => String(s).replace(/\r\n/g, "\n");

// A throwaway root carrying a (possibly mutated) STANDARD.md, so a RED case never touches the real one.
function tempRoot(mutate = (s) => s) {
  const dir = mkdtempSync(path.join(tmpdir(), "askit-cov-"));
  writeFileSync(path.join(dir, "STANDARD.md"), mutate(readFileSync(path.join(ROOT, "STANDARD.md"), "utf8")));
  mkdirSync(path.join(dir, "docs", "reference"), { recursive: true });
  return dir;
}

// --- the drift guard ----------------------------------------------------------------------------

test("the committed coverage page matches what the generator produces", () => {
  assert.equal(
    norm(readCommitted(ROOT)),
    norm(render(ROOT)),
    `${PAGE} is out of date; regenerate with: node scripts/gen-standard-coverage.mjs . --write`
  );
});

test("every MUST in STANDARD.md carries a disposition, and no mapping is stale", () => {
  const { problems } = buildRows(ROOT);
  assert.deepEqual(problems, [], problems.join("\n"));
});

test("the MUST tokens reconcile: claimed clauses plus stated exclusions equal the raw count", () => {
  const { clauses, excluded, rawTokens } = extractMusts(path.join(ROOT, "STANDARD.md"));
  const claimed = clauses.reduce((s, c) => s + c.tokens, 0);
  assert.equal(claimed + excluded.total, rawTokens, "a MUST the parser loses is one the table would silently declare covered");
  assert.ok(!Object.keys(excluded.byReason).some((r) => r.startsWith("SPLITTER BUG")), "the splitter dropped a MUST token");
});

test("all seven of ADR 0059's ruled clauses are carried by a row", () => {
  const { rows } = buildRows(ROOT);
  const carried = new Set(rows.map((r) => r.adr0059).filter(Boolean));
  for (const c of ADR_0059_CLAUSES) assert.ok(carried.has(c), `ADR 0059 ruled "${c}" and no row carries it`);
  assert.equal(carried.size, ADR_0059_CLAUSES.length);
});

test("AC-4.10: every MUST leads to a core rule, a house rule, or a stated reason why no rule checks it", () => {
  const { rows } = buildRows(ROOT);
  assert.ok(rows.length > 100, `only ${rows.length} rows`);
  for (const r of rows) {
    if (r.ruleSet === "-") {
      assert.ok(STATED_REASON.includes(r.disposition), `${r.key}: "${r.disposition}" names no rule and is no stated reason`);
      assert.ok(r.note.length > 20, `${r.key}: the reason is missing`);
    } else {
      assert.ok(["core", "house", "core and house"].includes(r.ruleSet), `${r.key}: ${r.ruleSet}`);
      assert.ok(r.reqIds.length > 0, r.key);
    }
  }
  for (const set of ["core", "house", "core and house", "-"]) assert.ok(rows.some((r) => r.ruleSet === set), `no row reads "${set}", so this test is not reaching one kind`);
});

test("the rule set comes from the registry, for one kind, for both and for none", () => {
  assert.equal(ruleSetOf(["U6"]), "core");
  assert.equal(ruleSetOf(["S3", "U5"]), "house");
  assert.equal(ruleSetOf(["S3", "U13"]), "core and house");
  assert.equal(ruleSetOf([]), "-");
});

// --- RED: the guard shown failing ---------------------------------------------------------------
// "A guard that cannot be shown failing is not a guard." Each case restores the defect the guard
// exists to catch and asserts the guard reports it.

test("RED: a new MUST written into STANDARD.md with no disposition is reported UNMAPPED", () => {
  const dir = tempRoot((s) => s + "\n### 99. A section added by a test\nA plugin MUST do a brand new thing nobody has dispositioned.\n");
  try {
    const { problems } = buildRows(dir);
    assert.ok(problems.some((p) => p.startsWith("UNMAPPED MUST")), `expected an UNMAPPED problem, got:\n${problems.join("\n")}`);
    assert.throws(() => render(dir), /UNMAPPED MUST/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("RED: a MUST that hides in a table cell, a quotation, between code blocks, or behind a word such as Tooling is reported too", () => {
  for (const planted of [
    "| `field` | OPTIONAL | Tooling MUST flag a value that nobody expected. |",
    "A plugin with a widget MUST:\n- paint it blue.",
    "The CI configuration MUST paint every widget blue.",
    "Tooling MUST refuse a plugin that hums.",
    "> A plugin MUST hum inside a quotation.",
    "````markdown\n```\n````\n\nA plugin MUST ship a widget.\n\n````markdown\n```\n````",
    "- ```js\n  1\n  ```\n\nA plugin MUST sign a release.\n\n- ```js\n  2\n  ```",
    "> ```js\n> 1\n> ```\n> A plugin MUST hum below a quoted block.",
    "> ```js\n> 1\n\nA plugin MUST hum after a quotation that never closes its block.\n\n```js\n2\n```",
    "- ```js\n  1\n\nA plugin MUST hum after a list item that never closes its block.\n\n```js\n2\n```",
    "```x``` is text.\n\nA plugin MUST hum after backticks that open no block.\n\n```js\n1\n```",
    "```markdown\n```text\n```\n\nA plugin MUST hum after a block that shows how a block opens.\n\n```js\n1\n```",
  ]) {
    const dir = tempRoot((s) => s + `\n### 99. A section added by a test\n${planted}\n`);
    try {
      const { problems } = buildRows(dir);
      assert.equal(problems.filter((p) => p.startsWith("UNMAPPED MUST")).length, 1, `${planted}\n${problems.join("\n")}`);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }
});

test("RED: a clause that changes behind its first eight words needs its disposition read again", () => {
  for (const [from, to] of [
    ["- MUST be **generated from `library.json`**", "- MUST NOT be **generated from `library.json`**"],
    ["balanced brackets and no tabs.", "balanced brackets and no tabs, and it MUST hum."],
    ["every `_workflows/<name>.md` on disk MUST", "every `workflows/<name>.md` on disk MUST"],
    ["page under `docs/**` (excluding", "page under `docs/` (excluding"],
    ["-> plugin MAJOR;", "-> plugin PATCH;"], // in the list below the sentence
    ["- Subagents, slash commands, plugin packaging,", "- Subagents,"], // the same, below a sentence that ends in a full stop
  ]) {
    const dir = tempRoot((s) => { assert.equal(s.split(from).length, 2, from); return s.replace(from, to); });
    try {
      const { problems } = buildRows(dir);
      assert.deepEqual(problems.map((p) => p.slice(0, 12)), ["CHANGED MUST"], problems.join("\n"));
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }
});

test("RED: a code block that never ends is reported, because it hides every MUST after it", () => {
  const dir = tempRoot((s) => s + "\n```\nA plugin MUST hum.\n");
  try {
    assert.ok(buildRows(dir).problems.some((p) => p.includes("a code block that never ends")));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("RED: a clause deleted from STANDARD.md makes its mapping STALE", () => {
  // sec 8.2's uniqueness clause is one of ADR 0059's seven, so deleting it must trip TWO guards.
  const dir = tempRoot((s) => s.replace("Names MUST be unique within the plugin. ", ""));
  try {
    const { problems } = buildRows(dir);
    assert.ok(problems.some((p) => p.startsWith("STALE mapping")), `expected a STALE problem, got:\n${problems.join("\n")}`);
    assert.ok(problems.some((p) => p.includes('ADR 0059 ruled "sec 8.2 name collisions"')), "the ADR 0059 agreement check must also fail");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("RED: a one-character edit to the committed page is caught by the drift guard", () => {
  const page = render(ROOT);
  const tampered = page.replace("| `checked` |", "| `checkedX` |");
  assert.notEqual(norm(tampered), norm(page));
  assert.notEqual(norm(tampered), norm(readCommitted(ROOT)), "the drift guard compares the committed bytes against the generated ones");
});
