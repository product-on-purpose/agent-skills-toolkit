// what-it-is:   the Standard-to-check coverage generator and its drift guard (ADR 0059)
// what-it-does: extracts every RFC-2119 MUST clause from STANDARD.md, joins it against an authored
//               disposition map validated against the live check registry, and renders
//               docs/reference/standard-coverage.md; with no --write it fails when the committed page,
//               the Standard or the registry have drifted apart
// why:          a MUST nothing enforces is invisible from every surface - the check passes, the badge is
//               green, and the clause reads as binding. ADR 0059 makes the mapping a test so a new MUST
//               written without a disposition fails CI instead of joining the gap quietly
// used-by:      npm test (via tests/unit/standard-coverage.test.mjs); run by hand with
//               `node scripts/gen-standard-coverage.mjs . --write`
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { REQ_IDS, ruleKind } from "./lib/registry.mjs";
import { RULE_TEXT } from "./lib/rule-text.mjs";
import { normalizeArgPath } from "./lib/fs-utils.mjs";

export const PAGE = "docs/reference/standard-coverage.md";

const RFC2119_LINE = "The key words MUST, MUST NOT, SHOULD, SHOULD NOT, and MAY are used as defined in RFC 2119.";
const MUST_TOKEN = /\bMUST\b/g;
const countMusts = (s) => (s.match(MUST_TOKEN) || []).length;

/** Strip markdown emphasis, code spans and link syntax, so re-bolding a clause is not a reword. */
function normalize(s) {
  return s
    .replace(/`([^`]*)`/g, "$1")
    .replace(/\*\*|\*|_/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

/** The clause's first 8 words, lowercased. Part of the key, so a reworded clause reads as UNMAPPED. */
function fingerprint(s) {
  return normalize(s).toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter(Boolean).slice(0, 8).join("-");
}

/**
 * Six characters that change with every character of the clause but its spacing. The key holds only the first 8
 * words, so "MUST" could become "MUST NOT" behind them, and normalize() drops the `_` and the `**` of a path.
 * Another sentence on the same line is not a part of the clause.
 */
export const digest = (s) => createHash("sha256").update(s.replace(/\s+/g, " ").trim()).digest("hex").slice(0, 6);

const LIST_ITEM = /^\s*(?:[-*+]|\d+[.)])\s/;

/** The list that belongs to a line: the line ends in a colon, or the list starts right below it. It is a part of the obligation. */
function listBelow(lines, i) {
  const startsBelow = !LIST_ITEM.test(lines[i]) && LIST_ITEM.test(lines[i + 1] ?? "");
  if (!/:\s*$/.test(lines[i]) && !startsBelow) return "";
  const list = [];
  for (const l of lines.slice(i + 1)) {
    if (l.trim() && !LIST_ITEM.test(l) && !/^\s{2,}\S/.test(l)) break;
    list.push(l);
  }
  return list.join("\n");
}

/**
 * Every MUST / MUST NOT token in STANDARD.md, split into clauses, with the tokens NOT made into a
 * clause accounted for by a stated reason. The token count reconciles exactly:
 *   sum(clause.tokens) + excluded.total === the raw count of \bMUST\b in the file.
 * That identity is what stops the parser silently declaring a clause covered by skipping it - the
 * failure ADR 0059 names as the risk of its own fix.
 */
export function extractMusts(standardPath) {
  const raw = readFileSync(standardPath, "utf8");
  const lines = raw.split(/\r?\n/);
  const clauses = [];
  const excluded = { total: 0, byReason: {} };
  const drop = (reason, n) => { excluded.total += n; excluded.byReason[reason] = (excluded.byReason[reason] ?? 0) + n; };

  let section = ""; // none until the first numbered heading, so the notes above it are known as such
  let fence = ""; // the characters that opened the code block we are in
  let holds = () => true; // whether a line still belongs to the quotation or the list item that holds the block
  const perSection = new Map();

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // A block ends at a line of the same character, at least as long as the one that opened it, with nothing after it.
    // It can start behind the mark of a list or a quotation, and then it ends with that list item or quotation at the latest.
    if (fence && line.trim() && !holds(line)) fence = "";
    const mark = line.match(fence ? /^[\s>]*(`{3,}|~{3,})(.*)$/ : /^(?:\s|>|[-*+]\s|\d+[.)]\s)*(`{3,}|~{3,})(.*)$/);
    // A line such as "```x``` is literal" is text: no backtick may follow the backticks that open a block.
    if (mark && !fence && !(mark[1][0] === "`" && mark[2].includes("`"))) {
      fence = mark[1];
      const indent = " ".repeat(line.indexOf(fence));
      holds = /^\s*>/.test(line) ? (l) => /^\s*>/.test(l) : (l) => l.startsWith(indent);
      continue;
    }
    if (fence && mark && mark[1].startsWith(fence) && !mark[2].trim()) { fence = ""; continue; }
    const h = !fence && line.match(/^#{1,4}\s+(?:Appendix\s+([A-Z])|([0-9]+(?:\.[0-9]+)*))[.:)]?\s/);
    if (h) section = h[1] ? `Appendix ${h[1]}` : h[2];

    const n = countMusts(line);
    if (n === 0) continue;
    if (fence) { drop("fenced example", n); continue; }
    if (/^\s*>/.test(line) && section === "") { drop("version-history note (the front-matter blockquote)", n); continue; }
    if (line.trim() === RFC2119_LINE) { drop("the RFC 2119 key-words definition", n); continue; }
    if (section.startsWith("Appendix")) { drop("Appendix A decision log (each entry restates a clause that lives in its own section)", n); continue; }

    const parts = line
      .replace(/^\s*(?:>\s*)*(?:[-*]\s+)?/, "")
      .replace(/^\s*[0-9]+\.\s+/, "")
      .split(/(?<=[.;])\s+(?=[A-Z`*"(\[]|a |an |the |every |each |its |where )/);
    let accounted = 0;
    for (const part of parts) {
      const pn = countMusts(part);
      if (pn === 0) continue;
      accounted += pn;
      const idx = (perSection.get(section) ?? 0) + 1;
      perSection.set(section, idx);
      clauses.push({ key: `sec ${section} #${idx} ${fingerprint(part)}`, section, line: i + 1, tokens: pn, text: normalize(part), raw: part });
    }
    if (accounted) clauses.at(-1).raw += `\n${listBelow(lines, i)}`;
    // A clause the splitter loses is a MUST the table would silently declare covered. It is never
    // dropped quietly: it lands in the reconciliation as a named bug and fails the guard.
    if (accounted !== n) drop("SPLITTER BUG - a MUST token no clause claimed", n - accounted);
  }
  if (fence) drop("SPLITTER BUG - a code block that never ends hides what follows", 0);
  return { clauses, excluded, rawTokens: countMusts(raw) };
}

