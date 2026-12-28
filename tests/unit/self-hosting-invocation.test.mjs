import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";

import { check as g2, commandsOf, executableText } from "../../scripts/checks/self-hosting.mjs";

/** A throwaway plugin root with one workflow and an optional package.json scripts block. */
function plugin(workflow, scripts) {
  const root = mkdtempSync(path.join(tmpdir(), "askit-g2-"));
  mkdirSync(path.join(root, ".github", "workflows"), { recursive: true });
  writeFileSync(path.join(root, ".github", "workflows", "ci.yml"), workflow);
  if (scripts) writeFileSync(path.join(root, "package.json"), JSON.stringify({ scripts }));
  return { root };
}

const passes = (wf, scripts) => g2(plugin(wf, scripts)).length === 0;
const wf = (runLine) => `name: ci\njobs:\n  build:\n    steps:\n${runLine}\n`;

// ---------------------------------------------------------------------------------------------
// AC1. The mention cases. E56's documented survivor first - this exact line satisfied G2 (check in CI).
// ---------------------------------------------------------------------------------------------

test("RS-B3/E56: the documented survivor no longer passes", () => {
  // Verbatim from the backlog entry. Before this change it returned zero findings.
  assert.equal(passes(wf(`    - run: echo "we should add npx agent-skills-toolkit one day"`)), false);
});

test("RS-B3: a gate path mentioned inside an echo does not pass", () => {
  assert.equal(passes(wf(`    - run: echo "one day we should run node scripts/check.mjs here"`)), false);
});

test("RS-B3: printf and print are printers too", () => {
  for (const cmd of ["printf", "print"]) {
    assert.equal(passes(wf(`    - run: ${cmd} "npx agent-skills-toolkit"`)), false, `${cmd} passed`);
  }
});

test("RS-B3: a REAL invocation whose path is quoted still passes - the false positive that was caught", () => {
  // This is product-lifecycle-templates' actual gate step, and it is CORRECT CI. A first version of this
  // tightening blanked every quoted run and moved this member from passing to failing. Quoted paths are
  // ubiquitous in CI, so that rule broke correct plugins to catch a contrived one. Pinned here so the
  // rule cannot come back.
  assert.equal(
    passes(wf(`    - run: node "$RUNNER_TEMP/toolkit/scripts/check.mjs" "$GITHUB_WORKSPACE"`)),
    true
  );
});

test("RS-B3: a gate spelling inside a non-printer's quoted argument is a KNOWN, accepted gap", () => {
  // Asserted as a gap rather than left unstated. The only rule that closed it also erased genuine quoted
  // invocations (the test above), and a false FAIL against a correct plugin costs more than a contrived
  // false PASS. If a future change closes this, it must keep the test above green.
  assert.equal(passes(wf(`    - run: node -e "console.log('npx agent-skills-toolkit')"`)), true);
});

test("RS-B3: a mention after a connector is still a mention", () => {
  assert.equal(passes(wf(`    - run: npm ci && echo "npx agent-skills-toolkit soon"`)), false);
});

// ---------------------------------------------------------------------------------------------
// AC2. Real invocations must still pass - at line start, after a connector, and via an npm script.
// A narrowing that broke these would be worse than the false pass it fixes.
// ---------------------------------------------------------------------------------------------

test("RS-B3: npx at line start still passes", () => {
  assert.equal(passes(wf(`    - run: npx agent-skills-toolkit .`)), true);
});

test("RS-B3: the vendored gate still passes", () => {
  assert.equal(passes(wf(`    - run: node scripts/check.mjs`)), true);
});

test("RS-B3: an invocation after && still passes", () => {
  assert.equal(passes(wf(`    - run: npm ci && node scripts/check.mjs`)), true);
});

test("RS-B3: an invocation after a semicolon and after a pipe still passes", () => {
  assert.equal(passes(wf(`    - run: npm ci ; npx agent-skills-toolkit .`)), true);
  assert.equal(passes(wf(`    - run: cat x | npx agent-skills-toolkit .`)), true);
});

test("RS-B3: a fully-quoted YAML scalar is unwrapped, not blanked", () => {
  // `run: "node scripts/check.mjs"` is YAML quoting, not shell string-building. Blanking it would fail a
  // plugin whose CI is correct, which is the expensive direction of this change's risk.
  assert.equal(passes(wf(`    - run: "node scripts/check.mjs"`)), true);
  assert.equal(passes(wf(`    - run: 'npx agent-skills-toolkit .'`)), true);
});

