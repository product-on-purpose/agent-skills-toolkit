// what-it-is:   the old address of the level names, kept until the older report renderers stop importing it
// what-it-does: hands on the three old level names from lib/retired-tier.mjs, and maps a reqId prefix (U/S/G) to
//               the tier it used to belong to
// why:          report-render.mjs, result-render.mjs and migrate-report.mjs still import from here. New code
//               imports lib/retired-tier.mjs, and this file goes when those three no longer need it
// used-by:      migrate-report.mjs, report-render.mjs and result-render.mjs
export { TIER_ORDER, TIER_NAME, TIER_SUB } from "./retired-tier.mjs";

/** Map a reqId prefix to its tier. Null/empty -> universal (the safest default). */
export function tierForReq(reqId) {
  if (!reqId) return "universal";
  if (reqId.startsWith("U")) return "universal";
  if (reqId.startsWith("S")) return "convergent";
  return "advanced"; // A-prefix and anything else (e.g. Gold G-prefix) maps to advanced
}
