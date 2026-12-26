// what-it-is:   the gate config loader (F3)
// what-it-does: reads the optional askit.config.json at the plugin root, validates it, and returns a frozen
//               { mode, profile, rules, suppressions } with every default filled in, plus any config
//               validation findings (a bad config is surfaced as findings, never thrown)
// why:          per-rule severity/enable, profiles, suppressions, and a published-verdict mode make the
//               deterministic gate a framework for a team's own house rules (linter-vs-judge note); reading
//               once and freezing keeps the gate model-free and the no-config path byte-identical to before
// used-by:      scripts/check.mjs, scripts/evaluate.mjs, scripts/tier-report.mjs (via resolve-config.mjs)
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { readJsonSafe } from "./fs-utils.mjs";
import { finding, SEVERITY } from "./findings.mjs";
import { canonicalProfile, DEFAULT_PROFILE, isProfileName, profileNames } from "./profiles.mjs";
import { REQ_IDS } from "./registry.mjs";
import { globToRegExp } from "./suppressions.mjs";
import { declaresNoTier } from "./tier.mjs";

export const CONFIG_FILENAME = "askit.config.json";
const SEVERITIES = new Set(["error", "warn", "off"]);
export const MODES = new Set(["local", "published-verdict"]);

/**
 * Every finding this module emits is an OPERATOR finding: it is about `askit.config.json`, the
 * grader's own rubric file, and not about the plugin under test. See `isOperatorFinding` in
 * findings.mjs for what the flag does and the defect it closes (F-011).
 *
 * ALL of them are stamped, warnings included. Half-labelling would leave
 * `unknown profile 'nope'` reading as a warning about the plugin, which is the same falsehood one
 * severity quieter.
 */
const operatorFinding = (severity, message) => ({
  ...finding("config", severity, message, { file: CONFIG_FILENAME, reqId: null }),
  operator: true,
});

/**
 * CONFIG PROVENANCE (ADR 0044, W1a). Every resolved setting carries who chose it, because the
 * published-verdict trust step has to distinguish a rubric the GRADER selected from one the SUBJECT
 * wrote about itself, and by the time the resolver ran those were indistinguishable: check.mjs and
 * evaluate.mjs each merged CLI options into one flat object.
 *
 *   grader   - supplied by the caller as an option (`--mode`, `--profile`, and any future flag). In the
 *              marketplace scope the caller's options are grader-owned for every member.
 *   subject  - read from the target's own askit.config.json, including its `profile` key. Under
 *              ADR 0034 each marketplace member's config is rooted at that member's own directory, so
 *              it is that member's subject-owned config: grading a catalogue does not make the grader
 *              the owner of a member's file.
 *   default  - nobody chose it. Deliberately a third category rather than an owner: a default is not an
 *              attempt by the subject to weaken a rule, so the trust step measures the subject's own
 *              settings AGAINST it instead of overruling it. That matters since ADR 0067, because the
 *              default lowers a finding: it is the core rules, where U4 is a warning. (ADR 0044 could assume
 *              that a default lowers nothing.) The
 *              malformed-config fallback has this origin too, and so does a value the subject wrote that
 *              failed validation - we did not honour it, so the subject does not own the value in force.
 */
export const ORIGIN = Object.freeze({ GRADER: "grader", SUBJECT: "subject", DEFAULT: "default" });

// What askit.config.json supplies when it is absent: the core rules, for every target (ADR 0067). Local mode applies every override as written (the clamp is inert). Frozen so a caller cannot mutate the
// shared default.
export const DEFAULT_CONFIG = Object.freeze({
  mode: Object.freeze({ value: "local", origin: ORIGIN.DEFAULT }),
  profile: Object.freeze({ value: DEFAULT_PROFILE, origin: ORIGIN.DEFAULT }),
  rules: Object.freeze({}),
  suppressions: Object.freeze([]),
});

/** A rejected value for a message. JSON can hold an object that no template string can print: {"toString": 1}. */
const shown = (v) => (typeof v === "string" ? v : JSON.stringify(v));
const printable = (v) => { try { return typeof `${v}` === "string"; } catch { return false; } };
/**
 * Whether the matcher survives this limit. It reads a list like text, so ["INDEX.md"] works and ["docs/**"] throws. An
 * object is no limit it can read, and its "length" may be any number. A very long pattern fails only when it is used.
 */
function matchable(file) {
  if (!file) return true;
  if (typeof file !== "string" && !Array.isArray(file)) return false;
  try { globToRegExp(file).test(""); return true; } catch { return false; }
}

