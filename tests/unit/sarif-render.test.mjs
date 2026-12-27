import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync, readdirSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { renderSarif } from "../../scripts/lib/sarif-render.mjs";
import { LIMITATIONS_URL, RULES_URL } from "../../scripts/lib/run-result.mjs";
import { runGate } from "../../scripts/check.mjs";
import { loadPlugin } from "../../scripts/lib/load-plugin.mjs";
import { CHECKS } from "../../scripts/lib/registry.mjs";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

// Proves scripts/lib/sarif-render.mjs: a pure SARIF 2.1.0 serialization of what runGate() already
// computes (no new severity, no new verdict - the governing constraint of E9). Hand-rolled structural
// assertions against the SARIF 2.1.0 schema shape (no schema-validation dependency added; see the
// module docblock for the shape verified against docs.oasis-open.org and the oasis-tcs/sarif-spec
// JSON schema).

// A small self-contained plugin, built fresh per test so it is never committed (the mermaid-valid.test.mjs
// precedent). It is deliberately rich enough to exercise every SARIF-shape decision at once: an objective
// error with a known line (U12 mermaid), an objective error with NO line that is then suppressed (U6), and
// a house-provenance warning (U5).
function buildFixture(dir) {
  writeFileSync(path.join(dir, "library.json"), JSON.stringify({
    name: "sarif-fixture", version: "0.1.0",
    description: "temp fixture proving the SARIF renderer's shape decisions end to end.",
    standard: "0.12", tier: "universal",
  }, null, 2));
  writeFileSync(path.join(dir, "AGENTS.md"), "# AGENTS.md\ntemp SARIF fixture.\n");
  mkdirSync(path.join(dir, "skills", "widget"), { recursive: true });
  writeFileSync(path.join(dir, "skills", "widget", "SKILL.md"), [
    "---",
    "name: widget",
    "description: Helps with stuff.",
    "---",
    "# widget",
    "",
    "See [missing](./missing.md) for detail.",
    "",
    "```mermaid",
    "notadiagram",
    "  A --> B",
    "```",
    "",
  ].join("\n"));
  writeFileSync(path.join(dir, "askit.config.json"), JSON.stringify({
    profile: "house",
    suppressions: [{ reqId: "U6", file: "skills/widget/SKILL.md", reason: "sarif fixture: proving a suppressed finding is not dropped" }],
  }, null, 2));
}