// --- the authored disposition map ---------------------------------------------------------------
// The ONE hand-maintained input. The generator's job is to make it complete and keep it honest:
// an unmapped clause fails, a stale key fails, an unknown reqId fails. `of` is the digest of the whole clause
// that the disposition was written for, so a clause that changes behind its first words fails too.
//
// Dispositions:
//   checked         - a named rule enforces the clause.
//   partial         - a named rule enforces PART of it; the note says what is not checked.
//   this-repository - no rule enforces it; a named guard in this repository does. It was called "house"
//                     until the house rules of ADR 0067 took that word for something else.
//   ruled           - ADR 0059 ruled its disposition; the ruling is quoted and is NOT yet applied to
//                     STANDARD.md, so the clause below still reads MUST.
//   gap             - no rule enforces it. The note says what is known, and a ruling where there is one.
//                     A gap is NOT a defect list: it is the list of clauses that need a ruling.
//
// Whether a rule is a core rule or a house rule is never written here. The page computes it.
export const DISPOSITIONS = Object.freeze({
  // Duties of a tool. They stand here one by one, because a first word such as "Tooling" does not prove it:
  // "Tooling MUST refuse a plugin that ..." is a demand on the plugin.
  "sec 2.4 #1 report-format-tooling-must-emit-both-a-machine": { of: "62ae0c", disposition: "grader-facing", note: "The subject is the tooling. The rules check plugins, so none of them can check it." },
  "sec 3.2 #4 tooling-and-docs-must-set-this-expectation-rather": { of: "fff94e", disposition: "grader-facing", note: "The subject is the tooling. The rules check plugins, so none of them can check it." },
  "sec 4.1 #1 all-checks-must-be-implemented-as-portable-scripts": { of: "9b7f65", disposition: "grader-facing", note: "The subject is the tooling. The rules check plugins, so none of them can check it." },
  "sec 4.4 #1 every-check-must-produce-identical-results-run-locally": { of: "2e8dc7", disposition: "grader-facing", note: "The subject is the tooling. The rules check plugins, so none of them can check it." },
  "sec 4.5 #1 checks-must-emit-machine-readable-results-with-a": { of: "158da1", disposition: "grader-facing", note: "The subject is the tooling. The rules check plugins, so none of them can check it." },
  "sec 4.5 #2 the-aggregate-gate-must-fail-on-any-error": { of: "744ce5", disposition: "grader-facing", note: "The subject is the tooling. The rules check plugins, so none of them can check it." },
  "sec 7.7 #3 tooling-must-read-library-json-standard-and-grade": { of: "12f134", disposition: "grader-facing", note: "The subject is the tooling. The rules check plugins, so none of them can check it." },
  "sec 7.7 #7 a-grader-must-report-why-rather-than-letting": { of: "6be094", disposition: "grader-facing", note: "The subject is the tooling. The rules check plugins, so none of them can check it." },

  // sec 1 - Principles
  "sec 1 #1 composable-over-monolithic-each-component-must-do-one": { of: "92e39e", disposition: "gap", note: "No check tests whether a component does one thing." },
  "sec 1 #2 every-instruction-must-earn-its-place": { of: "cfc94b", disposition: "partial", reqIds: ["U7"], note: "U7 counts the lines of a skill's body, which stands in for the budget, and cites sec 1 in its own finding. Nothing judges a single instruction." },
  "sec 1 #3 progressive-disclosure-detail-must-load-on-demand-references": { of: "3ebf2b", disposition: "partial", reqIds: ["U7"], note: "U7 caps the SKILL.md body and its remediation is to move deep content into references/. Nothing verifies that the content moved there is actually loaded on demand." },
  "sec 1 #4 agent-native-components-must-be-written-for-an": { of: "30f183", disposition: "gap", note: "A judgement about the reader a component is written for; no deterministic check exists." },
  "sec 1 #5 portable-by-default-agent-specific-by-choice-the": { of: "bcb86f", disposition: "gap", note: "No rule tests a plugin on another agent. U3 (valid header) and U4 (name matches folder) check the format only." },
  "sec 1 #6 a-la-carte-adoption-any-single-component-must": { of: "b5df9c", disposition: "gap", note: "Nothing installs a component in isolation to test it." },

  // sec 2 - Conformance: core rules and house rules
  "sec 2.1 #1 every-skill-in-the-plugin-must-be-agentskills": { of: "6e284b", disposition: "partial", reqIds: ["U3", "U4"], note: "U3 checks the `name` and the `description` in a skill's header, and U4 compares the name with the folder. U4 warns under the core rules. Nothing checks the optional fields of the format, such as the length of `compatibility`." },
  "sec 2.1 #2 a-skill-that-has-environment-requirements-must-declare": { of: "be2527", disposition: "gap", note: "No rule can tell whether a skill has environment requirements." },
  "sec 2.1 #3 every-fenced-mermaid-block-must-be-structurally-well": { of: "cf719c", disposition: "partial", reqIds: ["U12"], note: "The clause names U12 (mermaid-valid). U12 reads a block whose opening line is three backticks directly followed by `mermaid`, and no other form of fence." },
  "sec 2.1 #4 where-a-manifest-of-the-plugin-lists-the": { of: "07c331", disposition: "partial", reqIds: ["U13"], note: "U13 (skill-registration) compares one list with the disk: `library.json` when it has `components.skills`, and marketplace.json only when it does not. Where both list skills, nothing checks the second list." },
  "sec 2.1 #5 an-agent-under-the-plugin-s-agents-directory": { of: "7235a4", disposition: "checked", reqIds: ["U14"], note: "The clause names U14 (agent-restricted-fields)." },
  "sec 2.2 #1 concepts-both-cc-and-cx-support-but-in": { of: "046d0f", disposition: "partial", reqIds: ["S6", "S7"], note: "S6 checks only that each declared target's native manifest exists, plus the mcpServers pointer when .mcp.json is present; S7 checks the command contract. No check verifies that a workflow is emitted in each target's format." },
  "sec 2.2 #2 the-plugin-must-declare-its-agent-targets-claude": { of: "5deec0", disposition: "partial", reqIds: ["S1"], note: "S1 (agent-targets) reports a missing field when `library.json` exists. Without the file it passes." },
  "sec 2.2 #3 each-of-these-components-that-the-plugin-ships": { of: "d74bf1", disposition: "partial", reqIds: ["S6"], note: "S6 (per-target-presence) checks the native manifests and the MCP pointer in them, and the format of no other component." },
  "sec 2.2 #4 a-chain-contract-must-cover-every-skill-or": { of: "20d5cd", disposition: "partial", reqIds: ["S4"], note: "S4 (chain-contract) sees a call only when the component declares it. It applies only where chaining is used, as the clause asks." },
  "sec 2.3 #1 every-hook-must-be-documented-with-its-event": { of: "e5ac38", disposition: "partial", reqIds: ["G1"], note: "G1 (hook-documentation) reads the type of a hook and, for the tool events, its matcher. It does not read the scope." },
  "sec 2.3 #2 the-plugin-must-provide-ci-that-validates-it": { of: "b9b35c", disposition: "partial", reqIds: ["G2"], note: "G2 (self-hosting) finds a call of the toolkit in the text of a workflow. It does not see which command or folder the call names, whether the job can run, or whether a failure counts (E64, G2 reads workflow text)." },
  "sec 2.3 #3 the-plugin-must-pass-that-validation-self-hosting": { of: "656cfa", disposition: "gap", note: "G2 (self-hosting) reads the text of a workflow and cannot see whether a run passed: HC-09 (the G2 clause against its check). The sentence itself says that it binds a plugin that switches on G2." },
  // NOT `checked`. Every row of the table has a rule, and the clause asks for more: "tooling MUST verify it".
  // The last column of that table says what each rule does not see, so this row points there and repeats none
  // of it. A row that read `checked` would be a MUST the table silently declares covered (ADR 0059).
  "sec 2.6 #1 a-plugin-that-switches-on-a-house-rule": { of: "3ea8ec", disposition: "partial", reqIds: ["U1", "U2", "U5", "U16", "S1", "S2", "S3", "S4", "S5", "S6", "S7", "S8", "G1", "G2", "G3", "G4", "G5", "G6", "G7", "G8", "G9", "G10"], note: "Every row of the table in sec 2.6 has a rule, and its last column says what that rule does not see. Two of these limits are open questions: [HC-07 (G3's clause promises CI execution the check never looks for)](../internal/backlog/enhancements.md) and [HC-08 (G1's clause requires hook scope and failure behaviour the check never reads)](../internal/backlog/enhancements.md). A third is recorded as E64 (G2 reads workflow TEXT, so four ways CI can fail while the check passes)." },
  "sec 2.6 #2 it-must-pass-all-35-rules-before-a": { of: "d6d562", disposition: "this-repository", note: "A clause about this repository and not about a plugin. package.json `prepublishOnly` runs `npm test && node scripts/check.mjs`, so a release cannot be published without passing the check, and `askit.config.json` selects every house rule." },

  // sec 3 - Components
  "sec 3.1 #1 name-required-1-64-chars-lowercase-a-z": { of: "eddd0a", disposition: "partial", reqIds: ["U3", "U4"], note: "U3 checks the characters and the length only of a name that equals its folder name. For another name, only U4 reports, as a warning under the core rules, so the plugin still conforms (sec 2)." },
  "sec 3.1 #2 must-state-what-the-skill-does-and-when": { of: "3bd021", disposition: "partial", reqIds: ["U5"], note: "U5 (description-score) scores the what-and-when rubric of sec 8.1. It only warns, unless the plugin sets it to `error`. It is a score of English wording. It does not score a description that it cannot read as English, and a description can pass without saying what the skill does." },
  "sec 3.1 #3 validation-rules-frontmatter-must-validate": { of: "f09bda", disposition: "partial", reqIds: ["U3"], note: "U3 (frontmatter-valid) parses the header and checks `name` and `description`. It does not check `license`, `compatibility`, `metadata` or `allowed-tools`." },
  "sec 3.1 #4 skill-md-should-be-500-lines-and-instructions": { of: "819cc9", disposition: "partial", reqIds: ["U7"], note: "U7 caps the body line count. Nothing verifies that the moved content is one level deep under references/." },
  "sec 3.2 #1 rules-a-command-must-map-to-exactly-one": { of: "62631e", disposition: "partial", reqIds: ["S7"], note: "S7 (command-contract) requires a maps-to that names a skill or a workflow on disk. Where a skill and a workflow have the same name, it does not see that the command is ambiguous." },
  "sec 3.2 #2 its-description-must-be-non-empty-and-state": { of: "a40275", disposition: "partial", reqIds: ["S7"], note: "S7 checks non-emptiness. The 'state what invoking the command does' half is not scored: ADR 0048 demoted the command description from the sec 8.1 bar after 0 of 14 commands in the reference family satisfied it." },
  "sec 3.2 #3 for-multi-target-plugins-a-command-must-be": { of: "51f72b", disposition: "gap", note: "No check verifies that a command is emitted in each declared target's format. U18 (command-size-cap) checks a related Codex hazard but not emission." },
  "sec 3.3 #1 rules-a-subagent-must-declare-its-purpose-and": { of: "e5b13a", disposition: "gap", note: "No check reads a subagent's tool set for narrowness." },
  "sec 3.3 #2 a-subagent-that-may-be-invoked-by-skills": { of: "731e10", disposition: "partial", reqIds: ["S4"], note: "S4 reports a declared call that the contract does not permit (an orphan). It does not see a call that no component declares." },
  "sec 3.3 #3 every-md-file-under-agents-must-be-a": { of: "f64abf", disposition: "partial", reqIds: ["U15", "S3"], note: "U15 (agents-dir-registerable) reports a README.md or a Markdown file with a leading underscore under agents/. S3 (components-index) checks that a subagent is declared in library.json." },
  "sec 3.4 #1 rules-every-skill-referenced-must-exist": { of: "4bf5e4", disposition: "partial", reqIds: ["S5"], note: "S5 (workflow-skills) reports a step that names a skill which is not on disk. It reads the `steps` in the header, and not a step that is only in the text." },
  "sec 3.4 #2 every-chaining-step-must-be-permitted-by-a": { of: "3cf9db", disposition: "partial", reqIds: ["S4"], note: "With a workflow on disk, S4 only asks that a contract FILE exists. A step that the contract does not permit passes (reproduced 2026-12-26)." },
  "sec 3.4 #3 a-workflow-file-must-be-mirrored-in-the": { of: "342e8e", disposition: "partial", reqIds: ["S3"], note: "The clause names S3 (components-index); the workflow half of the mirror gates at Standard 0.15 (ADR 0047). Without `library.json` S3 passes, and only U1 (library-json) reports the missing file." },
  "sec 3.5 #1 rules-each-hook-must-document-its-event-trigger": { of: "90ca26", disposition: "partial", reqIds: ["G1"], note: "G1 checks a `type` per action and a `matcher` for the tool-matched events. Scope and failure behaviour are NOT checked, and hook-documentation.mjs says so in its own docblock." },
  "sec 3.5 #2 a-blocking-hook-e-g-pretooluse-deny-must": { of: "69a696", disposition: "gap", note: "Nothing reads a hook's command for whether it emits an actionable message." },
  "sec 3.5 #3 hooks-must-be-idempotent-where-the-event-can": { of: "31bff6", disposition: "gap", note: "Idempotence is a runtime property; no static check can observe it." },
  "sec 3.6 #1 rules-chain-contracts-are-a-conditional-must-required": { of: "5b969c", disposition: "partial", reqIds: ["S4"], note: "S4 fires only where it can see that chaining is used: a contract, a workflow, or a component that declares a chain. It does not see a call that nobody declared." },
  "sec 3.6 #2 any-component-that-invokes-another-must-be-listed": { of: "0782a9", disposition: "partial", reqIds: ["S4"], note: "The orphan half of S4, for declared calls only." },
  "sec 3.6 #3 tooling-must-flag-invocations-not-covered-by-a": { of: "1322c5", disposition: "partial", reqIds: ["S4"], note: "S4 reports both, once a plugin switches it on. An orphan is found only when the component declares the call." },
  "sec 3.7 #1 these-keys-live-under-metadata-and-are-not": { of: "fd54a4", disposition: "partial", reqIds: ["U16"], note: "The clause names U16 (metadata-placement). It reads the headers of skills only, and it does not look for `verified-against`." },
  "sec 3.8 #1 what-that-description-must-achieve-differs-by-component": { of: "564550", disposition: "partial", reqIds: ["U5"], note: "U5 applies the sec 8.1 bar to skills only (ADR 0049), which is what this clause asks. It is a score of English wording. It does not score a description that it cannot read as English, and a description can pass without saying what the skill does." },
  "sec 3.8 #2 rules-frontmatter-must-be-valid-yaml-required-keys": { of: "96266f", disposition: "partial", reqIds: ["U3", "S7"], note: "U3 reads the headers of skills: they parse, and have a name and a description. S7 (command-contract) does the same for the description and the `maps-to` of a command. No rule reads the header of a subagent or a workflow for this (reproduced 2026-12-26)." },
  "sec 3.8 #3 description-must-be-non-empty-and-a-skill": { of: "40bbbe", disposition: "partial", reqIds: ["U3", "S7", "U5"], note: "U3 requires a non-empty description from a skill and S7 from a command. U5 applies the sec 8.1 bar to a skill. No rule asks a subagent or a workflow for a description." },
  "sec 3.9 #1 multi-target-plugins-must-emit-the-mcpservers-pointer": { of: "493da8", disposition: "checked", reqIds: ["S6"], note: "per-target-presence.mjs requires `\"mcpServers\": \"./.mcp.json\"` in each declared target's native manifest when the plugin ships .mcp.json." },
  "sec 3.9 #2 validation-rules-the-server-entry-must-be-present": { of: "81d54a", disposition: "partial", reqIds: ["U11"], note: "U11 (mcp-valid) checks the shape of a server, and looks for a secret in `env`, in `bearer_token` and in the URL. It does not read `headers` or `args`. It goes by the name of an `env` key or URL parameter and by the form of the value, so a token with dots in it passes." },
  "sec 3.10 #1 validation-rules-required-at-the-repository-root-for": { of: "452e71", disposition: "ruled", adr0059: "sec 3.10 `AGENTS.md` links resolve", reqIds: ["U2"], note: "U2 covers the presence half (AGENTS.md at the root). ADR 0059 rules the link half a CHECK: 'sec 3.10 AGENTS.md links resolve - Check - extend U2'. NOT YET APPLIED: no check resolves AGENTS.md's internal links today." },
  "sec 3.10 #2 its-component-count-references-must-stay-in-sync": { of: "1ed978", disposition: "ruled", adr0059: "sec 3.10 `AGENTS.md` counts agree", note: "ADR 0059: 'sec 3.10 AGENTS.md counts agree - Demote to SHOULD - Link resolution is objective; a count agreeing with prose is a formatting convention, and enforcing it would fire on legitimate phrasing.' NOT YET APPLIED: the clause below still reads MUST." },

  // sec 4 - Validation and CI
  "sec 4.1 #2 a-validator-generator-has-no-need-for-bleeding": { of: "c86012", disposition: "gap", note: "A clause about this Standard's own runtime baseline, not about a plugin; nothing verifies it." },
  "sec 4.1 #3 a-ci-configuration-e-g-github-actions-must": { of: "89da00", disposition: "gap", note: "G2 checks that a workflow INVOKES the gate. Nothing checks that the CI configuration carries no validation logic of its own." },
  "sec 4.1 #4 the-plugin-must-not-depend-on-a-specific": { of: "72c16a", disposition: "gap", note: "No check tests a plugin against a second CI provider." },
  "sec 4.3 #1 versioning-must-be-semver": { of: "c134ae", disposition: "checked", reqIds: ["U1"], note: "U1 requires library.json `version` to be a semver string. No core rule does: without U1, a version such as `banana` passes. U9 (package version) compares two versions and does not look at their form." },
  "sec 4.4 #2 the-ci-configuration-must-contain-no-validation-logic": { of: "0609e7", disposition: "gap", note: "It binds the CI of a plugin, and no rule checks it. The same gap as sec 4.1 #3: G2 (self-hosting) looks for a workflow that runs the check, and not for other logic in it." },

  // sec 5 - Plugin manifest
  "sec 5 #1 every-plugin-that-claims-an-edition-of-this": { of: "84536a", disposition: "partial", reqIds: ["U1"], note: "U1 (library-json) checks that the file and its four required fields are there and that `version` is semver, and not the value of the other three. Without U1, a result only says that no edition is claimed when the file or its `standard` is missing." },
  "sec 5 #2 a-plugin-that-switches-on-one-of-these": { of: "96f162", disposition: "partial", reqIds: ["S1", "S2", "S3"], note: "Each rule reports its missing field when `library.json` exists. Without the file all three pass, and only U1 (library-json) reports it." },
  "sec 5 #3 the-filename-follows-the-package-json-precedent-a": { of: "f7948b", disposition: "partial", reqIds: ["U8"], note: "'The agent-native manifests MUST be generated from library.json.' U8 compares the `name` and `version` of the two native manifests against library.json and nothing else: a description, license, keyword or component-pointer divergence passes, and manifest.generated.json is read by no rule at all. Both reproduced 2026-09-18, and the manifest half again 2026-09-19. Nothing changed for a plugin on 2026-09-19: this repository added a guard over its own copy of that file, which has no rule ID and checks nobody else's plugin." },
  "sec 5 #4 all-manifests-must-be-consistent-with-what-is": { of: "2ad312", disposition: "partial", reqIds: ["U8", "U9", "U13", "S3", "S8"], note: "With each other: U8 compares the `name` and `version` of the native manifests with library.json, and U9 does it for the version in package.json. With the disk: U13 compares the list of skills in both directions. S3 does it for skills, subagents, commands, workflows and MCP servers, and S8 compares the `status` of an entry with the component's header. No rule reads manifest.generated.json." },
  "sec 5.1 #1 library-json-must-not-contain-a-marketplace-listing": { of: "94980b", disposition: "gap", note: "library-json.mjs does not look for a marketplace listing inside library.json (zero matches for 'marketplace' in the module). Sec 12's self-listing prohibition is a different clause and is also a gap." },
  // The subject of this clause IS tooling, but ADR 0059 ruled it a CHECK to be written.
  "sec 5.1 #2 tooling-must-validate-library-json-against-this-schema": { of: "b9ac8b", disposition: "ruled", adr0059: "sec 5.1 entry `path` and `version` agree with disk", reqIds: ["U1", "U13", "S3", "S8"], note: "U1 checks the four required fields and `selfValidation`. U13 (skill-registration) compares the folder in the `path` of a skill entry with the disk. For every other component the `path` is not compared, and no `version` is: S3 matches components entries against disk BY NAME ONLY, and S8 compares only `status` with frontmatter, so declaring a skill at version 99.99.99 whose SKILL.md says 0.1.0 passes the whole gate (reproduced 2026-09-18). ADR 0059: 'Check - extend S3 / S8 - the lowest-cost of the three: components-index and components-mirror already walk both sides, and S3's own docblock already claims this. The check was described and never written.' NOT YET APPLIED." },

  // sec 6 - agentskills.io alignment
  "sec 6 #1 every-skill-is-by-definition-an-agentskills-io": { of: "27ef34", disposition: "this-repository", note: "No rule runs the reference validator. scripts/check-parity.mjs runs it (`agentskills validate`) over every skills/* directory in this repository's CI validator-parity job (ADR 0042), and fails on an undocumented disagreement. For any other plugin, the nearest rules are U3 (valid header), U4 (name matches folder), U6 (links resolve) and U7 (body length)." },
  "sec 6 #2 where-agentskills-io-evolves-section-3-1-and": { of: "617309", disposition: "this-repository", note: "A maintenance obligation on this Standard, not a plugin property. scripts/standards-watch.mjs is the tracking instrument." },

  // sec 7 - Governance and lifecycle
  "sec 7.1 #1 each-item-must-record-proposed-name-component-type": { of: "cfb550", disposition: "gap", note: "No check reads docs/internal/backlog/new-components.md for the required fields." },
  "sec 7.1 #2 each-item-must-reference-the-target-component-and": { of: "9a2753", disposition: "gap", note: "No check reads docs/internal/backlog/enhancements.md for a target component." },
  "sec 7.1 #3 a-new-component-proposal-should-pass-a-why": { of: "a52804", disposition: "gap", note: "The why-gate is a step of a skill (askit-backlog), and no rule checks it." },
  "sec 7.2 #1 the-count-is-a-should-not-a-must": { of: "11129f", disposition: "ruled", adr0059: "sec 7.2 a drifted sample is an error", note: "ADR 0059: 'sec 7.2 a drifted sample is an error - Stated, unchecked - There is no sample reader. Marking it unchecked is honest; writing a reader to satisfy a clause nobody has asked for is not warranted by any observed defect.' NOT YET APPLIED: the clause carries no unchecked marker." },
  "sec 7.3 #1 each-component-must-carry-its-current-version-semver": { of: "4c1a55", disposition: "gap", adr0059: "sec 7.3 `HISTORY.md` requirement", note: "Two halves, and NEITHER is checked. The `metadata.version` half: NO check requires a component to carry a version at all. S3 matches index entries against disk by name only (reproduced 2026-09-18); U16 reports a `version` key declared at the top level instead of under `metadata` but never requires its presence; U9 compares package.json against library.json, not any component. That is the whole result of an exhaustive grep for version handling across scripts/checks/. The HISTORY.md half is ADR 0059's first ruling: 'sec 7.3 HISTORY.md at Silver+ - Demote to SHOULD - The requirement was aspirational when written and no adopter has met it, this repository included.' APPLIED at Standard 0.17 (E67): the history half now reads SHOULD. The row is a `gap` rather than `ruled` because what still reads MUST on this line is the `metadata.version` half, which no check enforces and no ADR has ruled." },
  // sec 7.3 #2 (frontmatter version equals the latest HISTORY.md entry) was DEMOTED to SHOULD at
  // Standard 0.17 (E67) in the same change, for the same reason. No longer a MUST, no longer a row.
  // sec 7.3 #3 (frontmatter version / history file / CHANGELOG must not contradict) was DEMOTED to
  // SHOULD at Standard 0.17 (E67), so it is no longer a MUST clause and no longer has a row here. The
  // entry is removed rather than left: a disposition for a clause the extractor cannot find is exactly
  // the STALE mapping this generator refuses to build, and it refused - which is how this was caught.
  "sec 7.4 #1 components-and-the-plugin-must-use-semver": { of: "75dedd", disposition: "partial", reqIds: ["U1"], note: "U1 checks the version of the plugin, in library.json. No rule checks the version of a component." },
  "sec 7.4 #2 propagation-deterministic-must-the-plugin-s-version-bump": { of: "015de7", disposition: "ruled", adr0059: "sec 7.4 version propagation is verifiable", note: "ADR 0059: 'sec 7.4 version propagation is verifiable - Stated, unchecked - release-ready covers it for this repository, but that is a maintainer-only aggregate and not part of the graded spine, so a third-party plugin gets no such check. The clause stands; the gap is named.' NOT YET APPLIED." },
  "sec 7.4 #3 this-is-a-must-not-a-should-so": { of: "62ae77", disposition: "ruled", adr0059: "sec 7.4 version propagation is verifiable", note: "The rationale sentence for the propagation clause above, and it carries the same ADR 0059 ruling: stated, unchecked." },
  "sec 7.5 #1 deprecated-components-must-still-validate-and-function-until": { of: "3ebe0d", disposition: "gap", note: "Every rule treats a deprecated component exactly as an active one, so the clause holds by construction: grepping scripts/checks/ for 'deprecated' outside deprecation.mjs finds only a components-mirror comment about status mirroring and metadata-placement's key list, and no early return that skips one (2026-09-18). Nothing tests it AS a requirement, and nothing would notice a check that started exempting them." },
  "sec 7.5 #2 removal-must-be-a-plugin-major-and-must": { of: "1b7db5", disposition: "gap", note: "G6 requires a deprecated entry to declare `remove-in`. Nothing checks that the removal lands in a MAJOR, or that it reaches the CHANGELOG." },
  "sec 7.7 #1 burndown-warn-then-error-must-for-tightenings-a": { of: "e1ab62", disposition: "this-repository", note: "A requirement on how this Standard grows. scripts/lib/standard-ceiling.mjs implements the warn-first ceiling and tests/unit/standard-ceiling.test.mjs covers it; no reqId can enforce it against a plugin." },
  "sec 7.7 #2 pinned-version-grading-must-every-check-declares-the": { of: "c57b27", disposition: "this-repository", note: "tests/unit/registry-sync.test.mjs asserts every registered check declares a non-empty meta.since (test R-SINCE-1), so a check that forgets it fails CI." },
  "sec 7.7 #4 tightenings-are-pin-driven-too-and-the-ceiling": { of: "a039a9", disposition: "this-repository", note: "One mechanism, scripts/lib/standard-ceiling.mjs, with its own test file." },
  "sec 7.7 #5 a-tightened-subrule-needs-its-own-migration-must": { of: "fab2ff", disposition: "gap", note: "Carried per finding by the `migration` metadata (ADR 0044) rather than by a check; the subrule caps live in the check modules themselves. No test fails when a new subrule has no migration." },
  "sec 7.7 #6 consumer-configuration-cannot-outrank-the-pin-must-the": { of: "88d6f2", disposition: "this-repository", note: "scripts/lib/resolve-config.mjs applies the ceiling after a consumer's profile, overrides and suppressions resolve." },
  "sec 7.7 #8 a-published-conformance-verdict-must-not-let-the": { of: "900038", disposition: "this-repository", note: "The published-verdict clamp in scripts/lib/resolve-config.mjs; surfaced to the reader as clampNotice / trustNotice." },

  // sec 8 - Quality bars
  "sec 8.1 #1 a-description-must-state-what-the-component-does": { of: "94a71a", disposition: "partial", reqIds: ["U5"], note: "U5 is the scorer for this rubric, for skills, which is the scope that sec 8.1 states. It only warns, unless the plugin sets it to `error`. It is a score of English wording. It does not score a description that it cannot read as English, and a description can pass without saying what the skill does." },
  "sec 8.1 #2 anti-patterns-e-g-helps-with-x-must": { of: "539f43", disposition: "partial", reqIds: ["U5"], note: "U5 scores the description, and the clause's own example was measured rather than assumed: a skill whose description is exactly 'Helps with X' scores 0.00 against the 0.7 bar (`node scripts/check.mjs` on a probe plugin, 2026-09-18). But no rule NAMES the anti-pattern, the finding is a warn rather than an error, and a description can hold the phrase and still clear the bar." },
  "sec 8.1 #3 the-scorer-reads-english-and-declines-rather-than": { of: "d721a4", disposition: "this-repository", note: "A requirement on the scorer, satisfied by description-score.mjs's DECLINE path (ADR 0049)." },
  "sec 8.2 #1 names-must-be-unique-within-the-plugin": { of: "017df4", disposition: "ruled", adr0059: "sec 8.2 name collisions", note: "ADR 0059: 'sec 8.2 name collisions - Check - a new cross-type uniqueness check. The one genuinely new check of the seven. A skill and a command sharing a name is by design; two skills sharing one is a collision.' NOT YET APPLIED: no such check exists, and there are still 35 rules." },
  "sec 8.2 #2 tooling-must-flag-collisions-and-should-flag-taxonomy": { of: "11d19f", disposition: "gap", note: "No rule reports a collision: a skill and a subagent with one name pass all 35 rules on that point (reproduced 2026-12-26). It needs the check that ADR 0059 ruled for the clause above." },
  "sec 8.3 #1 chains-and-hooks-with-g3-switched-on-the": { of: "13ab42", disposition: "partial", reqIds: ["G3"], note: "G3 verifies that an eval set under evals/ declares each chain edge and each hook event, plus the stale-edge signal. It does not look whether the set holds a case. Nothing EXECUTES a case, in this repository or in any other plugin, so the 'CI executes them' half of the G3 row in sec 2.6 is unchecked. Open question [HC-07 (G3's clause promises CI execution the check never looks for)](../internal/backlog/enhancements.md), unruled: whether the clause weakens or the check strengthens is the maintainer's call." },
  "sec 8.4 #1 every-published-documentation-page-under-docs-excluding-docs": { of: "5796d0", disposition: "partial", reqIds: ["G7"], note: "G7 (docs-frontmatter) checks the fields on every .md page under docs/ outside docs/internal/. It does not check whether the description follows the sec 8.1 shape, the form of `doc-role`, or a page that is not a .md file." },

  // sec 9 - Security
  "sec 9 #1 a-component-must-request-the-narrowest-tool-set": { of: "b6d589", disposition: "gap", note: "No check reads a component's tool set." },
  "sec 9 #2 subagents-and-hooks-must-document-why-each-granted": { of: "a9bb22", disposition: "gap", note: "No check reads a capability rationale." },
  "sec 9 #3 a-hook-that-can-block-e-g-a": { of: "8722e8", disposition: "gap", note: "The same gap as sec 3.5 #2; nothing reads a hook's behaviour." },
  "sec 9 #4 secrets-must-not-appear-in-frontmatter-samples-or": { of: "f40da3", disposition: "partial", reqIds: ["U11"], note: "U11 looks for a secret in the `env`, the `bearer_token` and the URL of a server in .mcp.json. It goes by the name of an `env` key or URL parameter and by the form of the value, so a token with dots in it passes. Nothing scans frontmatter, samples or any other committed file, which the 2026-09-04 audit recorded as F-023." },

  // sec 10 - Anatomy and documentation
  "sec 10.3 #1 every-level-of-the-plugin-has-an-agent": { of: "e7007b", disposition: "partial", reqIds: ["G4", "S3", "S8"], note: "G4 keeps INDEX.md generated rather than authored, and S3/S8 keep the components index equal to disk. Nothing tests the 'exactly one canonical place' rule in general." },
  "sec 10.3 #2 tooling-must-flag-drift-e-g-an-index": { of: "ba2414", disposition: "partial", reqIds: ["G4", "S3", "S8"], note: "G4 reports an INDEX.md that differs from what the generator writes, which is the clause's own example. S3 and S8 report a component list or a status that differs from the disk. All three are off until a plugin switches them on, and nothing reports drift in the other human views." },
  "sec 10.4 #1 adrs-are-internal-audience-but-must-be-committed": { of: "bbd4cb", disposition: "gap", note: "G10 (docs-presence) reads the files on disk, and not whether git has them." },
  "sec 10.4 #2 gitignored-ephemeral-working-scratch-design-drafts-session-logs": { of: "93acee", disposition: "gap", note: "No check verifies that scratch material is gitignored." },
  "sec 10.6 #1 they-are-distinct-artifacts-and-must-not-be": { of: "f0e5e4", disposition: "partial", reqIds: ["G5"], note: "G5 reports a RELEASE-NOTES.md with the same text as CHANGELOG.md. Two files that differ in a word pass." },

  // sec 12 - Distribution and marketplaces
  "sec 12 #1 a-plugin-must-not-embed-a-marketplace-that": { of: "6e68cc", disposition: "gap", note: "U17 checks the SHAPE of a marketplace.json. Nothing checks whether its entries list the plugin that ships it: a case-insensitive grep of scripts/ for self-list, 'lists itself' and 'embed a marketplace' returns no hit outside this generator's own notes (2026-09-18). ADR 0051 rules that a catalogue-level finding is never a numbered requirement on an individual plugin, which is why this is stated rather than checked, but no ADR has ruled this clause itself." },
  "sec 12 #2 one-manifest-one-kind-a-claude-plugin-marketplace": { of: "926089", disposition: "checked", reqIds: ["U17"], note: "U17 (catalogue-manifest-shape) covers all four: readable, parses, carries a plugins array, and does not mix kinds." },
  "sec 12 #3 the-separation-rule-applies-to-both-formats-a": { of: "9a4b82", disposition: "gap", note: "The same gap as sec 12 #1, restated for the Codex format." },
  "sec 12 #4 tooling-must-warn-when-it-detects-a-plugin": { of: "e5c095", disposition: "gap", note: "No rule and no other tool of this repository warns: a plugin whose marketplace.json lists the plugin itself passes all 35 rules on that point (reproduced 2026-12-26)." },
});