/** A rule value may be a bare string ("warn") or an object ({ severity: "warn" }); extract the severity. */
function severityOf(v) {
  if (typeof v === "string") return v;
  if (v && typeof v === "object") return v.severity;
  return undefined;
}

// The keys askit.config.json may have. "$schema" is an editor convention, and it configures nothing.
const KNOWN_KEYS = new Set(["mode", "profile", "rules", "suppressions", "$schema"]);
const SUPPRESSION_KEYS = new Set(["reqId", "file", "message", "reason"]);

function normalize(data, { findings, rejected, unannounced }) {
  const push = (msg) => findings.push(operatorFinding(SEVERITY.WARN, msg));
  // A setting the tool cannot honour. It is recorded twice on purpose: as a warning that says what happens
  // instead, for a caller that carries on with the config it gets, and in `rejected`, which resolveRunConfig()
  // turns into "could not run".
  const reject = (what, consequence) => {
    push(`${what}; ${consequence}`);
    rejected.push(what);
  };
  // A setting v1.24.0 could not honour either, and said nothing about when a tier was declared.
  const rejectNew = (what) => {
    rejected.push(what);
    unannounced.push(what);
  };

  // A rejected value keeps the DEFAULT's origin, not the subject's: the subject wrote something, but it
  // is not the value in force, and stamping it `subject` would let a malformed config claim ownership of
  // a setting it never successfully chose.
  let mode = DEFAULT_CONFIG.mode;
  if (data.mode !== undefined) {
    if (MODES.has(data.mode)) mode = { value: data.mode, origin: ORIGIN.SUBJECT };
    else reject(`unknown mode '${shown(data.mode)}'`, `using 'local' (one of: ${[...MODES].join(", ")})`);
  }

  let profile = DEFAULT_CONFIG.profile;
  if (data.profile !== undefined) {
    if (isProfileName(data.profile)) profile = { value: canonicalProfile(data.profile), origin: ORIGIN.SUBJECT };
    else reject(`unknown profile '${shown(data.profile)}'`, `using the default profile (one of: ${profileNames().join(", ")})`);
  }

  const rules = {};
  // An empty list used to pass as "no rules", without a word.
  if (Array.isArray(data.rules) && data.rules.length === 0) rejectNew("config.rules is a list, and it must be an object of reqId -> severity");
  else if (Array.isArray(data.rules)) reject("config.rules is a list, and it must be an object of reqId -> severity", "ignored");
  else if (data.rules && typeof data.rules === "object") {
    for (const [key, raw] of Object.entries(data.rules)) {
      if (!REQ_IDS.has(key)) { reject(`unknown rule id '${key}' in config.rules`, "ignored"); continue; }
      const sev = severityOf(raw);
      if (!SEVERITIES.has(sev)) { reject(`rule '${key}': '${shown(sev)}' is not error/warn/off`, "ignored"); continue; }
      // { "severity": "off", "file": "docs/**" } reads like a rule switched off in one folder. It would be off everywhere.
      const extra = raw && typeof raw === "object" ? Object.keys(raw).filter((k) => k !== "severity") : [];
      if (extra.length) rejectNew(`rule '${key}' has a key it cannot use: ${extra.map((k) => `'${k}'`).join(", ")} (to waive a finding in one place, use suppressions)`);
      rules[key] = Object.freeze({ value: sev, origin: ORIGIN.SUBJECT });
    }
  } else if (data.rules !== undefined) {
    reject("config.rules must be an object of reqId -> severity", "ignored");
  }

  const suppressions = [];
  if (Array.isArray(data.suppressions)) {
    data.suppressions.forEach((s, i) => {
      if (!s || typeof s !== "object" || typeof s.reqId !== "string") {
        reject(`suppression #${i}: a string reqId is required`, "ignored");
        return;
      }
      // A waiver for a rule that does not exist waives nothing, and its author believes that it does.
      if (!REQ_IDS.has(s.reqId)) rejectNew(`suppression #${i} names an unknown rule id '${s.reqId}'`);
      // The matcher reads an empty or missing limit as "no limit", so a limit it cannot read would waive MORE
      // than the author wrote.
      for (const key of ["file", "message"]) {
        if (s[key] !== undefined && (typeof s[key] !== "string" || s[key] === "")) rejectNew(`suppression #${i} (${s.reqId}) has a '${key}' that is not text`);
      }
      if (typeof s.file === "string" && !matchable(s.file)) rejectNew(`suppression #${i} (${s.reqId}) has a 'file' that is too long to use as a pattern`);
      for (const key of Object.keys(s)) {
        if (!SUPPRESSION_KEYS.has(key)) rejectNew(`suppression #${i} (${s.reqId}) has an unknown key '${key}' (one of: ${[...SUPPRESSION_KEYS].join(", ")})`);
      }
      if (typeof s.reason !== "string" || s.reason.trim() === "") {
        push(`suppression #${i} (${s.reqId}) has no reason; record why a finding is waived`);
      }
      // Such an entry waived nothing before either: it crashed the check.
      if (!printable(s.message) || !matchable(s.file)) return;
      // The origin is stamped ON THE ENTRY, at load time, because matchSuppression returns this very
      // object (suppressions.mjs) and nothing downstream can recover who owned it once matching has
      // happened. There is no second place to look it up from.
      // Reports print the reason, and SARIF allows only text there.
      const reason = typeof s.reason === "string" ? s.reason : undefined;
      suppressions.push(Object.freeze({ reqId: s.reqId, file: s.file, message: s.message, reason, origin: ORIGIN.SUBJECT }));
    });
  } else if (data.suppressions !== undefined) {
    reject("config.suppressions must be an array", "ignored");
  }

  for (const key of Object.keys(data)) {
    if (!KNOWN_KEYS.has(key)) rejectNew(`unknown setting '${key}' (one of: ${[...KNOWN_KEYS].filter((k) => k !== "$schema").join(", ")})`);
  }

  return Object.freeze({ mode: Object.freeze(mode), profile: Object.freeze(profile), rules: Object.freeze(rules), suppressions: Object.freeze(suppressions) });
}

