import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.resolve(HERE, "../../scripts/check-readme-version.mjs");
const { CHECKS, ruleKind } = await import("../../scripts/lib/registry.mjs");
const SPINE_SIZE = CHECKS.length;
const CORE = CHECKS.filter((c) => ruleKind(c.meta.reqId) === "core").length;
const HOUSE = SPINE_SIZE - CORE;
const RULES_CLAIM = `all ${SPINE_SIZE}: ${CORE} core rules and ${HOUSE} house rules`;

// Two demands apply only to a repository named "agent-skills-toolkit": the "at least 5 present-tense pages
// state the spine size" floor (E90), and the rules claim in the Status section. Each one exits 1 by itself,
// so a test on such a fixture that asserts only `status === 1` cannot tell which comparison fired. mkToolkit()
// makes a fixture that meets every demand and passes ("the control" below proves it). A test then breaks one
// thing and asserts the message about that thing.
function mkToolkit({ rules = RULES_CLAIM, config = { profile: "house" }, extraStatus = "", pages = 5, page = `The spine is ${SPINE_SIZE} checks.` } = {}) {
  const dir = mkFixture("9.9.9", "9.9.9", { name: "agent-skills-toolkit", extraStatus: `${rules ? `- **Rules** - ${rules}.\n` : ""}${extraStatus}` });
  if (config) writeFileSync(path.join(dir, "askit.config.json"), JSON.stringify(config), "utf8");
  const refDir = path.join(dir, "docs", "reference");
  mkdirSync(refDir, { recursive: true });
  for (let i = 0; i < pages; i += 1) writeFileSync(path.join(refDir, `spine-floor-${i}.md`), `${page}\n`, "utf8");
  return dir;
}

/** The exit code and the whole output of the guard for one fixture, which is removed afterwards. */
function guard(dir) {
  try {
    const r = spawnSync(process.execPath, [SCRIPT, dir], { encoding: "utf8" });
    return { status: r.status, out: (r.stdout ?? "") + (r.stderr ?? "") };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// Every fixture carries a `## Status` section because the guard treats a missing one as a hard
// failure. That is deliberate: a check that quietly passes when the thing it inspects is absent is
// worse than no check, which is the lesson `docs/internal/STATUS.md` learned the expensive way.
// `statusVersion` defaults to the library version so the badge tests stay focused on the badge;
// pass it explicitly to exercise Status-section drift.
function mkFixture(libVersion, badgeVersion, { statusVersion = libVersion, extraStatus = "", name = "test-lib" } = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), "askit-readme-"));
  writeFileSync(path.join(dir, "library.json"), JSON.stringify({ name, version: libVersion }), "utf8");
  const badgeLine = badgeVersion
    ? `<img src="https://img.shields.io/badge/version-${badgeVersion}-blue?style=flat-square" alt="Version">`
    : "<!-- no version badge -->";
  const status = `## Status\n\n- **Version** - \`${statusVersion}\`.\n${extraStatus}`;
  writeFileSync(path.join(dir, "README.md"), `# Test Lib\n\n${badgeLine}\n\n${status}\n`, "utf8");
  return dir;
}

// --- RED: exits 1 on version mismatch ---