// --- join, validate, render ---------------------------------------------------------------------

const ORDER = ["checked", "partial", "this-repository", "ruled", "gap", "grader-facing"];

/** The dispositions whose note is a reason why no rule checks the clause. */
export const STATED_REASON = Object.freeze(["this-repository", "ruled", "gap", "grader-facing"]);

/** The rule set a row belongs to, from the registry: "core", "house", "core and house", or "-" when no rule checks it. */
export const ruleSetOf = (reqIds) => [...new Set(reqIds.map((r) => ruleKind(r)))].sort().join(" and ") || "-";

// ADR 0059's seven dispositions, its "Clause" column, without the old level name in the first one. Every `ruled` row names the one it
// carries, and the guard fails unless ALL SEVEN are carried. This is the acceptance test the task
// asks for: a generated table that disagrees with ADR 0059 is a defect in the generator. It caught
// one - sec 5.1's path/version clause has "Tooling MUST" as its subject, and a classification by the first
// word, which this file no longer has, had swallowed it.
export const ADR_0059_CLAUSES = Object.freeze([
  "sec 7.3 `HISTORY.md` requirement",
  "sec 5.1 entry `path` and `version` agree with disk",
  "sec 3.10 `AGENTS.md` links resolve",
  "sec 3.10 `AGENTS.md` counts agree",
  "sec 7.2 a drifted sample is an error",
  "sec 7.4 version propagation is verifiable",
  "sec 8.2 name collisions",
]);