test("RS-B3: the published Action still passes", () => {
  assert.equal(passes(wf(`    - uses: product-on-purpose/agent-skills-toolkit@v1`)), true);
});

test("RS-B3: an npm script that resolves to the gate still passes", () => {
  assert.equal(passes(wf(`    - run: npm test`), { test: "node scripts/check.mjs" }), true);
});

test("RS-B3: the installed bin handed the whole run: value still passes", () => {
  assert.equal(passes(wf(`    - run: agent-skills-toolkit`)), true);
});

// ---------------------------------------------------------------------------------------------
// AC3. Proven able to fail: the anti-fixtures must depend on the tightening, not pass by accident.
// ---------------------------------------------------------------------------------------------

test("RS-B3: restoring mention-anywhere behaviour makes every anti-fixture pass again", () => {
  // The old behaviour was "match the spelling anywhere in the stripped text". If these anti-fixtures
  // passed under the OLD rule too, they would prove nothing about the change. Reconstructed here rather
  // than asserted from memory.
  const NPX = /\bnpx\s+(?:-{1,2}[\w-]+(?:[= ][\w.-]+)?\s+)*agent-skills-toolkit(?:@[\w.^~><=+-]+)?(?![\w-])/;
  const GATE_PATH = /scripts\/check\.mjs(?![\w.])/;
  const oldWouldPass = (text) => NPX.test(text) || GATE_PATH.test(text);

  const antiFixtures = [
    `    - run: echo "we should add npx agent-skills-toolkit one day"`,
    `    - run: echo "one day we should run node scripts/check.mjs here"`,
    `    - run: npm ci && echo "npx agent-skills-toolkit soon"`,
  ];
  for (const line of antiFixtures) {
    assert.equal(oldWouldPass(line), true, `anti-fixture would not have passed the OLD rule: ${line}`);
    assert.equal(passes(wf(line)), false, `anti-fixture passes the NEW rule: ${line}`);
  }
});

// ---------------------------------------------------------------------------------------------
// The migration contract and the honest limits.
// ---------------------------------------------------------------------------------------------

test("RS-B3: the finding is warn-capped until 0.17, and only the mention finding is", () => {
  const out = g2(plugin(wf(`    - run: echo "npx agent-skills-toolkit"`)));
  assert.equal(out.length, 1);
  assert.equal(out[0].migration?.capAt, "warn");
  assert.equal(out[0].migration?.until, "0.17");

  // "no workflow at all" is NOT a tightening - it has always been an error - so it must carry no cap,
  // or every workflow-less plugin gets a free revision.
  const bare = mkdtempSync(path.join(tmpdir(), "askit-g2-bare-"));
  const none = g2({ root: bare });
  assert.equal(none.length, 1);
  // finding() normalizes an absent migration to null rather than leaving it undefined.
  assert.equal(none[0].migration ?? null, null, "the no-workflow finding must not be capped");
});

test("RS-B3: the docblock states the limits rather than implying completeness", () => {
  // A narrowing that claimed to close the category would be the unfalsifiable promise this repository
  // grades other tools on. The named gaps are real and must stay named.
  const src = readFileSync(new URL("../../scripts/checks/self-hosting.mjs", import.meta.url), "utf8");
  const lower = src.toLowerCase();
  for (const limit of ["heredoc", "continuation", "substitution", "indirection"]) {
    assert.ok(lower.includes(limit), `the KNOWN LIMITS list no longer names ${limit}`);
  }
  assert.ok(lower.includes("not a shell parser"), "the docblock must not imply full shell parsing");
});

// ---------------------------------------------------------------------------------------------
// The installed command inside an npm script. The finding has always promised that "an npm script that runs
// any of them" counts, and G2 refused `"check": "agent-skills-toolkit check ."`.
// ---------------------------------------------------------------------------------------------

const runs = (script) => passes(wf("    - run: npm run check"), { check: script });

test("an npm script that runs the installed command counts", () => {
  for (const script of [
    "agent-skills-toolkit",
    "agent-skills-toolkit .",
    "agent-skills-toolkit check .",
    "agent-skills-toolkit check . --profile house",
    "agent-skills-toolkit evaluate . --json",
    "eslint . && agent-skills-toolkit check .",
    "eslint .;agent-skills-toolkit .",
    "node build.mjs \"a && b\" && agent-skills-toolkit .",
  ]) assert.equal(runs(script), true, script);
  assert.equal(passes(wf("    - run: npm test"), { test: "node --test && agent-skills-toolkit check ." }), true, "npm test");
  assert.equal(passes(wf("    - run: pnpm run check"), { check: "agent-skills-toolkit check ." }), true, "pnpm run");
});

