// what-it-is:   the migration (gap-by-tier) report object builder
// what-it-does: decorates the evaluate() conformance object with a staged current-to-target bring-to-conformance plan
// why:          askit-migrate needs a shareable migration assessment; it reuses the one report renderer via reportType "migration" (E1)
// used-by:      scripts/evaluate.mjs (--report=migration) and the askit-migrate skill
import path from "node:path";
import { evaluate } from "../evaluate.mjs";
import { declaresNoTier } from "./config.mjs";
import { readJsonSafe } from "./fs-utils.mjs";
import { TIER_ORDER, tierForReq } from "./tier.mjs";
import { metaFor } from "./report-meta.mjs";

const effSev = (f) => f.effectiveSeverity ?? f.severity;

/**
 * Build the migration report object: the conformance object plus a `migration` block whose `stages` list,
 * for each tier from current+1 to the target, the error findings that block that tier with their fix prompt
 * and effort. Derived deterministically from the resolved findings and TIER_ORDER (report.blocked alone is
 * not enough; it only carries the immediate next tier).
 */
export function migrateReport(target, opts = {}) {
  // A target without a tier runs the core rules, so every stage above the first would come back empty and
  // read "nothing blocks this". Whoever names a level is asking about all of its rules (ADR 0067).
  const noTier = declaresNoTier(readJsonSafe(path.join(target, "library.json")));
  const base = evaluate(target, noTier && opts.profile === undefined ? { ...opts, profile: "house" } : opts);
  const currentTier = base.tier ?? "none";
  const targetTier = opts.targetTier ?? "advanced";
  if (!TIER_ORDER.includes(targetTier)) {
    throw new Error(`invalid targetTier '${targetTier}'; expected one of ${TIER_ORDER.join(", ")}`);
  }

  const errorsByTier = {};
  for (const f of base.findings ?? []) {
    if (effSev(f) !== "error" || f.suppressed) continue;
    (errorsByTier[tierForReq(f.reqId)] ??= []).push(f);
  }

  const curIdx = currentTier === "none" ? -1 : TIER_ORDER.indexOf(currentTier);
  const tgtIdx = TIER_ORDER.indexOf(targetTier);
  const stages = [];
  for (let i = curIdx + 1; i <= tgtIdx; i++) {
    const tier = TIER_ORDER[i];
    const blockers = (errorsByTier[tier] ?? []).map((f) => {
      const m = metaFor(f.reqId);
      return {
        reqId: f.reqId,
        message: f.message,
        fixPrompt: f.file ? m.fixPrompt.replace(/<component>/g, f.file) : m.fixPrompt,
        effort: m.effort,
      };
    });
    stages.push({ tier, blockers });
  }

  return { ...base, reportType: "migration", migration: { currentTier, targetTier, stages } };
}
