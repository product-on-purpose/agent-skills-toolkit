// what-it-is:   the guard that nothing this toolkit hands an author writes a tier (ADR 0067, AC-1.4)
// what-it-does: checks the seed plugin as a new author gets it, then scans every template, builder skill
//               and worked example for a tier field in a header, a manifest entry or an entry shape
// why:          the tiers are retired; one forgotten sample would put them back into every plugin copied
//               from it
// used-by:      npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SEED = path.join(REPO, "templates", "seed-plugin");

const FIELD = [
  /^\s+tier:\s*["']?(?:universal|convergent|advanced|bronze|silver|gold)["']?\s*(?:#.*)?$/, // a component header
  /"tier"\s*:/, // library.json, or an entry in it
  /\{[^}]*\bversion, tier\b/, // the documented shape of an entry
  /metadata\.tier\b/,
];
const writesTier = (line) => FIELD.some((re) => re.test(line));

const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));

/** The lines of one worked example that wait for a tier, which a plugin made from the seed can never report. */
const WAITS = /(?:^\| Exit criteria \||^Exit criterion:|^Artifact handed on:|^Input:).*\b(?:bronze|silver|gold|tier)\b/i;
export const waitingLines = (text) => text.split(/\r?\n/).filter((l) => WAITS.test(l)).map((l) => l.slice(0, 100));

/** A copy of the seed plugin with one skill in it, outside this repository. */
function withSkill() {
  const dir = mkdtempSync(path.join(tmpdir(), "askit-workflow-"));
  cpSync(SEED, dir, { recursive: true });
  mkdirSync(path.join(dir, "skills/hello-world"), { recursive: true });
  writeFileSync(path.join(dir, "skills/hello-world/SKILL.md"), "---\nname: hello-world\ndescription: Writes a short greeting for a named person. Use when the user asks for a welcome message or a friendly hello.\n---\n\n# hello-world\n\nWrite one friendly sentence.\n");
  return dir;
}

test("no worked workflow waits for a tier", () => {
  const dir = path.join(REPO, "skills/askit-build-workflow");
  const files = walk(dir).filter((f) => f.endsWith(".md"));
  assert.ok(files.filter((f) => /^Exit criterion:/m.test(readFileSync(f, "utf8"))).length >= 3, "the scan reaches the worked workflows");
  assert.deepEqual(files.flatMap((f) => waitingLines(readFileSync(f, "utf8")).map((l) => `${path.relative(REPO, f)}: ${l}`)), []);
  assert.equal(waitingLines("Exit criterion: the report shows tier Bronze with 0 errors.").length, 1, "RED: the old criterion is seen");
});

test("a worked workflow only calls commands that the new plugin's author has", () => {
  // A new plugin has no scripts/ folder of this toolkit, so "node scripts/evaluate.mjs" cannot run there.
  const dir = path.join(REPO, "skills/askit-build-workflow/examples");
  const own = (text) => text.split(/\r?\n/).filter((l) => /node scripts\/(?:evaluate|check)\.mjs/.test(l));
  assert.deepEqual(walk(dir).flatMap((f) => own(readFileSync(f, "utf8")).map((l) => `${path.basename(f)}: ${l.slice(0, 90)}`)), []);
  assert.equal(own("Exit criterion: `node scripts/evaluate.mjs skills/x` reports 0 errors.").length, 1, "RED: the old command is seen");
  const cwd = withSkill();
  const run = spawnSync(process.execPath, [path.join(REPO, "bin/agent-skills-toolkit.mjs"), "evaluate", "skills/hello-world", "--profile", "house"], { cwd, encoding: "utf8" });
  rmSync(cwd, { recursive: true, force: true });
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.match(run.stdout, /0 error\(s\)/);
});

/** The lines of one file that write a tier. A SKILL.md's own header is skipped: it is this toolkit's metadata, not a sample. */
export function tierLines(text, ownHeader = false) {
  const lines = text.split(/\r?\n/);
  const start = ownHeader && lines[0] === "---" ? lines.indexOf("---", 1) + 1 : 0;
  return lines.flatMap((line, i) => (i >= start && writesTier(line) ? [`${i + 1}: ${line.trim().slice(0, 100)}`] : []));
}

test("AC-1.4: a plugin made from the seed declares no tier, and passes", () => {
  for (const rel of ["library.json", ".claude-plugin/plugin.json"]) assert.ok(!("tier" in JSON.parse(readFileSync(path.join(SEED, rel), "utf8"))), rel);
  const run = spawnSync(process.execPath, [path.join(REPO, "scripts/check.mjs"), SEED], { encoding: "utf8" });
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.match(run.stdout, /^Pass: 13 core rules\. 22 house rules not run\.$/m);
});

test("no template, builder skill or worked example writes a tier", () => {
  const skills = readdirSync(path.join(REPO, "skills")).filter((n) => /^askit-(?:build-|init-|migrate$)/.test(n)).map((n) => path.join(REPO, "skills", n));
  const files = [path.join(REPO, "templates"), ...skills].filter(existsSync).flatMap(walk).filter((f) => /\.(?:md|json|ya?ml)$/.test(f));
  assert.ok(files.length > 80, `only ${files.length} files scanned: the scan is not reaching the scaffolds`);
  const found = files.flatMap((f) => tierLines(readFileSync(f, "utf8"), path.basename(f) === "SKILL.md").map((l) => `${path.relative(REPO, f)}:${l}`));
  assert.deepEqual(found, []);
});

test("RED: the scan sees a tier in each form an author would copy", () => {
  const header = "---\nname: x\nmetadata:\n  tier: universal\n---\n# x\n";
  assert.equal(tierLines(header).length, 1);
  assert.equal(tierLines(header, true).length, 0, "a skill's own header is not a sample");
  assert.equal(tierLines('{ "name": "x", "tier": "convergent" }').length, 1);
  assert.equal(tierLines("Register it as `{ name, path, version, tier, status }`.").length, 1);
  assert.equal(tierLines("Set `metadata.tier` to match.").length, 1);
  assert.equal(tierLines("The tiers are retired, so declare none.").length, 0);
});
