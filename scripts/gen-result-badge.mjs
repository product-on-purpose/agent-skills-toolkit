// what-it-is:   the result badge generator
// what-it-does: checks a plugin with the rules that check.mjs would run in published-verdict mode, then
//               serializes the result plus the checked commit sha, the plugin's pinned Standard, and
//               today's date into a shields.io "endpoint badge" JSON document
//               (https://shields.io/badges/endpoint-badge), and writes it to each file it is given
// why:          a hand-maintained README badge goes stale the moment the result changes and nobody
//               remembers to edit it - this repository's own README badge did exactly that, twice,
//               across two releases (v1.10.0's index-drift migration and its remediation). A badge
//               COMPUTED IN CI AT A KNOWN SHA cannot go stale the same way: it is regenerated every
//               time the graded sha changes, and the payload names the sha and date it was computed
//               at so a reader can tell whether it is current rather than trusting it blindly
// used-by:      .github/workflows/deploy-pages.yml (writes the JSON into the published Pages site so
//               README's badge can point `https://img.shields.io/endpoint?url=...` at it), and
//               scripts/gen-site-reports.mjs, which names the commit the same way
import { spawnSync } from "node:child_process";
import { writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { resolveRunConfig } from "./lib/config.mjs";
import { describeRules, nothingToCheckFinding, resultOf, resultWord } from "./lib/run-result.mjs";
import { resolveFindings } from "./lib/resolve-config.mjs";
import { provenanceByReq, runAllChecks } from "./lib/registry.mjs";
import { isOperatorFinding } from "./lib/findings.mjs";
import { SINCE_BY_REQ } from "./lib/standard-gate.mjs";
import { loadPlugin } from "./lib/load-plugin.mjs";
import { normalizeArgPath } from "./lib/fs-utils.mjs";

/** Badge color per result (ADR 0067). */
export const RESULT_COLOR = { pass: "3a9a68", fail: "e05d44", "could-not-run": "9f9f9f" };

/**
 * Pure serialization: takes the ALREADY-COMPUTED result plus the facts the caller supplies (sha, Standard pin,
 * date) and returns a shields.io endpoint-badge object. It makes no decision of its own, so a test can pin every
 * input and assert the exact payload. It states the result and how many rules of each kind ran, so the badge
 * cannot read as an award.
 *
 * `schemaVersion` belongs to shields.io and not to this toolkit's report format, so it stays 1.
 *
 * Fields beyond schemaVersion/label/message/color are extraneous to the shields.io contract (safely
 * ignored by its renderer) but let a consumer reading the JSON directly, without going through
 * shields.io, tell what was checked and when without parsing the message string.
 */
export function buildResultBadgePayload({ result, warns = 0, core, house, standard, sha, gradedAt }) {
  const rules = result === "could-not-run" ? "" : ` (${core} core, ${house} house)`;
  return {
    schemaVersion: 1,
    label: "rule check",
    message: `${resultWord(result, warns).toLowerCase()}${rules} @ ${sha} - ${standard ? `Standard ${standard}` : "no Standard edition claimed"} - ${gradedAt}`,
    color: RESULT_COLOR[result],
    result,
    sha,
    standard: standard ?? null,
    gradedAt,
  };
}

/**
 * The short (7-char) commit sha the badge is graded at. Prefers `GITHUB_SHA` (the exact commit the
 * workflow checked out - authoritative, and needs no subprocess), falling back to
 * `git rev-parse --short=7 HEAD` for a local run outside CI, and the literal string "unknown" when
 * neither is available (e.g. a shallow tree with no `.git`). Never throws: a badge generator that
 * crashes because it cannot determine a sha is a worse failure than one that honestly says so.
 */
export function resolveGradedSha(root, env = process.env) {
  if (env.GITHUB_SHA) return String(env.GITHUB_SHA).slice(0, 7);
  const r = spawnSync("git", ["rev-parse", "--short=7", "HEAD"], { cwd: root, encoding: "utf8" });
  if (r.status === 0 && r.stdout && r.stdout.trim()) return r.stdout.trim();
  return "unknown";
}

/** Parse the CLI: the first non-flag token is the root; `--out <path>` (or `--out=<path>`) writes the
 *  payload to a file instead of stdout. It may be given more than once, and every file then gets the same
 *  bytes: two runs could name two dates. Root is normalized through normalizeArgPath, the same
 *  Windows-backslash guard every other CLI entry point in this repo applies. */
export function parseArgs(argv) {
  let root;
  const outs = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--out") outs.push(argv[++i] ?? "");
    else if (a.startsWith("--out=")) outs.push(a.slice("--out=".length));
    else if (!a.startsWith("--") && root === undefined) root = normalizeArgPath(a);
  }
  return { root: root ?? process.cwd(), outs };
}

if (process.argv[1]?.endsWith("gen-result-badge.mjs")) {
  const { root, outs } = parseArgs(process.argv.slice(2));
  if (outs.includes("")) {
    // Printing the payload instead would exit 0, and a deploy would go on without the file.
    console.error("gen-result-badge: --out needs a file name");
    process.exit(2);
  }
  const ctx = loadPlugin(root);
  // PUBLISHED-VERDICT, forced, and grader-owned. This is the single most public artifact this project
  // produces: a badge on a README stating a result to strangers.
  //
  // Local mode resolves through the SUBJECT'S OWN config - its profile, its per-rule reductions, its
  // suppressions. So a plugin could suppress a core finding in its own askit.config.json and publish a
  // passing badge at a commit whose published-verdict gate fails. That is exactly the trust boundary
  // ADR 0044 exists to draw.
  //
  // The mode is stamped ORIGIN.GRADER via resolveRunConfig, so the trust step treats it as OUR decision
  // rather than the subject's, and subject-owned reductions are overruled before the result is computed.
  const { config: graderConfig, findings: configFindings } = resolveRunConfig(root, ctx.library, { mode: "published-verdict" });
  const resolved = resolveFindings(
    [...configFindings, ...runAllChecks(ctx)],
    graderConfig,
    provenanceByReq(),
    { pinned: ctx.library?.data?.standard, sinceByReq: SINCE_BY_REQ },
  );
  const sha = resolveGradedSha(root);
  const gradedAt = new Date().toISOString().slice(0, 10);
  const standard = ctx.library?.data?.standard ?? null;
  const live = resolved.filter((f) => !f.suppressed);
  const count = (severity, operator) => live.filter((f) => isOperatorFinding(f) === operator && f.effectiveSeverity === severity).length;
  const described = describeRules(graderConfig);
  const payload = buildResultBadgePayload({
    result: resultOf({ errors: count("error", false), couldNotRun: count("error", true) > 0 || nothingToCheckFinding(ctx) !== null }),
    warns: count("warn", false), core: described.core.on.length, house: described.house.on.length,
    standard, sha, gradedAt,
  });
  const json = JSON.stringify(payload, null, 2);
  for (const out of outs) {
    const resolved = path.resolve(out);
    // The output's parent directory is not assumed to exist (deploy-pages.yml writes into
    // site/dist/badges/, a subdirectory `astro build` never creates on its own), so it is created
    // here the same way this repository's other generators (gen-index.mjs, gen-manifest.mjs) do.
    mkdirSync(path.dirname(resolved), { recursive: true });
    writeFileSync(resolved, json + "\n", "utf8");
    console.log(`gen-result-badge: wrote ${out} (${payload.result} @ ${sha})`);
  }
  if (outs.length === 0) console.log(json);
}