/**
 * The keys written twice in one object of a JSON text that has already parsed. JSON.parse keeps the last one
 * and says nothing, so a second `"rules": {}` left behind by a merge would switch off every rule in the first.
 */
function repeatedKeys(text) {
  const open = [];
  const repeated = [];
  for (const [token, colon] of text.matchAll(/"(?:[^"\\]|\\.)*"(\s*:)?|[{}[\]]/g)) {
    if (token === "{" || token === "[") open.push(new Set());
    else if (token === "}" || token === "]") open.pop();
    else if (colon) {
      const key = JSON.parse(token.slice(0, -colon.length));
      if (open.at(-1).has(key)) repeated.push(key);
      open.at(-1).add(key);
    }
  }
  return repeated;
}

/**
 * Load and validate the optional askit.config.json. Always returns a usable, frozen config (defaults when
 * absent or fatally malformed) plus the validation findings, and `rejected`: one phrase for each setting that
 * was written and could not be honoured. `unannounced` is the part of `rejected` that v1.24.0 did not mention to
 * a plugin with a tier. Never throws.
 * @returns {{ config: object, findings: Array<object>, rejected: Array<string>, unannounced: Array<string> }}
 */
export function loadConfig(root) {
  const p = path.join(root, CONFIG_FILENAME);
  const { data, parseError } = readJsonSafe(p);
  const findings = [];
  if (parseError) {
    findings.push(operatorFinding(SEVERITY.ERROR, `${CONFIG_FILENAME} is present but not valid JSON: ${parseError}. Falling back to defaults.`));
    return { config: DEFAULT_CONFIG, findings, rejected: [], unannounced: [] };
  }
  // An absent file is the no-op default. A file that CONTAINS null reads the same way from readJsonSafe, and is not.
  if (data === null) {
    const rejected = existsSync(p) ? [`${CONFIG_FILENAME} contains null, and it must be a JSON object`] : [];
    return { config: DEFAULT_CONFIG, findings, rejected, unannounced: rejected };
  }
  if (typeof data !== "object" || Array.isArray(data)) {
    findings.push(operatorFinding(SEVERITY.ERROR, `${CONFIG_FILENAME} must be a JSON object. Falling back to defaults.`));
    return { config: DEFAULT_CONFIG, findings, rejected: [], unannounced: [] };
  }
  const rejected = repeatedKeys(readFileSync(p, "utf8")).map((key) => `'${key}' is written twice, and only the last one would count`);
  const unannounced = [...rejected];
  return { config: normalize(data, { findings, rejected, unannounced }), findings, rejected, unannounced };
}

export { declaresNoTier };

/**
 * The ONE way a run gets its configuration: the target's own file, then what the caller asked for. check.mjs,
 * both scopes of evaluate.mjs, tier-report.mjs and gen-tier-badge.mjs all call this, so they cannot pick
 * different rules for the same plugin (ADR 0044 and ADR 0067). A caller that assembles the steps itself is the
 * defect this function exists to prevent.
 *
 * A REJECTED SETTING STOPS THE RUN (ADR 0067 section 4). A plugin switches house rules on by naming them, so
 * carrying on without a mistyped setting would drop a check it asked for and still print "Pass". The warnings
 * those settings already produced are replaced, so one mistake is not reported twice.
 *
 * ONE KIND ONLY WARNS, for one major version: a setting that v1.24.0 ignored without a word, in a plugin whose
 * library.json still has a `tier`. Its author has never been told, and the first message about a mistake
 * should not be a failed run. The next major version drops `unannounced` and stops there too.
 * @returns {{ config: object, findings: Array<object> }}
 */