test("an npm script that only names the command does not count", () => {
  for (const script of [
    "echo agent-skills-toolkit check .",
    "echo \"later && agent-skills-toolkit check .\"",
    "npm install agent-skills-toolkit",
    "npm i -D agent-skills-toolkit && node build.mjs",
    "node lint.mjs # todo; agent-skills-toolkit check .",
    "agent-skills-toolkit --version",
    "agent-skills-toolkit --help",
    "agent-skills-toolkit gen-index . --write",
    "agent-skills-toolkit gen-manifest . --write",
    "agent-skills-toolkit.sh",
    "agent-skills-toolkit/other.sh",
    "agent-skills-toolkit-extra .",
    "agent-skills-toolkit=1 node build.mjs",
  ]) assert.equal(runs(script), false, script);
});

test("the workflow has to run that script, and not another one whose name starts the same", () => {
  const scripts = { check: "agent-skills-toolkit check .", "check:lint": "eslint ." };
  assert.equal(passes(wf("    - run: npm run check"), scripts), true);
  for (const line of ["npm run check:lint", "npm run check-types", "npm runcheck", "echo npm run check"]) {
    assert.equal(passes(wf(`    - run: ${line}`), scripts), false, line);
  }
});

// The older forms are looser about the name, and a plugin can pass because of that. It must not start to fail.
test("a script that runs the vendored check keeps its looser match", () => {
  assert.equal(passes(wf("    - run: npm run check:lint"), { check: "node scripts/check.mjs ." }), true);
});

test("a very long npm script is read promptly", () => {
  for (const script of [" ".repeat(100000), "\n".repeat(20000), "a && ".repeat(20000), "\"".repeat(50001), "# ".repeat(50000), `agent-skills-toolkit ${"--a ".repeat(20000)}`]) {
    const started = performance.now();
    runs(script);
    const ms = performance.now() - started;
    assert.ok(ms < 3000, `${JSON.stringify(script.slice(0, 12))}: ${ms.toFixed(0)} ms`);
  }
});

// ---------------------------------------------------------------------------------------------
// Only a command that a step really starts counts for the installed command. The older forms are searched for in
// the whole text of a workflow; these tests keep the new form out of that search.
// ---------------------------------------------------------------------------------------------

const CHECK = { check: "agent-skills-toolkit check .", lint: "eslint ." };

test("the name of a step, a comment, an env value and a printed text do not start the npm script", () => {
  for (const steps of [
    "    - name: npm run check\n      run: npm run lint",
    "    - run: npm run lint # TODO npm run check",
    "    - run: |\n        npm run lint\n        # npm run check",
    "    - run: npm run lint\n      env:\n        NEXT: npm run check",
    "    - run: echo later; echo npm run check",
    "    - run: echo \"a; npm run check\"",
    "    - run: npm run check/ci",
    "    - run: npm run check.old",
    "    - run: npm run",
    "    - uses: some/action@v1\n      with:\n        run: npm run check",
  ]) assert.equal(passes(wf(steps), CHECK), false, steps);
  assert.equal(passes("run: npm run check\n", CHECK), false, "no job");
  assert.equal(passes("jobs:\n  a:\n    steps:\n    - run: npm run check\n  - broken: [\n", CHECK), false, "not YAML");
});

test("every ordinary way to start the npm script counts", () => {
  for (const run of [
    "npm run check", "npm run check -- --strict", "npm ci && npm run check", "npm ci; npm run \"check\"", "CI=1 npm run check",
    "|\n        npm ci\n        npm run check", ">-\n        npm ci &&\n        npm run check", "|\n        npm \\\n          run check", "(cd . && npm run check)", "if npm run check; then echo ok; fi",
  ]) assert.equal(passes(wf(`    - run: ${run}`), CHECK), true, run);
  assert.equal(passes("on: push\njobs:\n  a:\n    runs-on: x\n    steps: [{ uses: a/b@v1 }, { run: npm run check }]\n", CHECK), true, "steps on one line");
});

