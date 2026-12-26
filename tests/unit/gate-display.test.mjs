import { test } from "node:test";
import assert from "node:assert/strict";
import { printableFindings, standardDebtLine, format } from "../../scripts/check.mjs";

// Proves the two gate-display calibrations from the 2026-07-19 portfolio audit (PSR-6, PSR-7; ADR 0036).
// Both are presentation-only: they change what the gate PRINTS, never which findings exist, what
// severity they carry, or what the process exits with.
//
// PSR-7 split off the findings above a declared tier, because they could not affect the result. Tiers are
// retired (ADR 0067), so every printable finding counts and they print as one stream.
// PSR-6: a plugin pinned to an old Standard passes with exit 0 while carrying a body of post-pin findings
// that turn into errors the moment it re-pins. Nothing distinguished "clean" from "clean at an old pin with
// 122 findings of latent debt".

const err = (reqId, extra = {}) => ({ check: "c", severity: "error", message: `m-${reqId}`, file: "f.md", reqId, ...extra });

test("printableFindings keeps every finding in one list, whatever tier an older caller passes (ADR 0067)", () => {
  const findings = [err("U6"), err("S1"), err("G9")];
  assert.deepEqual(printableFindings(findings, "universal").map((f) => f.reqId), ["U6", "S1", "G9"]);
});

test("printableFindings keeps every finding when no tier is passed", () => {
  assert.deepEqual(printableFindings([err("U6"), err("G9")]).map((f) => f.reqId), ["U6", "G9"]);
});

test("printableFindings drops suppressed and off findings", () => {
  const findings = [err("U6", { suppressed: true }), err("G9", { effectiveSeverity: "off" }), err("U1")];
  assert.deepEqual(printableFindings(findings).map((f) => f.reqId), ["U1"]);
});

test("printableFindings keeps warnings as well as errors", () => {
  assert.deepEqual(printableFindings([{ ...err("G7"), severity: "warn" }]).map((f) => f.reqId), ["G7"]);
});

test("standardDebtLine is empty when nothing was held back by a pin", () => {
  assert.equal(standardDebtLine([err("U6"), { ...err("S1"), severity: "warn" }]), "");
});

test("standardDebtLine reports the count, the pin, and the Standard the debt comes due at", () => {
  // Reads `ceiling`, not the legacy stamped fields: debt is now anything held below its severity by a
  // BINDING constraint, whichever cause bound it.
  const findings = [
    { ...err("U12"), effectiveSeverity: "warn", ceiling: { pinned: "0.8", from: "error", to: "warn", due: "0.10", constraints: [{ cause: "since", due: "0.10" }] } },
    { ...err("U13"), effectiveSeverity: "warn", ceiling: { pinned: "0.8", from: "error", to: "warn", due: "0.12", constraints: [{ cause: "since", due: "0.12" }] } },
    { ...err("G7"), effectiveSeverity: "warn", ceiling: { pinned: "0.8", from: "error", to: "warn", due: "0.9", constraints: [{ cause: "since", due: "0.9" }] } },
  ];
  const line = standardDebtLine(findings);
  assert.match(line, /3 finding/, "the count of held-back findings");
  assert.match(line, /0\.8/, "the pin they are held back by");
  assert.match(line, /0\.12/, "the Standard at which all of them become gate-failing");
});

test("standardDebtLine compares Standard minors numerically, so 0.10 outranks 0.9", () => {
  const findings = [
    { ...err("U12"), effectiveSeverity: "warn", ceiling: { pinned: "0.8", from: "error", to: "warn", due: "0.9", constraints: [{ cause: "since", due: "0.9" }] } },
    { ...err("U13"), effectiveSeverity: "warn", ceiling: { pinned: "0.8", from: "error", to: "warn", due: "0.10", constraints: [{ cause: "since", due: "0.10" }] } },
  ];
  assert.match(standardDebtLine(findings), /0\.10/, "0.10 > 0.9 numerically, the trap a string compare fails");
});

test("standardDebtLine reports a TIGHTENING-only hold, which has no `since` at all", () => {
  const findings = [{ ...err("S4"), effectiveSeverity: "warn", ceiling: { pinned: "0.12", from: "error", to: "warn", due: "0.13", constraints: [{ cause: "until", due: "0.13" }] } }];
  const line = standardDebtLine(findings);
  assert.match(line, /1 finding/);
  assert.match(line, /0\.12/, "the pin holding it back");
  assert.match(line, /0\.13/, "the due version comes from the constraint, not from a `since` that is absent");
  assert.ok(!/undefined/.test(line), "the legacy `since` field is absent here and must not be printed");
});

test("standardDebtLine takes the LATEST due across mixed causes", () => {
  const findings = [{ ...err("G7"), effectiveSeverity: "warn", ceiling: { pinned: "0.8", from: "error", to: "warn", due: "0.10", constraints: [{ cause: "since", due: "0.10" }] } }, { ...err("S4"), effectiveSeverity: "warn", ceiling: { pinned: "0.12", from: "error", to: "warn", due: "0.13", constraints: [{ cause: "until", due: "0.13" }] } }];
  assert.match(standardDebtLine(findings), /0\.13/, "the finding set is only free when the last constraint lifts");
});

test("format prints a house finding in the same stream as a core one, with no above-tier section (ADR 0067)", () => {
  const out = format([err("U6"), err("G9")], "universal");
  assert.match(out, /m-U6/);
  assert.match(out, /m-G9/);
  assert.ok(!/above|informational/i.test(out), "nothing says a finding cannot affect the result");
  assert.equal(out.split("\n").length, 2, "one line per finding and no header");
});

test("format prints one finding as one line, with no header", () => {
  const out = format([err("U6")]);
  assert.equal(out.split("\n").length, 1);
  assert.match(out, /U6/);
});

test("format still prints every finding it printed before the sectioning (no finding is hidden)", () => {
  const findings = [err("U6"), err("S1"), err("G9")];
  const out = format(findings, "universal");
  for (const f of findings) assert.match(out, new RegExp(f.message), `${f.reqId} must still appear`);
});

// Provenance (E9/E23): resolveFindings already stamps every resolved finding with `provenance`; it was
// computed but invisible in the terminal output. Surfaced next to severity so a reader scanning the
// gate's own text can tell a portable objective failure from a house-convention one without leaving it.
test("format surfaces each finding's provenance next to its severity", () => {
  const out = format([err("U6", { provenance: "vendor-cited" })], "universal");
  assert.match(out, /\[error\/vendor-cited\]/, "severity and provenance must both be visible together");
});

test("format falls back to the objective default when a finding carries no provenance (defensive, matches resolveFindings' own fallback)", () => {
  const out = format([err("U6")], "universal");
  assert.match(out, /\[error\/objective\]/);
});

test("format shows provenance on a warning too, not only an error", () => {
  const out = format([{ ...err("G8"), severity: "warn", provenance: "house" }], "universal");
  assert.match(out, /\[warn\/house\]/);
});