export function resolveRunConfig(root, library, options = {}) {
  const { config, findings, rejected, unannounced } = loadConfig(root);
  const warnOnly = declaresNoTier(library) ? [] : unannounced;
  const stops = rejected.filter((what) => !warnOnly.includes(what));
  return {
    config: withGraderOptions(config, options),
    findings: [
      ...findings.filter((f) => !stops.some((what) => f.message.startsWith(`${what};`))),
      ...stops.map((what) => operatorFinding(SEVERITY.ERROR, `${what}. Correct or remove it: a setting the tool cannot honour may be a check you asked for`)),
      ...warnOnly.map((what) => operatorFinding(SEVERITY.WARN, `${what}. Correct or remove it: the next major version stops the run here`)),
    ],
  };
}

/**
 * Merge caller-supplied options over a loaded config, stamping them GRADER-owned.
 *
 * This exists as one function rather than one expression per entry point because ownership parity is a
 * requirement of ADR 0044, not an expectation. Five paths build config independently - check.mjs (which
 * the marketplace per-member path routes through), evaluate.mjs plugin scope, evaluate.mjs component
 * scope, and tier-report.mjs - and an implementation that threads origin through one of them passes a
 * gate test while publishing a different verdict from `evaluate`. The four copies of
 * `{ ...config, ...(mode ? {mode} : {}) }` this replaces were already the shape that erased origin.
 *
 * Only a value the caller actually supplied becomes grader-owned; an absent option leaves the loaded
 * setting exactly as it was, so a subject's own `profile` is not silently reattributed to the grader.
 */
export function withGraderOptions(config, { mode, profile } = {}) {
  return Object.freeze({
    ...config,
    ...(mode ? { mode: Object.freeze({ value: mode, origin: ORIGIN.GRADER }) } : {}),
    ...(profile ? { profile: Object.freeze({ value: canonicalProfile(profile), origin: ORIGIN.GRADER }) } : {}),
  });
}

/**
 * Build an origin-bearing config from plain values, stamping one origin across everything supplied.
 * The inverse of publicConfig(), and the constructor a programmatic caller needs.
 *
 * It exists so the origin-bearing shape is written down ONCE. Before this, three test files each encoded
 * `{ mode: "local", profile: "askit-library", rules: {}, suppressions: [] }` inline, which is precisely
 * how a shape change becomes a scavenger hunt - and ADR 0044 makes ownership parity a requirement rather
 * than something four hand-written copies happen to agree on.
 *
 * @param {{mode?: string, profile?: string, rules?: Record<string,string>, suppressions?: Array<object>}} plain
 * @param {"grader"|"subject"|"default"} origin who chose these settings
 */
export function configFrom(plain = {}, origin = ORIGIN.SUBJECT) {
  const { mode, profile, rules = {}, suppressions = [] } = plain;
  return Object.freeze({
    mode: Object.freeze(mode === undefined ? DEFAULT_CONFIG.mode : { value: mode, origin }),
    profile: Object.freeze(profile === undefined ? DEFAULT_CONFIG.profile : { value: canonicalProfile(profile), origin }),
    rules: Object.freeze(Object.fromEntries(Object.entries(rules).map(([k, v]) => [k, Object.freeze({ value: v, origin })]))),
    suppressions: Object.freeze(suppressions.map((s) => Object.freeze({ ...s, origin: s.origin ?? origin }))),
  });
}

/**
 * The origin-free projection: exactly the `{ mode, profile, rules, suppressions }` shape that
 * `check.mjs --json` has always published.
 *
 * Provenance is an INTERNAL resolution input, not a new external contract. Publishing the origin-bearing
 * shape instead would silently change the type of `config.rules.<reqId>` from a string to an object for
 * every automation reading the gate's JSON, which W1a is explicitly not permitted to do: it is plumbing,
 * and plumbing that changes a published shape is not plumbing.
 */
export function publicConfig(config) {
  return {
    mode: config.mode.value,
    profile: config.profile.value,
    rules: Object.fromEntries(Object.entries(config.rules).map(([k, v]) => [k, v.value])),
    suppressions: config.suppressions.map(({ origin, ...rest }) => rest),
  };
}