test("an npm script in which the command prints, generates or stands in a text does not count", () => {
  for (const script of [
    "agent-skills-toolkit \"--version\"", "agent-skills-toolkit '--help'", "agent-skills-toolkit check . --hel\\p", "agent-skills-toolkit \"gen-index\" . --write", "agent-skills-toolkit tier-report .",
    "echo hello \\; agent-skills-toolkit check .", "echo \"it's; agent-skills-toolkit .\"", "echo 'a\" && agent-skills-toolkit . && \"b'", "node a.mjs 2>&1agent-skills-toolkit",
  ]) assert.equal(runs(script), false, script);
});

test("commandsOf reads quotes, escapes, comments and connectors", () => {
  for (const [script, want] of [
    ["", []], [" ; && \n", []], ["a b", [["a", "b"]]], ["a&&b||c;d|e&f", [["a"], ["b"], ["c"], ["d"], ["e"], ["f"]]],
    ["a \"b c\" 'd \\' e", [["a", "b c", "d \\", "e"]]], ["a \"x\\\"y\\z\"", [["a", "x\"y\\z"]]], ["a\\ b c\\;d", [["a b", "c;d"]]],
    ["a # b; c\nd", [["a"], ["d"]]], ["a#b", [["a#b"]]], ["a \\\n b \\\r\n c", [["a", "b", "c"]]], ["a 2>&1 b", [["a", "2", ">", "&1", "b"]]],
    ["a '' \"\"", [["a", "", ""]]], ["a \"never closed; b", [["a", "never closed; b"]]], ["a\\", [["a"]]], ["$(a b) c", [["$"], ["a", "b"], ["c"]]],
  ]) assert.deepEqual(commandsOf(script), want, JSON.stringify(script));
});

test("many empty lines take no more than linear time, in a workflow and in an npm script", () => {
  const time = (n, where) => {
    const lines = "\n".repeat(n);
    const root = where === "workflow" ? plugin(wf("    - run: npm run lint") + lines, CHECK) : plugin(wf("    - run: npm run lint"), { check: lines });
    const started = performance.now();
    g2(root);
    return performance.now() - started;
  };
  for (const where of ["workflow", "script"]) {
    time(1000, where);
    // Quadratic time took more than six seconds for 80,000 lines, and it would take over a minute here.
    const ms = time(320000, where);
    assert.ok(ms < 8000, `${where}: ${ms.toFixed(0)} ms`);
  }
});

test("the installed command counts in a step of several commands or lines, too", () => {
  for (const run of ["npm ci && agent-skills-toolkit check .", "npm ci; agent-skills-toolkit .", "|\n        npm ci\n        agent-skills-toolkit check .", "|\n        agent-skills-toolkit check . -v", "npm i -g agent-skills-toolkit && agent-skills-toolkit"]) {
    assert.equal(passes(wf(`    - run: ${run}`)), true, run);
  }
  for (const run of ["npm ci && echo agent-skills-toolkit check .", "|\n        npm ci\n        # agent-skills-toolkit check .", "|\n        npm ci\n        agent-skills-toolkit gen-index . --write", "npm i -g agent-skills-toolkit", "gh pr comment --body \"Run it; agent-skills-toolkit check .\""]) {
    assert.equal(passes(wf(`    - run: ${run}`)), false, run);
  }
  assert.equal(passes("jobs:\n  a:\n    steps:\n    - name: npm ci && agent-skills-toolkit check .\n      run: npm ci\n"), false, "the name of a step");
});

test("odd npm scripts and names neither crash the rule nor count", () => {
  const line = wf("    - run: npm run check");
  for (const scripts of [{ check: 5 }, { check: null }, { check: ["agent-skills-toolkit"] }]) assert.equal(passes(line, scripts), false, JSON.stringify(scripts));
  for (const pkg of ['{"scripts":null}', '{"scripts":"x"}', "[]", "null", "{"]) {
    const at = plugin(line);
    writeFileSync(path.join(at.root, "package.json"), pkg);
    assert.equal(g2(at).length, 1, pkg);
  }
  assert.equal(passes(wf("    - run: npm run axb"), { "a.b": "agent-skills-toolkit ." }), false);
  assert.equal(passes(wf("    - run: npm run a.b"), { "a.b": "agent-skills-toolkit ." }), true);
  assert.equal(passes(wf("    - run: npm test:unit"), { test: "agent-skills-toolkit ." }), false);
  assert.equal(passes(wf("    - run: npm testing"), { test: "agent-skills-toolkit ." }), false);
  assert.equal(passes(wf("    - run: npm run checks"), CHECK), false);
  assert.equal(passes(wf("    - run: gh pr comment --body \"Run npm run check before you push\""), CHECK), false);
  for (const odd of ["jobs: x", "jobs: [1]", "jobs:\n  a: null", "jobs:\n  a:\n    steps: x", "jobs:\n  a:\n    steps: [null, 5, { run: [npm run check] }]", "- a", ""]) assert.equal(passes(odd, CHECK), false, odd);
});

