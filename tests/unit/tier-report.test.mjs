// what-it-is:   the test of the retired `tier-report` command
// what-it-does: runs it by its path and through the installed command, with many arguments, and checks that nothing is
//               checked, that the exit code is 2, and that the message names a command that works. It also checks what
//               a script gets that imports it, or that runs it with `npm run`
// why:          other repositories run this file by its path (ADR 0067). A stub that exits 0, or that prints something a
//               script takes for a result, would be worse than no file at all
// used-by:      npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { cpSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { ROOT, withFiles, withPlugin } from "./_tierless-plugin.mjs";

const STUB = path.join(ROOT, "scripts/tier-report.mjs");
const BIN = path.join(ROOT, "bin/agent-skills-toolkit.mjs");
const PACKAGE = JSON.parse(readFileSync(path.join(ROOT, "package.json"), "utf8"));
const node = (cwd, ...args) => spawnSync(process.execPath, args, { cwd, encoding: "utf8" });

function assertRetired(r, label) {
  assert.equal(r.status, 2, label);
  assert.equal(r.stdout, "", `${label}: a script that reads the output must not find a result in it`);
  assert.match(r.stderr, /^tier-report is retired\b[^\n]* agent-skills-toolkit check <folder>`[^\n]* agent-skills-toolkit check <folder> --json`[^\n]*\n$/, `${label}: one line, and it names what to run`);
  assert.doesNotMatch(r.stderr, /https?:|\.md\b/, `${label}: it points to no page`);
}

test("tier-report exits 2 and names check, whatever its arguments are, by its path and as a command", () => {
  withPlugin({}, (dir) => {
    for (const args of [[], ["."], [dir], [dir, "--json"], ["--json"], ["--help"], ["--strict", "--mode", "published-verdict", dir], ["--profile=house"], ["--no-such-flag"], ["no-such-folder"], [""]]) {
      assertRetired(node(dir, STUB, ...args), `the file, ${JSON.stringify(args)}`);
      assertRetired(node(dir, BIN, "tier-report", ...args), `the command, ${JSON.stringify(args)}`);
    }
  });
});

test("the command is not mistaken for a folder that is called tier-report", () => {
  // Without an entry of its own the word would be read as a path, and this folder would be checked.
  withPlugin({}, (plugin) => withFiles({}, (cwd) => {
    cpSync(plugin, path.join(cwd, "tier-report"), { recursive: true });
    assertRetired(node(cwd, BIN, "tier-report"), "beside such a folder");
    assert.equal(node(cwd, BIN, "./tier-report").status, 0, "the control: as a path it is checked, and it passes");
  }));
});

test("the file needs nothing beside it", () => {
  withFiles({ "alone.mjs": readFileSync(STUB, "utf8") }, (dir) => assertRetired(node(dir, "alone.mjs"), "copied to an empty folder, under another name"));
});

test("the two commands that the message names work", () => {
  const commands = [...node(ROOT, STUB).stderr.matchAll(/`npx agent-skills-toolkit ([^`]+)`/g)].map((m) => m[1]);
  assert.deepEqual(commands, ["check <folder>", "check <folder> --json"]);
  withPlugin({}, (dir) => {
    const [text, json] = commands.map((c) => node(dir, BIN, ...c.split(" ").map((word) => (word === "<folder>" ? dir : word))));
    assert.deepEqual([text.status, json.status], [0, 0]);
    assert.match(text.stdout, /^Pass: 13 core rules\./m);
    assert.equal(JSON.parse(json.stdout).result, "pass");
  });
});

test("the npm export and the npm script are gone, and the package still ships the file", async () => {
  await assert.rejects(import("agent-skills-toolkit/tier-report"), { code: "ERR_PACKAGE_PATH_NOT_EXPORTED" });
  assert.equal(typeof (await import("agent-skills-toolkit/evaluate")).evaluate, "function", "the control: another export of the package is found the same way");
  assert.equal("tier-report" in PACKAGE.scripts, false, "npm then says that the script is missing");
  assert.ok(PACKAGE.files.includes("scripts/tier-report.mjs"), "the installed command needs the file");
});

test("a script that loads the file with import() gets nothing from it, reads the message, and exits 2", () => {
  // A static import fails, as below. This one succeeds, so only the message and the exit code can warn the script.
  withFiles({ "old.mjs": `const old = await import(${JSON.stringify(pathToFileURL(STUB).href)});\nconsole.log(JSON.stringify(Object.keys(old)));\n` }, (dir) => {
    const r = node(dir, "old.mjs");
    assert.equal(r.stdout, "[]\n", "the script runs to its end, and the module has no exports");
    assertRetired({ ...r, stdout: "" }, "import()");
  });
});

test("a script that imports the old functions by path stops with Node's own error", () => {
  for (const name of ["computeTierReport", "humanLine"]) {
    withFiles({ "old.mjs": `import { ${name} } from ${JSON.stringify(pathToFileURL(STUB).href)};\nconsole.log(${name}());\n` }, (dir) => {
      const r = node(dir, "old.mjs");
      assert.notEqual(r.status, 0, name);
      assert.equal(r.stdout, "", name);
      assert.match(r.stderr, new RegExp(`does not provide an export named '${name}'`));
    });
  }
});
