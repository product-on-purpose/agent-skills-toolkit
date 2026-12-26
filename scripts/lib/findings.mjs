// what-it-is:   the findings library
// what-it-does: provides finding() and the SEVERITY enum that every check uses to report an error or warning
// why:          one finding shape keeps the gate aggregation and tier bucketing uniform across all checks
// used-by:      imported by every check module and by the aggregate gate
export const SEVERITY = Object.freeze({ ERROR: "error", WARN: "warn" });

// Provenance classifies WHY a check exists, so the report can split portable, defensible failures
// (objective + vendor-cited) from askit-house conventions (F3, ADR 0028). `objective` = a defect true
// regardless of any standard (a dead link, manifest drift, malformed JSON); `vendor-cited` = backed by
// an external authority (Claude Code / Codex / agentskills.io) cited in the check's docblock; `house` =
// an askit-Standard convention with no external mandate. A consumer may freely tune `house` rules; the
// published-verdict clamp protects `objective`/`vendor-cited` truth.
export const PROVENANCE = Object.freeze({ OBJECTIVE: "objective", VENDOR: "vendor-cited", HOUSE: "house" });

/**
 * Build a normalized Finding. `migration`, when present, declares a warn-first Standard-version
 * migration this specific finding is riding out: `{ capAt, until, reason }`, where `capAt` is the
 * highest severity resolve-config.mjs's migration cap will ever let this finding reach (a ceiling,
 * never a floor - see resolveFindings), `until` names the Standard version the cap graduates at, and
 * `reason` is a short human sentence a consumer sees when their own override was overruled by it.
 * Only a check that itself needs this (e.g. S4's string-shaped chain declarations, ADR 0041) sets it;
 * every other finding carries `migration: null` and is untouched by the cap.
 *
 * `line`, when present, is a 1-based line number within `file` where the finding was raised. It is
 * OPTIONAL and defaults to null: no check is required to supply one, and most cannot without new
 * scanning work they do not otherwise do. A consumer (e.g. scripts/lib/sarif-render.mjs) that wants a
 * SARIF `region.startLine` or a GitHub Actions `line=` annotation must treat a null `line` as "no line
 * known" and fall back to a file-level location - never invent line 1, which would fabricate evidence.
 *
 * `key`, when present, is an opaque string a check uses to tell two of its OWN findings apart when its
 * message text cannot (F-014): scripts/lib/sarif-render.mjs's fingerprintFinding() uses it in place of
 * the (normalised) message as the fingerprint discriminator. It is OPTIONAL and defaults to null; no
 * check sets it yet - add it to a check only once a real collision is found, not speculatively.
 * @returns {{check:string,severity:"error"|"warn",message:string,file:string|null,reqId:string|null,migration:{capAt:string,until:string,reason:string}|null,line:number|null,key:string|null}}
 */
/**
 * OPERATOR, NOT CONFORMANCE (F-011, the grader config drags the tier down).
 *
 * An operator finding is about the GRADER'S OWN configuration - `askit.config.json`, the file that
 * selects the rubric - and says nothing about the plugin being graded. Nothing else in the codebase
 * sets the flag; `scripts/lib/config.mjs` is its only producer.
 *
 * The predicate lives here, next to the finding shape, because three surfaces have to agree on it and
 * disagreement is the defect: the tier report (scripts/tier-report.mjs), the gate exit and counts, and
 * the terminal/annotation output (scripts/check.mjs). A finding with a null `reqId` buckets as
 * `universal` under tierForReq, so before the flag existed a trailing comma in an operator's config
 * took a conforming Bronze plugin to "Tier: None" with exit 1 - a confident conformance verdict about
 * a file the plugin does not own.
 *
 * The flag is ADDITIVE and changes no severity: it moves where a finding is counted, printed and
 * exited on, never what it says or how loud it is. `resolveFindings` spreads `...f`, so it survives
 * resolution and reaches every consumer, including `--json`.
 */
export const isOperatorFinding = (f) => f?.operator === true;

export function finding(check, severity, message, opts = {}) {
  if (severity !== SEVERITY.ERROR && severity !== SEVERITY.WARN) {
    throw new Error(`invalid severity: ${severity}`);
  }
  return {
    check,
    severity,
    message,
    file: opts.file ?? null,
    reqId: opts.reqId ?? null,
    migration: opts.migration ?? null,
    line: opts.line ?? null,
    key: opts.key ?? null,
  };
}

/**
 * The operator block: the findings about the grader's own askit.config.json, printed FIRST and in their
 * own vocabulary rather than as `[severity/provenance]` conformance lines.
 *
 * It leads the output because it is the reader's frame for everything under it: if the rubric did not
 * load, the grade below was computed against a rubric nobody selected, and a reader who learns that at
 * the bottom has already misread the top. The "does not affect" sentence is a claim runGate enforces -
 * operator findings are partitioned out of errorCount and warnCount - not a reassurance.
 * Exported for unit testing.
 */
export function formatOperatorBlock(findings) {
  const all = findings.filter(
    (f) => isOperatorFinding(f) && !f.suppressed && (f.effectiveSeverity ?? f.severity) !== "off"
  );
  // The other kind of operator problem is about the TARGET the command was given, not about the rubric
  // (nothingToCheckFinding() in lib/run-result.mjs), so the paragraph below would misdescribe it.
  const wrongTarget = all.filter((f) => f.check === "target").map((f) => `Operator problem - ${f.message}`);
  const ops = all.filter((f) => f.check !== "target");
  if (ops.length === 0) return wrongTarget.join("\n");
  const lines = ops.map(
    (f) => `  [operator/${f.effectiveSeverity ?? f.severity}] ${f.message}${f.file ? "  -> " + f.file : ""}`
  );
  // An error here is either a file that could not be read or ONE setting the tool rejected, with the rest of the
  // file applied. The message itself says which, and what to do.
  return (
    "Operator problem - this is YOUR GRADER CONFIGURATION (askit.config.json), not the plugin's content.\n" +
    "It does not affect the error count or the plugin's conformance:\n" +
    lines.join("\n") +
    wrongTarget.map((l) => "\n" + l).join("")
  );
}