// Both forms in one script: the older one decides, because a plugin can pass through its looser match.
test("a script with the vendored check and the installed command keeps the looser match", () => {
  assert.equal(passes(wf("    - run: npm run check:lint"), { check: "agent-skills-toolkit . && node scripts/check.mjs ." }), true);
});

test("npm counts only as the command itself, and with the words that it adds to the script", () => {
  const bare = { check: "agent-skills-toolkit", lint: "echo lint" };
  for (const run of ["npm run lint -- npm run check", "npm run check -- --version", "npm run check --version", "npm run check -- gen-index", "npm run check -- -v", "npm ls npm run check", "npx npm run check", "git commit -m x npm run check", "npm run", "npm", "npm run check:x", "npm run lint agent-skills-toolkit"]) {
    assert.equal(passes(wf(`    - run: ${run}`), bare), false, run);
  }
  for (const run of ["npm run check", "npm run check -- --json", "npm run check --silent", "CI=1 npm run check", "CI=1 FORCE_COLOR=0 npm run check -- check .", "if npm run check; then echo ok; fi", "! npm run check", "time npm run check", "pnpm run check", "if [ -f x ]; then npm run check; else true; fi", "if false; then true; else npm run check; fi", "if false; then true; elif npm run check; then true; fi", "for d in a; do npm run check; done", "{ npm run check; }", "npm run check>out.txt", "npm run check 2>&1"]) {
    assert.equal(passes(wf(`    - run: "${run}"`), bare), true, run);
  }
  assert.equal(passes(wf("    - run: FORCE_COLOR=1 agent-skills-toolkit check .")), true);
  assert.equal(passes(wf("    - run: A=1 B=2")), false);
  assert.equal(passes(wf("    - run: npm test -- --help"), { test: "agent-skills-toolkit ." }), false);
  assert.equal(passes(wf("    - run: npm run toString"), bare), false);
  for (const check of ["agent-skills-toolkit -h", "agent-skills-toolkit --version>version.txt", "agent-skills-toolkit check . --help>help.txt"]) {
    assert.equal(passes(wf("    - run: npm run check"), { check }), false, check);
  }
  assert.equal(passes(wf("    - run: npm run check"), { check: "agent-skills-toolkit>out.txt" }), true);
});

test("a text that YAML repeats many times is read once", () => {
  const time = (repeats) => {
    const ctx = plugin(`jobs:\n  build:\n    steps:\n    - &a\n      run: "${":;".repeat(100000)}"\n${"    - *a\n".repeat(repeats)}`, { check: "agent-skills-toolkit" });
    const started = performance.now();
    assert.equal(g2(ctx).length, 1);
    return performance.now() - started;
  };
  time(1);
  const [once, often] = [time(1), time(90)];
  assert.ok(often < 10 * once + 200, `one: ${once.toFixed(0)} ms, ninety: ${often.toFixed(0)} ms`);
});

test("the lines of a heredoc are data, and the commands after it count again", () => {
  const block = (...lines) => wf(["    - run: |", ...lines.map((l) => (l ? `        ${l}` : ""))].join("\n"));
  const script = { check: "agent-skills-toolkit check ." };
  for (const start of ["<<'EOF'", "<<EOF", '<<"EOF"', "<<-EOF", "<< EOF"]) {
    for (const line of ["npm run check", "agent-skills-toolkit check ."]) {
      assert.equal(passes(block(`cat > note.md ${start}`, "Please run this:", "", line, "EOF", "gh pr comment --body-file note.md"), script), false, `${start} ${line}`);
      assert.equal(passes(block(`cat > note.md ${start}`, line, "EOF", line), script), true, `after ${start}: ${line}`);
    }
  }
  assert.equal(passes(block("cat <<EOF && npm run check", "text", "EOF"), script), true);
  assert.equal(passes(block("cat <<EOF", "npm run check"), script), false, "a heredoc without its end");
  assert.equal(passes(block("cat <<< x", "npm run check"), script), true, "a here-string has no lines");
});