test("check-readme-version: exits 1 when badge version disagrees with library.json version", () => {
  const dir = mkFixture("1.6.1", "1.2.0");
  try {
    const r = spawnSync(process.execPath, [SCRIPT, dir], { encoding: "utf8" });
    assert.equal(r.status, 1, "must exit 1 for version mismatch");
    const out = (r.stdout ?? "") + (r.stderr ?? "");
    assert.match(out, /1\.2\.0|1\.6\.1/, "output must mention the differing versions");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// --- GREEN: exits 0 on exact match ---

test("check-readme-version: exits 0 when badge version matches library.json version", () => {
  const dir = mkFixture("1.6.1", "1.6.1");
  try {
    const r = spawnSync(process.execPath, [SCRIPT, dir], { encoding: "utf8" });
    assert.equal(r.status, 0, "must exit 0 for matching versions");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// --- Format-shift: extra content before the badge still works ---

test("check-readme-version: locates the badge regardless of its line position", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "askit-readme-"));
  try {
    writeFileSync(path.join(dir, "library.json"), JSON.stringify({ name: "test-lib", version: "2.0.0" }), "utf8");
    const readme = [
      "# Title",
      "",
      "Some description here.",
      "",
      "Another paragraph with links and stuff.",
      "",
      '<p>',
      '  <img src="https://img.shields.io/badge/version-2.0.0-blue?style=flat-square" alt="Version 2.0.0">',
      '</p>',
      "",
      "## Status",
      "",
      "- **Version** - `2.0.0`.",
      "",
    ].join("\n");
    writeFileSync(path.join(dir, "README.md"), readme, "utf8");
    const r = spawnSync(process.execPath, [SCRIPT, dir], { encoding: "utf8" });
    assert.equal(r.status, 0, "must exit 0 regardless of badge line position");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// --- The `## Status` claims: the front-door prose nothing used to check ---
//
// docs/internal/RELEASE.md promises that the README's Status section matches the repository (drift = error)
// and describes itself as a one-to-one mirror of an automated gate. Only the badge was checked at first.
// These cover the rest of that promise.

test("check-readme-version: exits 1 when a version in the Status section disagrees, even with a correct badge", () => {
  const dir = mkFixture("1.10.1", "1.10.1", { statusVersion: "1.10.0" });
  try {
    const r = spawnSync(process.execPath, [SCRIPT, dir], { encoding: "utf8" });
    assert.equal(r.status, 1, "a stale version in Status must fail even when the badge is right");
    const out = (r.stdout ?? "") + (r.stderr ?? "");
    assert.match(out, /## Status/, "output must say where the drift is");
    assert.match(out, /1\.10\.0/, "output must name the stale version");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("check-readme-version: exits 1 when the Status section is missing entirely", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "askit-readme-"));
  try {
    writeFileSync(path.join(dir, "library.json"), JSON.stringify({ name: "test-lib", version: "3.0.0" }), "utf8");
    writeFileSync(
      path.join(dir, "README.md"),
      '# T\n\n<img src="https://img.shields.io/badge/version-3.0.0-blue" alt="v">\n',
      "utf8"
    );
    const r = spawnSync(process.execPath, [SCRIPT, dir], { encoding: "utf8" });
    // A guard that passes when its subject is absent is worse than no guard.
    assert.equal(r.status, 1, "a missing Status section must fail rather than silently skip");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("check-readme-version: still reads Status when it is the LAST section in the file", () => {
  // Regression guard. The first implementation isolated the section with a lookahead for the next
  // `## ` heading, which matched nothing when Status came last, silently disabling every Status
  // check. Section order must not be able to turn the guard off.
  const dir = mkFixture("4.1.0", "4.1.0", { statusVersion: "9.9.9" });
  try {
    const r = spawnSync(process.execPath, [SCRIPT, dir], { encoding: "utf8" });
    assert.equal(r.status, 1, "Status drift must be caught when Status is the final section");
    const out = (r.stdout ?? "") + (r.stderr ?? "");
    assert.match(out, /9\.9\.9/, "output must name the stale version found in the last section");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("check-readme-version: exits 1 when the Status section misstates the spine size", () => {
  // The spine count is read from the live check registry, so a README claiming a stale number fails
  // without anyone having to remember to update a second list. Scoped to this toolkit by name (E90):
  // the registry CHECKS.length is THIS toolkit's own spine, so this comparison applies only when the
  // graded repository IS this toolkit; see the E90 tests below for the third-party case.
  //
  // The assertion below is pinned to the exact Status-section message, so that deleting the real comparison
  // fails this test rather than passing it on some other demand of the guard.
  const dir = mkToolkit({ extraStatus: "- **Validation spine** - 1 checks.\n" });
  try {
    const r = spawnSync(process.execPath, [SCRIPT, dir], { encoding: "utf8" });
    assert.equal(r.status, 1, "a wrong spine count must fail");
    const out = (r.stdout ?? "") + (r.stderr ?? "");
    assert.match(
      out,
      /"## Status" claims a 1 checks spine; the registry has \d+/,
      "output must name the Status section's specific wrong spine-count claim, not just mention the word spine"
    );
    assert.doesNotMatch(
      out,
      /spine-claim scan found claims in only/,
      "this assertion must be exercising the Status-section comparison, not the unrelated floor check"
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// --- The rules claim ---
//
// The README of this repository says which rules CI runs on it. The guard compares that sentence with the
// registry and with askit.config.json. A claim about the retired tier stood in its place until ADR 0067, and
// three review rounds found three ways past the guard of that claim: it was not read at all, a claim that held
// the right word beside a wrong one passed, and a second claim was never looked at. The cases below keep all
// three closed for the claim that is there now.

const WRONG_RULES = /README\.md  "## Status" has to state the rules once, as "\*\*Rules\*\* - all \d+: \d+ core rules and \d+ house rules\."/;

test("the control: a toolkit fixture with a right rules claim passes", () => {
  const { status, out } = guard(mkToolkit());
  assert.equal(status, 0, out);
});

for (const [what, rules] of [
  ["a wrong total", `all ${SPINE_SIZE + 1}: ${CORE} core rules and ${HOUSE} house rules`],
  ["a wrong number of core rules", `all ${SPINE_SIZE}: ${CORE - 1} core rules and ${HOUSE} house rules`],
  ["a wrong number of house rules beside two right numbers", `all ${SPINE_SIZE}: ${CORE} core rules and ${HOUSE + 1} house rules`],
  ["the right counts and a wrong one after them", `${RULES_CLAIM}, and 3 more`],
  ["no counts", "every rule"],
  ["the two kinds the wrong way round", `all ${SPINE_SIZE}: ${HOUSE} core rules and ${CORE} house rules`],
]) {
  test(`exits 1 when the Status section states the rules with ${what}`, () => {
    const { status, out } = guard(mkToolkit({ rules }));
    assert.equal(status, 1);
    assert.match(out, WRONG_RULES);
    assert.ok(out.includes(`(found: "${rules}")`), `the message quotes the claim it found: ${out}`);
    assert.equal(out.split("\n").filter((l) => l.startsWith("  README.md")).length, 1, "and nothing else about the README is wrong");
  });
}

test("exits 1 when the Status section of this toolkit does not state the rules at all", () => {
  const { status, out } = guard(mkToolkit({ rules: null }));
  assert.equal(status, 1, "a missing claim must fail rather than silently skip");
  assert.match(out, WRONG_RULES);
  assert.match(out, /\(found: none\)/);
});

test("exits 1 when the Status section states the rules twice, also when the first claim or both claims are right", () => {
  for (const second of [RULES_CLAIM, `all ${SPINE_SIZE}: ${CORE + 1} core rules and ${HOUSE - 1} house rules`]) {
    const { status, out } = guard(mkToolkit({ extraStatus: `- **Rules** - ${second}.\n` }));
    assert.equal(status, 1, "a check that reads the first claim only would pass this");
    assert.ok(out.includes(`(found: "${RULES_CLAIM}", "${second}")`), out);
  }
});

test("exits 1 when a second rules claim stands beside the right one in another spelling", () => {
  for (const second of ["- **Rules**: Only the core rules run in CI.", "- **rules** - Only the core rules run in CI.", "- **RULES:** Only the core rules run in CI.", "* __Rules__ - Only the core rules run in CI.",
    "- Rules: Only the core rules run in CI.", "\nRules: Only the core rules run in CI.", "- **Rules** \u2013 Only the core rules run in CI.", "- **Rules** Only the core rules run in CI."]) {
    const { status, out } = guard(mkToolkit({ extraStatus: `${second}\n` }));
    assert.equal(status, 1, second);
    assert.ok(out.includes(`(found: "${RULES_CLAIM}", "Only the core rules run in CI")`), out);
  }
  // A sentence about rules is no claim of this kind.
  const other = guard(mkToolkit({ extraStatus: "- **Rules you choose.** A house rule runs when you ask for it.\n- The rules: see the reference.\n" }));
  assert.equal(other.status, 0, other.out);
});

test("the pin of the Standard, a number written as a word and the number in a badge are compared too", () => {
  const pinned = mkToolkit({ extraStatus: "- **Standard** - Standard 0.1.\n" });
  const lib = path.join(pinned, "library.json");
  writeFileSync(lib, JSON.stringify({ ...JSON.parse(readFileSync(lib, "utf8")), standard: "0.19" }), "utf8");
  assert.match(guard(pinned).out, /"## Status" claims Standard 0\.1 \(library\.json pins 0\.19\)/);
  assert.match(guard(mkToolkit({ page: "It is one check of thirty." })).out, /spells a spine count as a word/);
  assert.match(guard(mkToolkit({ page: "badge/checks-1-blue" })).out, /claims "badge\/checks-1-"; the registry has/);
});

test("the message says what to do with a number that counts only a part of the rules", () => {
  const all = guard(mkToolkit({ page: `The spine is ${SPINE_SIZE} checks. A profile with 3 rules switched off still runs.` }));
  assert.equal(all.status, 1);
  assert.match(all.out, /claims "with 3 rules"/);
  assert.match(all.out, /name the part, as in "3 house rules"/);
  const part = guard(mkToolkit({ page: `The spine is ${SPINE_SIZE} checks. A profile with 3 house rules switched off still runs.` }));
  assert.equal(part.status, 0, part.out);
});

test("exits 1 when the README says that all rules run and askit.config.json does not ask for all of them", () => {
  // The claim is about what CI runs here, so the number of rules in the registry is not enough to make it true.
  const none = guard(mkToolkit({ config: null }));
  assert.equal(none.status, 1, "without the file only the core rules run");
  assert.ok(none.out.includes(`as "**Rules** - ${CORE}: ${CORE} core rules and 0 house rules."`), none.out);
  const oneOff = guard(mkToolkit({ config: { profile: "house", rules: { G9: "off" } } }));
  assert.equal(oneOff.status, 1, "and with one rule switched off, not all of them run");
  assert.ok(oneOff.out.includes(`as "**Rules** - ${SPINE_SIZE - 1}: ${CORE} core rules and ${HOUSE - 1} house rules."`), oneOff.out);
});

test("another plugin is never asked for a rules claim, and its own is not read", () => {
  // product-lifecycle-templates runs this script in its CI. What it writes about its rules is its own affair.
  for (const extraStatus of ["", "- **Rules** - all 999: 998 core rules and 1 house rules.\n"]) {
    const { status, out } = guard(mkFixture("7.0.0", "7.0.0", { extraStatus }));
    assert.equal(status, 0, out);
  }
});

test("a `tier` in library.json asks nothing of a README, and an old tier claim there is not read (ADR 0067)", () => {
  const dir = mkFixture("8.0.0", "8.0.0", { extraStatus: "- **Tier** - Silver (Convergent).\n" });
  writeFileSync(path.join(dir, "library.json"), JSON.stringify({ name: "test-lib", version: "8.0.0", tier: "advanced" }), "utf8");
  const { status, out } = guard(dir);
  assert.equal(status, 0, out);
});

test("the real repository's Status section states the rules, and passes its own guard", () => {
  const ROOT = path.resolve(HERE, "..", "..");
  const r = spawnSync(process.execPath, [SCRIPT, ROOT], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  // Exit code 0 alone would also pass with the comparison deleted, so the claim is looked for here as well.
  assert.ok(readFileSync(path.join(ROOT, "README.md"), "utf8").includes(`- **Rules** - ${RULES_CLAIM}.`));
});

// --- Neighbouring first-match-only holes: the skill-count and spine-size scans once read only the first
// match too. A CONTRADICTORY second claim must fail for both, same as for the rules. Unlike the rules claim,
// these numbers have no single canonical labeled bullet, so a second IDENTICAL (non-contradictory) mention is
// not itself an error here; only disagreement is drift.

test("check-readme-version: exits 1 when the Status section carries two contradictory skill-count claims", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "askit-readme-"));
  try {
    writeFileSync(
      path.join(dir, "library.json"),
      JSON.stringify({ name: "t", version: "16.0.0", components: { skills: [{ name: "a" }, { name: "b" }] } }),
      "utf8"
    );
    writeFileSync(
      path.join(dir, "README.md"),
      '# T\n\n<img src="https://img.shields.io/badge/version-16.0.0-blue" alt="v">\n\n## Status\n\n- **Components** - 2 skills.\n- **Also** - 9 skills, elsewhere.\n',
      "utf8"
    );
    const r = spawnSync(process.execPath, [SCRIPT, dir], { encoding: "utf8" });
    assert.equal(r.status, 1, "a second, contradictory skill-count claim must not be invisible to a first-match-only check");
    const out = (r.stdout ?? "") + (r.stderr ?? "");
    assert.match(out, /9 skills/, "output must name the disagreeing claim");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("check-readme-version: exits 0 when the Status section repeats the SAME correct skill count twice", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "askit-readme-"));
  try {
    writeFileSync(
      path.join(dir, "library.json"),
      JSON.stringify({ name: "t", version: "17.0.0", components: { skills: [{ name: "a" }, { name: "b" }] } }),
      "utf8"
    );
    writeFileSync(
      path.join(dir, "README.md"),
      '# T\n\n<img src="https://img.shields.io/badge/version-17.0.0-blue" alt="v">\n\n## Status\n\n- **Components** - 2 skills.\n- **Also** - 2 skills, elsewhere.\n',
      "utf8"
    );
    const r = spawnSync(process.execPath, [SCRIPT, dir], { encoding: "utf8" });
    assert.equal(r.status, 0, "repeating the same correct skill count is not a contradiction");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("check-readme-version: exits 1 when the Status section carries two contradictory spine-size claims", () => {
  // Scoped to this toolkit by name (E90); see note above. The assertions name the exact message for the same
  // reason as in the previous test on the spine.
  const dir = mkToolkit({ extraStatus: "- **Validation spine** - 30 checks.\n- **Also** - 1 checks, elsewhere.\n" });
  try {
    const r = spawnSync(process.execPath, [SCRIPT, dir], { encoding: "utf8" });
    assert.equal(r.status, 1, "a second, contradictory spine-size claim must not be invisible to a first-match-only check");
    const out = (r.stdout ?? "") + (r.stderr ?? "");
    assert.match(
      out,
      /"## Status" claims a 30 checks spine; the registry has \d+/,
      "output must name the first disagreeing Status-section spine claim"
    );
    assert.match(
      out,
      /"## Status" claims a 1 checks spine; the registry has \d+/,
      "output must ALSO name the second, contradictory Status-section spine claim (not just the first match)"
    );
    assert.doesNotMatch(
      out,
      /spine-claim scan found claims in only/,
      "this assertion must be exercising the Status-section comparison, not the unrelated floor check"
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// --- Round-6 adversarial review, Finding 3: the skill/checks matchAll loops had no leading numeric
// boundary and no thousands-separator understanding, so a contradictory grouped claim like "1,024
// skills" was read as the substring "024" -> Number("024") === 24, coincidentally matching a real
// count of 24 and passing as if it agreed. ---

test("check-readme-version: exits 1 when a second skill-count claim is a false grouped total (\"1,024 skills\" against 24 registered skills)", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "askit-readme-"));
  try {
    writeFileSync(
      path.join(dir, "library.json"),
      JSON.stringify({
        name: "t",
        version: "19.0.0",
        components: { skills: Array.from({ length: 24 }, (_, i) => ({ name: `s${i}` })) },
      }),
      "utf8"
    );
    writeFileSync(
      path.join(dir, "README.md"),
      '# T\n\n<img src="https://img.shields.io/badge/version-19.0.0-blue" alt="v">\n\n## Status\n\n- **Components** - 24 skills.\n- **Also** - 1,024 skills, elsewhere.\n',
      "utf8"
    );
    const r = spawnSync(process.execPath, [SCRIPT, dir], { encoding: "utf8" });
    assert.equal(
      r.status,
      1,
      "\"1,024\" must be read as the full 1024, not misread as the substring \"024\" -> 24, which would coincidentally match"
    );
    const out = (r.stdout ?? "") + (r.stderr ?? "");
    assert.match(out, /1,?024/, "output must name the disagreeing grouped claim");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("check-readme-version: exits 1 when a second checks-count claim is a false grouped total (\"1,030 checks\" against a 30-check spine)", () => {
  // Scoped to this toolkit by name (E90); see note above.
  const dir = mkToolkit({ extraStatus: "- **Validation spine** - 30 checks.\n- **Also** - 1,030 checks, elsewhere.\n" });
  try {
    const r = spawnSync(process.execPath, [SCRIPT, dir], { encoding: "utf8" });
    assert.equal(
      r.status,
      1,
      "\"1,030\" must be read as the full 1030, not misread as the substring \"030\" -> 30, which would coincidentally match"
    );
    const out = (r.stdout ?? "") + (r.stderr ?? "");
    assert.match(out, /1,?030/, "output must name the disagreeing grouped claim");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});


test("check-readme-version: exits 1 when the Status section misstates the skill count", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "askit-readme-"));
  try {
    writeFileSync(
      path.join(dir, "library.json"),
      JSON.stringify({ name: "t", version: "6.0.0", components: { skills: [{ name: "a" }, { name: "b" }] } }),
      "utf8"
    );
    writeFileSync(
      path.join(dir, "README.md"),
      '# T\n\n<img src="https://img.shields.io/badge/version-6.0.0-blue" alt="v">\n\n## Status\n\n- **Components** - 7 skills.\n',
      "utf8"
    );
    const r = spawnSync(process.execPath, [SCRIPT, dir], { encoding: "utf8" });
    assert.equal(r.status, 1, "a wrong skill count must fail");
    const out = (r.stdout ?? "") + (r.stderr ?? "");
    assert.match(out, /7 skills.*registers 2|2/, "output must contrast the claim with the register");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// A composite action's own USAGE version (review finding F13)
//
// `action.yml` advertises the tag a consumer should pin. This repository's went
// stale, was hand-corrected in #238, and had gone stale AGAIN one release later
// with nothing checking it. A third manual correction is not a fix; a guard is.
//
// The rule is SELF-REFERENTIAL rather than scoped to a hardcoded name: a manifest
// that advertises its OWN tag must advertise the right one. A reference to some
// other project is somebody else's version and is none of this guard's business.
// ---------------------------------------------------------------------------

function mkActionFixture(libVersion, usageRef, { name = 'my-plugin', manifest = 'action.yml' } = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'askit-action-'));
  writeFileSync(path.join(dir, 'library.json'), JSON.stringify({ name, version: libVersion }), 'utf8');
  const readme = [
    '# T',
    '',
    '<img src="https://img.shields.io/badge/version-' + libVersion + '-blue" alt="v">',
    '',
    '## Status',
    '',
    '- **Version** - `' + libVersion + '`.',
    '',
  ].join('\n');
  writeFileSync(path.join(dir, 'README.md'), readme, 'utf8');
  const manifestText = [
    'name: t',
    '# USAGE (paste into a workflow job):',
    '#   uses: ' + usageRef + '   # pin a released tag or a commit sha',
    '',
  ].join('\n');
  writeFileSync(path.join(dir, manifest), manifestText, 'utf8');
  return dir;
}

test('F13: a manifest advertising a STALE version of itself fails, naming the file', () => {
  const dir = mkActionFixture('1.15.0', 'some-owner/my-plugin@v1.14.0');
  try {
    const r = spawnSync(process.execPath, [SCRIPT, dir], { encoding: 'utf8' });
    assert.equal(r.status, 1, 'a stale self-reference must fail');
    const out = (r.stdout ?? '') + (r.stderr ?? '');
    assert.ok(out.includes('action.yml'), 'the failure must name the file to edit');
    assert.ok(out.includes('1.14.0'), 'it must quote what the manifest says');
    assert.ok(out.includes('1.15.0'), 'and what it should say');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('R5: the version needs no leading v here either, as F4 taught the comment parser the same day', () => {
  // Fix-code review, 2026-08-19. The guard required `@vX.Y.Z`, so a manifest advertising `@1.15.0` matched
  // nothing and the guard reported clean - the reports-clean-over-nothing class this very PR fixed in three
  // other places, reintroduced in the fix for one of them.
  const dir = mkActionFixture('1.15.0', 'some-owner/my-plugin@1.14.0');
  try {
    const r = spawnSync(process.execPath, [SCRIPT, dir], { encoding: 'utf8' });
    assert.equal(r.status, 1, 'a stale self-reference without a v must still fail');
    assert.ok(((r.stdout ?? '') + (r.stderr ?? '')).includes('1.14.0'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('F13: a manifest advertising its CURRENT version passes', () => {
  const dir = mkActionFixture('1.15.0', 'some-owner/my-plugin@v1.15.0');
  try {
    assert.equal(spawnSync(process.execPath, [SCRIPT, dir], { encoding: 'utf8' }).status, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('F13: action.yaml is checked too, because GitHub accepts both spellings', () => {
  const dir = mkActionFixture('1.15.0', 'some-owner/my-plugin@v1.14.0', { manifest: 'action.yaml' });
  try {
    const r = spawnSync(process.execPath, [SCRIPT, dir], { encoding: 'utf8' });
    assert.equal(r.status, 1, 'the .yaml spelling must be checked as well');
    assert.ok(((r.stdout ?? '') + (r.stderr ?? '')).includes('action.yaml'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('F13: a reference to a DIFFERENT project is not this guard s business', () => {
  // Requiring somebody else's project to be pinned at OUR version would be nonsense, and inventing a
  // rule a plugin never agreed to is the error this script's spine-claim scope note already names.
  const dir = mkActionFixture('9.9.9', 'product-on-purpose/agent-skills-toolkit@v1.14.0');
  try {
    assert.equal(spawnSync(process.execPath, [SCRIPT, dir], { encoding: 'utf8' }).status, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('F13: EVERY occurrence must agree, not merely the first', () => {
  // The all-occurrences-agree rule this script already applies to counts. A manifest documenting two
  // usages and correcting only one is exactly how the stale line survived a hand fix.
  const dir = mkdtempSync(path.join(tmpdir(), 'askit-action-'));
  try {
    writeFileSync(path.join(dir, 'library.json'), JSON.stringify({ name: 'my-plugin', version: '1.15.0' }), 'utf8');
    writeFileSync(
      path.join(dir, 'README.md'),
      '# T\n\n<img src="https://img.shields.io/badge/version-1.15.0-blue" alt="v">\n\n## Status\n\n- **Version** - `1.15.0`.\n',
      'utf8'
    );
    writeFileSync(
      path.join(dir, 'action.yml'),
      'name: t\n#   uses: o/my-plugin@v1.15.0\n#   uses: o/my-plugin@v1.14.0\n',
      'utf8'
    );
    const r = spawnSync(process.execPath, [SCRIPT, dir], { encoding: 'utf8' });
    assert.equal(r.status, 1, 'a second, stale occurrence must still fail');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});


// ---------------------------------------------------------------------------
// E90: the spine-size comparison must not run against a THIRD-PARTY plugin's own gate-count claim.
//
// Found 2026-10-25 moving product-lifecycle-templates to Standard 0.17: that plugin's CI runs this
// script, whose SPINE_CLAIM scan matched its SKILL.md's "an 11-check gate" - that plugin's own
// bundle-gate step count, nothing to do with THIS registry - and reported it as disagreeing with
// this registry's size. The adjacent "at least 5 files state the spine size" floor check was already
// scoped to `lib.name === "agent-skills-toolkit"`; the per-match comparison above it was not. Fixed
// by reusing that same scoping on the comparison itself, both for the tracked-files SPINE_CLAIM scan
// and for the `## Status` section's own "N checks" claim.
// ---------------------------------------------------------------------------

test('E90: a third-party plugin\'s own "N-check gate" claim does not fail against this registry\'s spine size', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'askit-e90-'));
  try {
    writeFileSync(
      path.join(dir, 'library.json'),
      JSON.stringify({ name: 'third-party-plugin', version: '1.0.0' }),
      'utf8'
    );
    writeFileSync(
      path.join(dir, 'README.md'),
      '# T\n\n<img src="https://img.shields.io/badge/version-1.0.0-blue" alt="v">\n\n## Status\n\n- **Version** - `1.0.0`.\n',
      'utf8'
    );
    mkdirSync(path.join(dir, 'skills', 'plt-fill-template'), { recursive: true });
    writeFileSync(
      path.join(dir, 'skills', 'plt-fill-template', 'SKILL.md'),
      '# plt-fill-template\n\nRuns an 999-check gate before filling the template.\n',
      'utf8'
    );
    const r = spawnSync(process.execPath, [SCRIPT, dir], { encoding: 'utf8' });
    assert.equal(
      r.status,
      0,
      'a third party\'s own gate-step count is a claim about ITS gate, never about this registry, so it must not be compared against spineSize'
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('E90: a third-party plugin\'s "N checks" claim in its own Status section does not fail against this registry\'s spine size', () => {
  const dir = mkFixture('2.0.0', '2.0.0', { extraStatus: '- **Gate** - 999 checks.\n' });
  try {
    const r = spawnSync(process.execPath, [SCRIPT, dir], { encoding: 'utf8' });
    assert.equal(
      r.status,
      0,
      'the Status-section spine comparison is scoped to this toolkit by name; a third party\'s own Status claim must pass untouched'
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the number of rules is the same claim as the number of checks: it is compared, and it counts for the floor", () => {
  const page = `CI runs all ${SPINE_SIZE} rules.`;
  assert.equal(guard(mkToolkit({ page })).status, 0, "five pages that say it with rules are enough");
  for (const wrong of [`CI runs all ${SPINE_SIZE + 1} rules.`, `The Standard has ${SPINE_SIZE + 1} rules.`, `A gate with ${SPINE_SIZE + 1} rules.`, `So the ${SPINE_SIZE + 1} rules do not change.`]) {
    const { status, out } = guard(mkToolkit({ page: `${page} ${wrong}`, pages: 6 }));
    assert.equal(status, 1, wrong);
    assert.match(out, new RegExp(`spine-floor-5\\.md  claims "[^"]*${SPINE_SIZE + 1} rules[^"]*"; the registry has ${SPINE_SIZE}`));
  }
  const part = guard(mkToolkit({ page: `${page} U6 is one of the ${CORE} rules that run for everybody.` }));
  assert.equal(part.status, 0, `a part of the rules is not the total: ${part.out}`);
});

test("fewer than five pages with the number means that the scan stopped seeing them", () => {
  const { status, out } = guard(mkToolkit({ pages: 4 }));
  assert.equal(status, 1);
  assert.match(out, /the spine-claim scan found claims in only 4 file\(s\)/);
});

test('E90: this repository\'s own stale spine claim still fails (a toolkit-named fixture with a wrong-count doc)', () => {
  const dir = mkToolkit();
  try {
    writeFileSync(
      path.join(dir, 'docs', 'reference', 'mutated-spine-claim.md'),
      `The spine is ${SPINE_SIZE + 1} checks.\n`,
      'utf8'
    );
    const r = spawnSync(process.execPath, [SCRIPT, dir], { encoding: 'utf8' });
    assert.equal(r.status, 1, 'a stale spine claim in this toolkit\'s own docs must still fail; the fix must not disable this repository\'s own guard');
    const out = (r.stdout ?? '') + (r.stderr ?? '');
    assert.match(out, /mutated-spine-claim\.md/, 'output must name the mutated file');
    assert.match(out, new RegExp(`${SPINE_SIZE + 1} checks`), 'output must quote the stale claim');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