export function buildRows(root) {
  const { clauses, excluded, rawTokens } = extractMusts(path.join(root, "STANDARD.md"));
  const problems = [];
  const rows = [];
  const seen = new Set();

  for (const c of clauses) {
    const d = DISPOSITIONS[c.key];
    if (!d) { problems.push(`UNMAPPED MUST - no disposition for: ${c.key}\n      ${c.text.slice(0, 160)}`); continue; }
    seen.add(c.key);
    if (d.of !== digest(c.raw)) problems.push(`CHANGED MUST - read the sentence and its disposition again, then set of: "${digest(c.raw)}" in ${c.key}\n      ${c.text}`);
    for (const r of d.reqIds ?? []) {
      if (!REQ_IDS.has(r)) problems.push(`disposition names reqId "${r}", which is not in the live registry: ${c.key}`);
    }
    if (!ORDER.includes(d.disposition)) problems.push(`unknown disposition "${d.disposition}": ${c.key}`);
    if (!d.note) problems.push(`disposition carries no note: ${c.key}`);
    const row = { ...c, ...d, reqIds: d.reqIds ?? [], ruleSet: ruleSetOf(d.reqIds ?? []) };
    // AC-4.10: a MUST leads to a core rule, to a house rule, or to a stated reason why no rule checks it.
    if (row.ruleSet === "-" && !STATED_REASON.includes(row.disposition)) problems.push(`"${row.disposition}" names no rule: ${c.key}`);
    rows.push(row);
  }

  for (const key of Object.keys(DISPOSITIONS)) {
    if (!seen.has(key)) problems.push(`STALE mapping - no clause in STANDARD.md matches: ${key}`);
  }

  // Agreement with ADR 0059, both directions.
  const carried = new Set();
  for (const r of rows) {
    if (r.disposition === "ruled" && !r.adr0059) problems.push(`a "ruled" row names no ADR 0059 clause: ${r.key}`);
    if (r.adr0059) {
      if (!ADR_0059_CLAUSES.includes(r.adr0059)) problems.push(`row names an ADR 0059 clause that is not one of the seven ("${r.adr0059}"): ${r.key}`);
      else carried.add(r.adr0059);
    }
  }
  for (const c of ADR_0059_CLAUSES) {
    if (!carried.has(c)) problems.push(`ADR 0059 ruled "${c}" and no row in this table carries it`);
  }

  const claimed = clauses.reduce((s, c) => s + c.tokens, 0);
  if (claimed + excluded.total !== rawTokens) {
    problems.push(`token reconciliation failed: ${claimed} claimed + ${excluded.total} excluded != ${rawTokens} MUST tokens in STANDARD.md`);
  }
  for (const reason of Object.keys(excluded.byReason)) {
    if (reason.startsWith("SPLITTER BUG")) problems.push(`${reason}: ${excluded.byReason[reason]} token(s)`);
  }
  return { rows, excluded, rawTokens, claimed, problems };
}