function inFixture(fn) {
  const dir = mkdtempSync(path.join(tmpdir(), "sarif-render-"));
  try {
    buildFixture(dir);
    const ctx = loadPlugin(dir);
    const r = runGate(dir, ctx);
    return fn({ dir, ctx, r });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("the fixture actually exercises what this test file needs: a suppressed U6, a lined U12, a warn U5", () => {
  inFixture(({ r }) => {
    const u6 = r.findings.find((f) => f.reqId === "U6");
    const u12 = r.findings.find((f) => f.reqId === "U12");
    const u5 = r.findings.find((f) => f.reqId === "U5");
    assert.ok(u6?.suppressed, "U6 must be suppressed by the fixture's askit.config.json");
    assert.equal(u6.effectiveSeverity, "error", "suppression must not change the underlying severity");
    assert.equal(u12?.line, 10, "the mermaid finding must carry the exact line the check computed");
    assert.equal(u5?.effectiveSeverity, "warn");
  });
});

test("renderSarif produces version 2.1.0 with a schema URI and exactly one run", () => {
  inFixture(({ ctx, r }) => {
    const doc = renderSarif(ctx, r);
    assert.equal(doc.version, "2.1.0");
    assert.equal(typeof doc.$schema, "string");
    assert.match(doc.$schema, /^https:\/\//);
    assert.ok(Array.isArray(doc.runs) && doc.runs.length === 1);
  });
});

test("renderSarif self-describes the tool and the Standard version", () => {
  inFixture(({ ctx, r }) => {
    const doc = renderSarif(ctx, r);
    const driver = doc.runs[0].tool.driver;
    assert.equal(driver.name, "agent-skills-toolkit");
    assert.equal(typeof driver.version, "string");
    assert.ok(driver.version.length > 0, "tool version must be a real, non-empty string");
    assert.equal(doc.runs[0].properties.standard, "0.12", "the SUBJECT's pinned Standard, not the toolkit's own");
  });
});

test("renderSarif's rule catalog covers every registered check, deduplicated by reqId, each carrying its provenance", () => {
  inFixture(({ ctx, r }) => {
    const rules = renderSarif(ctx, r).runs[0].tool.driver.rules;
    const ids = rules.map((rule) => rule.id);
    assert.equal(new Set(ids).size, ids.length, "rule ids must be deduplicated");
    for (const m of CHECKS) {
      const rule = rules.find((rr) => rr.id === m.meta.reqId);
      assert.ok(rule, `expected a reportingDescriptor for ${m.meta.reqId}`);
      assert.equal(rule.properties.provenance, m.meta.provenance, `${m.meta.reqId} rule must carry the check's real provenance`);
      assert.match(rule.properties.provenance, /^(objective|vendor-cited|house)$/);
      // RS-E3. SARIF is rendered in a consumer's Security tab - the surface furthest from this
      // repository's own documentation. helpUri is SARIF's own field for saying where the rule is
      // explained, and every rule carries it.
      assert.equal(rule.helpUri, RULES_URL, `${m.meta.reqId} rule must link what each rule checks`);
    }
  });
});

test("the page that every advisory rule links to is the page about the limits", () => {
  assert.equal(LIMITATIONS_URL, "https://product-on-purpose.github.io/agent-skills-toolkit/explanation/limitations/");
});

test("renderSarif maps effectiveSeverity to level: error -> error, warn -> warning", () => {
  inFixture(({ ctx, r }) => {
    const results = renderSarif(ctx, r).runs[0].results;
    const u12 = results.find((res) => res.ruleId === "U12");
    const u5 = results.find((res) => res.ruleId === "U5");
    assert.equal(u12.level, "error");
    assert.equal(u5.level, "warning");
    for (const res of results) assert.match(res.level, /^(error|warning|note)$/, "no other level may appear");
  });
});

// ADR 0063 sec 1: advisory results are level "note" with an "askit/advisory" property naming the ADV
// id, NEVER combined with "askit/aboveDeclaredTier" on the same result (the two properties are how a
// consumer tells the two apart). No real ADV module ships yet, so this is exercised directly against
// renderSarif rather than through a live fixture run (the same reason check.mjs's own
// formatAdvisorySection tests exercise it directly in advisory-partition.test.mjs).
test("renderSarif renders an advisory finding as level note with an askit/advisory property, never combined with aboveDeclaredTier", () => {
  inFixture(({ ctx, r }) => {
    const stubAdvisory = { advisoryId: "ADV1", provenance: "vendor-cited", message: "frontmatter key outside the Skills API whitelist", file: "skills/widget/SKILL.md", reqId: null };
    const doc = renderSarif(ctx, { findings: r.findings, advisoryFindings: [stubAdvisory] });
    const results = doc.runs[0].results;
    const advisoryResults = results.filter((res) => res.properties?.["askit/advisory"]);
    assert.equal(advisoryResults.length, 1, "exactly one advisory result must be appended");
    const res = advisoryResults[0];
    assert.equal(res.ruleId, "ADV1");
    assert.equal(res.level, "note");
    assert.equal(res.properties["askit/advisory"], "ADV1");
    assert.equal(res.properties["askit/aboveDeclaredTier"], undefined, "an advisory result must never also carry askit/aboveDeclaredTier");
    assert.equal(res.locations[0].physicalLocation.artifactLocation.uri, "skills/widget/SKILL.md");
  });
});

test("provenance sorts the rules into 13 core and 22 house rules once the advisory ones are left out, as the changelog says", () => {
  inFixture(({ ctx, r }) => {
    const rules = renderSarif(ctx, { findings: r.findings, advisoryFindings: [] }).runs[0].tool.driver.rules;
    const real = rules.filter((rule) => rule.properties.advisory !== true);
    assert.ok(real.length < rules.length, "the control: there are advisory ones to leave out");
    assert.deepEqual([real.filter((x) => x.properties.provenance !== "house").length, real.filter((x) => x.properties.provenance === "house").length], [13, 22]);
  });
});

test("renderSarif renders nothing extra when advisoryFindings is null (the layer is off) or empty", () => {
  inFixture(({ ctx, r }) => {
    const withNull = renderSarif(ctx, { findings: r.findings, advisoryFindings: null }).runs[0].results.length;
    const withEmpty = renderSarif(ctx, { findings: r.findings, advisoryFindings: [] }).runs[0].results.length;
    const baseline = renderSarif(ctx, { findings: r.findings }).runs[0].results.length;
    assert.equal(withNull, baseline);
    assert.equal(withEmpty, baseline);
  });
});

test("a tier in library.json turns no finding into a note: a house rule above it keeps its own level", () => {
  // The fixture declares "universal", and S and G rules once belonged to the rungs above that.
  inFixture(({ ctx, r }) => {
    assert.equal(ctx.library.data.tier, "universal");
    const results = renderSarif(ctx, r).runs[0].results;
    const above = results.filter((res) => /^[SG]\d+$/.test(res.ruleId));
    assert.ok(above.some((res) => res.level === "error"), "the fixture must produce an S or G error");
    for (const res of above) {
      const src = r.findings.find((f) => f.reqId === res.ruleId && f.message === res.message.text);
      assert.equal(res.level, src.effectiveSeverity === "error" ? "error" : "warning", `${res.ruleId} keeps its own level`);
    }
    for (const res of results) assert.equal(res.properties?.["askit/aboveDeclaredTier"], undefined);
    // What stops a note from appearing without a reason: the only notes left are advisory results (this
    // fixture's own short skill body trips ADV4).
    for (const res of results.filter((x) => x.level === "note")) {
      assert.ok(res.properties?.["askit/advisory"], `${res.ruleId} is a note and must say why`);
    }
  });
});

test("renderSarif emits a region.startLine only when the finding carries a line (U12), and a file-level location otherwise (U5)", () => {
  inFixture(({ ctx, r }) => {
    const results = renderSarif(ctx, r).runs[0].results;
    const u12 = results.find((res) => res.ruleId === "U12");
    const loc = u12.locations[0].physicalLocation;
    assert.match(loc.artifactLocation.uri, /skills\/widget\/SKILL\.md$/);
    assert.equal(loc.region.startLine, 10);

    const u5 = results.find((res) => res.ruleId === "U5");
    const u5loc = u5.locations[0].physicalLocation;
    assert.ok(u5loc.artifactLocation.uri, "a file-level location must still be present");
    assert.equal(u5loc.region, undefined, "must NEVER invent a line (e.g. startLine:1) for a finding with none");
  });
});

test("renderSarif never fabricates a line: no result anywhere has region without the source finding carrying one", () => {
  inFixture(({ ctx, r }) => {
    const results = renderSarif(ctx, r).runs[0].results;
    for (const res of results) {
      const region = res.locations?.[0]?.physicalLocation?.region;
      if (region === undefined) continue;
      const src = r.findings.find((f) => (f.reqId ?? f.check) === res.ruleId && f.message === res.message.text);
      assert.equal(region.startLine, src?.line, "a result's region must equal the SOURCE finding's own line, never an invented one");
    }
  });
});

// SARIF 2.1.0 suppressions (verified against docs.oasis-open.org / oasis-tcs/sarif-spec's JSON schema):
// result.suppressions is an array of { kind: "inSource"|"external", status?, justification? }. askit's
// suppression comes from askit.config.json, an EXTERNAL mechanism (not an inline source comment), so
// kind is "external"; it is a deliberately configured baseline, so status is "accepted" (the schema's
// own default for an unreviewed suppression, and the honest read of a maintainer-authored waiver).
test("a suppressed finding (U6) is NOT dropped: it appears as a result with a suppressions entry, honest about what was silenced", () => {
  inFixture(({ ctx, r }) => {
    const results = renderSarif(ctx, r).runs[0].results;
    const u6 = results.find((res) => res.ruleId === "U6");
    assert.ok(u6, "a suppressed finding must still produce a SARIF result, not be dropped");
    assert.equal(u6.level, "error", "suppression must not change what level the finding WOULD be");
    assert.ok(Array.isArray(u6.suppressions) && u6.suppressions.length === 1);
    assert.equal(u6.suppressions[0].kind, "external");
    assert.equal(u6.suppressions[0].status, "accepted");
    assert.match(u6.suppressions[0].justification, /proving a suppressed finding is not dropped/);
  });
});

test("a non-suppressed result carries no suppressions property", () => {
  inFixture(({ ctx, r }) => {
    const results = renderSarif(ctx, r).runs[0].results;
    const u12 = results.find((res) => res.ruleId === "U12");
    assert.equal(u12.suppressions, undefined);
  });
});

test("an 'off' finding (severity disabled by config/profile) produces NO SARIF result at all", () => {
  inFixture(({ dir, ctx }) => {
    const rOff = runGate(dir, ctx, { profile: "plain-plugin" }); // plain-plugin turns U5 (house) off
    const u5Finding = rOff.findings.find((f) => f.reqId === "U5");
    assert.equal(u5Finding.effectiveSeverity, "off", "the fixture must actually exercise an off finding");
    const results = renderSarif(ctx, rOff).runs[0].results;
    assert.ok(!results.some((res) => res.ruleId === "U5"), "an off finding has nothing to report and must not appear");
  });
});

test("every result.ruleId resolves to a declared rule, and the document round-trips through JSON", () => {
  inFixture(({ ctx, r }) => {
    const doc = renderSarif(ctx, r);
    const ruleIds = new Set(doc.runs[0].tool.driver.rules.map((rule) => rule.id));
    for (const res of doc.runs[0].results) assert.ok(ruleIds.has(res.ruleId), `result ruleId ${res.ruleId} must have a matching rule`);
    assert.doesNotThrow(() => JSON.parse(JSON.stringify(doc)));
  });
});

test("renderSarif is a pure projection: it mutates neither ctx nor r", () => {
  inFixture(({ ctx, r }) => {
    const before = JSON.stringify(r.findings);
    renderSarif(ctx, r);
    assert.equal(JSON.stringify(r.findings), before, "findings must be unchanged after rendering SARIF");
  });
});

// --- F-014 (SARIF carries no partialFingerprints): every result gets a stable, hashed identity ---
// (scripts/lib/sarif-render.mjs's fingerprintFinding(), documented in that module's docblock).

test("every result carries a partialFingerprints.askitFinding/v1 that is a 64-char lowercase hex sha256", () => {
  inFixture(({ ctx, r }) => {
    const results = renderSarif(ctx, r).runs[0].results;
    assert.ok(results.length > 0, "the fixture must produce at least one result");
    for (const res of results) {
      const fp = res.partialFingerprints?.["askitFinding/v1"];
      assert.match(fp, /^[0-9a-f]{64}$/, `${res.ruleId}'s fingerprint must be a 64-char lowercase hex sha256`);
    }
  });
});

test("the v1 algorithm is pinned: a hash for a fixed tuple computed independently of fingerprintFinding(), so a refactor cannot silently change it", () => {
  // The literal below was computed with a standalone script implementing the algorithm exactly as
  // specified in the module docblock - sha256 of
  // "U6\u0000skills/widget/SKILL.md\u0000\u0000link to ./missing.md is broken" - independent of
  // fingerprintFinding() itself, and pasted here as a value, not recomputed in this test. Recomputing it
  // with fingerprintFinding() would pin nothing: a second copy of the same (possibly wrong) algorithm
  // always agrees with itself.
  const expected = "c7dc21f77fc3581efc69825bd2dbdec9198a5170f7820af510035b6455d0dee0";
  const finding = { reqId: "U6", check: "reference-links", file: "skills/widget/SKILL.md", line: null, message: "link to ./missing.md is broken" };
  const ctx = { library: { data: { tier: "universal" } } };
  const r = { findings: [{ ...finding, effectiveSeverity: "error" }] };
  const result = renderSarif(ctx, r).runs[0].results[0];
  assert.equal(result.partialFingerprints["askitFinding/v1"], expected);
});

test("finding.key, when present, is the discriminator and wins over the message text", () => {
  const base = { reqId: "U6", check: "reference-links", file: "a.md", line: null, effectiveSeverity: "error" };
  const ctx = { library: { data: { tier: "universal" } } };
  const withoutKey = renderSarif(ctx, { findings: [{ ...base, message: "same message either way" }] }).runs[0].results[0];
  const withKeyA = renderSarif(ctx, { findings: [{ ...base, message: "same message either way", key: "variant-a" }] }).runs[0].results[0];
  const withKeyB = renderSarif(ctx, { findings: [{ ...base, message: "same message either way", key: "variant-b" }] }).runs[0].results[0];
  const fpNoKey = withoutKey.partialFingerprints["askitFinding/v1"];
  const fpA = withKeyA.partialFingerprints["askitFinding/v1"];
  const fpB = withKeyB.partialFingerprints["askitFinding/v1"];
  assert.notEqual(fpA, fpNoKey, "supplying a key must change the fingerprint from the message-only one");
  assert.notEqual(fpA, fpB, "two different keys on the same message must fingerprint differently");
});

test("the message discriminator normalises a standalone integer count to # and collapses whitespace", () => {
  const base = { reqId: "U6", check: "reference-links", file: "a.md", line: null, effectiveSeverity: "error" };
  const ctx = { library: { data: { tier: "universal" } } };
  const a = renderSarif(ctx, { findings: [{ ...base, message: "3 broken links found" }] }).runs[0].results[0];
  const b = renderSarif(ctx, { findings: [{ ...base, message: "47   broken   links  found" }] }).runs[0].results[0];
  assert.equal(
    a.partialFingerprints["askitFinding/v1"],
    b.partialFingerprints["askitFinding/v1"],
    "a count that changes, or stray whitespace, must not change the finding's identity"
  );
});

// The real-world production shape (scripts/checks/description-score.mjs): a standalone DECIMAL score,
// not just an integer count, must also fold - this is what the module docblock's "0.65 vs 0.70" example
// promises and what the integer-only test above does not prove.
test("the message discriminator normalises a standalone decimal score to #, proven on the real U5 message shape", () => {
  const base = { reqId: "U5", check: "description-score", file: "skills/widget/SKILL.md", line: null, effectiveSeverity: "warn" };
  const ctx = { library: { data: { tier: "universal" } } };
  const a = renderSarif(ctx, { findings: [{ ...base, message: "description scores 0.65 (< 0.70); state what it does AND when to use it, with concrete trigger keywords (Standard sec 8.1)." }] }).runs[0].results[0];
  const b = renderSarif(ctx, { findings: [{ ...base, message: "description scores 0.58 (< 0.70); state what it does AND when to use it, with concrete trigger keywords (Standard sec 8.1)." }] }).runs[0].results[0];
  assert.equal(
    a.partialFingerprints["askitFinding/v1"],
    b.partialFingerprints["askitFinding/v1"],
    "two different decimal scores against the same threshold are the SAME finding recurring, not two identities"
  );
});

test("a digit-bearing IDENTIFIER, not a standalone count, keeps two different findings distinct: step-1 vs step-2", () => {
  const base = { reqId: "U6", check: "reference-links", file: "a.md", line: null, effectiveSeverity: "error" };
  const ctx = { library: { data: { tier: "universal" } } };
  const a = renderSarif(ctx, { findings: [{ ...base, message: "folder step-1 is missing a README" }] }).runs[0].results[0];
  const b = renderSarif(ctx, { findings: [{ ...base, message: "folder step-2 is missing a README" }] }).runs[0].results[0];
  assert.notEqual(
    a.partialFingerprints["askitFinding/v1"],
    b.partialFingerprints["askitFinding/v1"],
    "step-1 and step-2 are findings about two DIFFERENT folders, not the same count recurring, and must not collide"
  );
});

test("a digit-bearing filename, not a standalone count, keeps two different findings distinct: v1.md vs v2.md", () => {
  const base = { reqId: "U6", check: "reference-links", file: "a.md", line: null, effectiveSeverity: "error" };
  const ctx = { library: { data: { tier: "universal" } } };
  const a = renderSarif(ctx, { findings: [{ ...base, message: "link to ./v1.md is broken" }] }).runs[0].results[0];
  const b = renderSarif(ctx, { findings: [{ ...base, message: "link to ./v2.md is broken" }] }).runs[0].results[0];
  assert.notEqual(
    a.partialFingerprints["askitFinding/v1"],
    b.partialFingerprints["askitFinding/v1"],
    "v1.md and v2.md are DIFFERENT files, not the same count recurring, and must not collide"
  );
});

test("the line participates in the fingerprint: same finding at two different lines fingerprints differently", () => {
  const base = { reqId: "U12", check: "mermaid-valid", file: "a.md", message: "mermaid diagram is invalid", effectiveSeverity: "error" };
  const ctx = { library: { data: { tier: "universal" } } };
  const noLine = renderSarif(ctx, { findings: [{ ...base, line: null }] }).runs[0].results[0];
  const line10 = renderSarif(ctx, { findings: [{ ...base, line: 10 }] }).runs[0].results[0];
  const line23 = renderSarif(ctx, { findings: [{ ...base, line: 23 }] }).runs[0].results[0];
  const ids = new Set([noLine, line10, line23].map((res) => res.partialFingerprints["askitFinding/v1"]));
  assert.equal(ids.size, 3, "no line, line 10, and line 23 must be three distinct identities");
});

test("fingerprinting is deterministic: rendering the same findings twice gives identical fingerprints", () => {
  inFixture(({ ctx, r }) => {
    const first = renderSarif(ctx, r).runs[0].results.map((res) => res.partialFingerprints["askitFinding/v1"]);
    const second = renderSarif(ctx, r).runs[0].results.map((res) => res.partialFingerprints["askitFinding/v1"]);
    assert.deepEqual(first, second);
  });
});

// --- Collision check: run check.mjs's own gate (via runGate + renderSarif, the same path the CLI's
// --sarif takes - see scripts/check.mjs) over this repository and over several finding-rich fixtures,
// and assert no two results in one run share a fingerprint, and that re-running on the same input gives
// identical fingerprints (the two guarantees a SARIF consumer actually relies on).

// Every directory under both tests/fixtures/anti/ and tests/fixtures/golden/ that is itself a loadable
// plugin (has a library.json), not a curated sample: a collision in any one check's message shape must
// surface here, not only on fixtures someone remembered to list.
function findingRichAntiFixtures() {
  const roots = [];
  for (const sub of ["tests/fixtures/anti", "tests/fixtures/golden"]) {
    const base = path.join(REPO, sub);
    for (const name of readdirSync(base)) {
      const dir = path.join(base, name);
      if (statSync(dir).isDirectory() && statSync(path.join(dir, "library.json"), { throwIfNoEntry: false })) {
        roots.push(dir);
      }
    }
  }
  return roots;
}

function fingerprintsFor(root) {
  const ctx = loadPlugin(root);
  // Every rule on: the collision risk is in the messages of all of them.
  const r = runGate(root, ctx, { profile: "house" });
  return renderSarif(ctx, r).runs[0].results.map((res) => res.partialFingerprints["askitFinding/v1"]);
}

test("no two results in one SARIF run share a fingerprint, across this repo and EVERY fixture under tests/fixtures/anti/ and tests/fixtures/golden/", () => {
  const fixtures = findingRichAntiFixtures();
  // This must actually exercise the thing it claims to: a directory listing that silently shrank to
  // zero (a rename, a typo) would leave only REPO, whose own gate run is clean, and the per-root
  // uniqueness assertion below would then pass on an empty sweep while checking almost nothing. The
  // sweep is every fixture directory on disk, not a hand-picked sample, so this also guards against a
  // sample that was never widened as new fixtures were added.
  assert.ok(fixtures.length >= 40, `expected a wide sweep of fixtures under anti/ and golden/, found ${fixtures.length}`);
  let totalFindings = 0;
  for (const root of [REPO, ...fixtures]) {
    const fps = fingerprintsFor(root);
    totalFindings += fps.length;
    const unique = new Set(fps);
    assert.equal(unique.size, fps.length, `${path.basename(root)}: ${fps.length} results produced only ${unique.size} distinct fingerprints`);
  }
  // Anti fixtures are findings-rich by design and golden fixtures are clean by design; across the WHOLE
  // sweep there must still be plenty of findings, or the per-root uniqueness checks above are vacuous.
  assert.ok(totalFindings >= 50, `expected the sweep to produce plenty of findings overall, got ${totalFindings}`);
});

test("re-running the gate on the same fixture gives identical fingerprints run to run", () => {
  const roots = [REPO, ...findingRichAntiFixtures()];
  for (const root of roots) {
    assert.deepEqual(fingerprintsFor(root), fingerprintsFor(root), `${path.basename(root)}: fingerprints must be stable across two runs`);
  }
});

// The in-process tests above call runGate()+renderSarif() directly - fast, but they never prove the
// fingerprints survive the CLI's own JSON.stringify -> stdout -> JSON.parse round trip. This spawns the
// real `check.mjs --sarif` entry point the task names, twice per root, over the same roots (anti
// fixtures exit 1, hence the try/catch - same idiom as tests/unit/check-machine-outputs.test.mjs's runCli).
function sarifFingerprintsViaCli(root) {
  let stdout;
  try {
    stdout = execFileSync(process.execPath, [path.join(REPO, "scripts/check.mjs"), root, "--profile", "house", "--sarif"], { encoding: "utf8" });
  } catch (e) {
    stdout = String(e.stdout ?? "");
  }
  const doc = JSON.parse(stdout);
  return doc.runs[0].results.map((res) => res.partialFingerprints["askitFinding/v1"]);
}

test("CLI check.mjs --sarif: no collisions and stable fingerprints run to run, over the real subprocess path", () => {
  const roots = [REPO, path.join(REPO, "tests/fixtures/anti/weak-description"), path.join(REPO, "tests/fixtures/anti/bad-frontmatter"), path.join(REPO, "tests/fixtures/anti/chain-orphan")];
  for (const root of roots) {
    const first = sarifFingerprintsViaCli(root);
    const second = sarifFingerprintsViaCli(root);
    if (root !== REPO) assert.ok(first.length >= 2, `${path.basename(root)}: expected at least 2 CLI results, got ${first.length}`);
    assert.equal(new Set(first).size, first.length, `${path.basename(root)}: CLI run produced a fingerprint collision`);
    assert.deepEqual(first, second, `${path.basename(root)}: two CLI runs must give identical fingerprints`);
  }
});