const esc = (s) => String(s).replace(/\\/g, "\\\\").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");

export function render(root) {
  const { rows, excluded, rawTokens, claimed, problems } = buildRows(root);
  if (problems.length) {
    const e = new Error(`standard-coverage: ${problems.length} problem(s)\n  - ${problems.join("\n  - ")}`);
    e.problems = problems;
    throw e;
  }
  const standardVersion = (readFileSync(path.join(root, "STANDARD.md"), "utf8").match(/Standard version ([0-9.]+)/) || [, "?"])[1];
  const count = (d) => rows.filter((r) => r.disposition === d).length;

  const out = [];
  out.push("---");
  out.push('title: "Standard-to-check coverage"');
  out.push('description: "Every RFC-2119 MUST in STANDARD.md with the core rule or house rule that checks it, or the stated reason why no rule does - generated, never hand-written."');
  out.push("audience: engineer");
  out.push("level: advanced");
  out.push("---");
  out.push("");
  out.push("# Reference: Standard-to-check coverage");
  out.push("");
  out.push("**Generated by `scripts/gen-standard-coverage.mjs`. Do not edit this page.** A drift guard in `npm test` fails when this file, `STANDARD.md` and the check registry disagree, which is what stops the mapping going stale (ADR 0059, every MUST maps to a check, a SHOULD or a stated gap).");
  out.push("");
  out.push(`Standard version **${standardVersion}**. **${rawTokens}** \`MUST\` / \`MUST NOT\` tokens in \`STANDARD.md\`, of which **${claimed}** become the **${rows.length}** clause rows below and **${excluded.total}** are excluded for a stated reason. The two numbers reconcile exactly, on every run: a clause the parser loses would otherwise be a \`MUST\` this page silently declares covered, which is the failure ADR 0059 names as the risk of its own fix.`);
  out.push("");
  out.push("**Each `MUST` maps to a core rule, to a house rule, or to a stated reason why no rule checks it.** The column `Rule set` says which kind of rule it is. A core rule runs for every plugin. A house rule binds only a plugin that switches it on, and sec 2 of the Standard says what that means for the sentence. [The rules](rules.md) lists both kinds. A `-` means that no rule checks the sentence, and the note says why.");
  out.push("");
  out.push("**What this page does not show.** It counts the word `MUST`. A field that the tables of the Standard call `REQUIRED`, and a row in the tables of rules in sec 2.5 and 2.6, has no row of its own here.");
  out.push("");
  out.push("## What a disposition means");
  out.push("");
  out.push("| Disposition | Count | Meaning |");
  out.push("| --- | --- | --- |");
  out.push(`| \`checked\` | ${count("checked")} | A named rule enforces the clause. |`);
  out.push(`| \`partial\` | ${count("partial")} | A named rule enforces PART of it. The note says what is not checked. |`);
  out.push(`| \`this-repository\` | ${count("this-repository")} | No rule enforces it. A named guard in this repository does, and no other plugin gets that check. |`);
  out.push(`| \`ruled\` | ${count("ruled")} | [ADR 0059 (every MUST maps to a check, a SHOULD or a stated gap)](../internal/decisions/0059-every-must-maps-to-a-check-a-should-or-a-stated-gap.md) ruled its disposition. The ruling is quoted in the note and is **not yet applied**, so the clause still reads \`MUST\`. |`);
  out.push(`| \`gap\` | ${count("gap")} | No rule enforces it. **A gap is not a defect list.** It is the list of clauses that need a ruling, or that wait for a check that is ruled. |`);
  out.push(`| \`grader-facing\` | ${count("grader-facing")} | The clause's own subject is the tooling and not a plugin, so no rule can check it. |`);
  out.push("");
  out.push("## Agreement with ADR 0059");
  out.push("");
  out.push("ADR 0059 ruled seven clauses. Each is carried by a row below, and generation FAILS if any is not, so this page cannot quietly drift away from the decision it implements. **One of the seven has been applied to `STANDARD.md`:** the sec 7.3 `HISTORY.md` demotion, at Standard 0.17. Its row reads `gap`, because the MUST left on that line is the `metadata.version` half, which nothing checks and no ADR has ruled. The other six still read `MUST` in the Standard, which is why each appears as `ruled` rather than as `checked` or as a `SHOULD`.");
  out.push("");
  out.push("| ADR 0059 clause | Carried by |");
  out.push("| --- | --- |");
  for (const c of ADR_0059_CLAUSES) {
    const carriers = rows.filter((r) => r.adr0059 === c).map((r) => `sec ${r.section} line ${r.line}`);
    out.push(`| ${esc(c)} | ${carriers.join("; ")} |`);
  }
  out.push("");
  out.push("## Excluded tokens");
  out.push("");
  out.push("| Reason | Tokens |");
  out.push("| --- | --- |");
  for (const [reason, n] of Object.entries(excluded.byReason).sort()) out.push(`| ${esc(reason)} | ${n} |`);
  out.push("");
  out.push("## Every MUST");
  out.push("");
  out.push("Ordered by section. `Line` is the line in `STANDARD.md` at the time of generation.");
  out.push("");
  out.push("| Clause | Line | Disposition | Rule set | Rules | Note |");
  out.push("| --- | --- | --- | --- | --- | --- |");
  for (const r of rows) {
    out.push(`| sec ${esc(r.section)} - ${esc(r.text.length > 200 ? r.text.slice(0, 197) + "..." : r.text)} | ${r.line} | \`${r.disposition}\` | ${r.ruleSet} | ${r.reqIds.length ? r.reqIds.map((x) => `\`${x}\` (${RULE_TEXT[x].name})`).join(", ") : "-"} | ${esc(r.note)} |`);
  }
  out.push("");
  return out.join("\n") + "\n";
}

export function readCommitted(root) {
  const p = path.join(root, PAGE);
  return existsSync(p) ? readFileSync(p, "utf8") : null;
}

if (process.argv[1]?.endsWith("gen-standard-coverage.mjs")) {
  const rawRoot = process.argv.find((a, i) => i >= 2 && !a.startsWith("--"));
  const root = rawRoot ? normalizeArgPath(rawRoot) : process.cwd();
  let page;
  try {
    page = render(root);
  } catch (e) {
    process.stderr.write(`${e.message}\n`);
    process.exit(1);
  }
  if (process.argv.includes("--write")) {
    writeFileSync(path.join(root, PAGE), page);
    process.stdout.write(`wrote ${PAGE}\n`);
  } else {
    const committed = readCommitted(root);
    const norm = (s) => String(s).replace(/\r\n/g, "\n");
    if (committed == null) { process.stderr.write(`${PAGE} is missing; regenerate with --write\n`); process.exit(1); }
    if (norm(committed) !== norm(page)) {
      process.stderr.write(`${PAGE} is out of date with STANDARD.md + the check registry; regenerate with:\n  node scripts/gen-standard-coverage.mjs . --write\n`);
      process.exit(1);
    }
    process.stdout.write(`gen-standard-coverage: OK (${PAGE} matches STANDARD.md + the registry)\n`);
  }
}
