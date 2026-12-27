import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadPlugin } from "../../scripts/lib/load-plugin.mjs";
import { renderIndex } from "../../scripts/generators/gen-index.mjs";
import { TIER_NAME, TIER_ORDER } from "../../scripts/lib/retired-tier.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES = path.resolve(HERE, "../fixtures");

test("renderIndex lists each skill with its description", () => {
  const md = renderIndex(loadPlugin(path.join(FIXTURES, "golden/minimal-skill")));
  assert.match(md, /do-thing/);
  assert.match(md, /summary table/);
});

test("manifest and doc rows render only for artifacts the plugin actually ships", () => {
  // Regression: both sections were fixed strings describing this toolkit's own layout, so every
  // consuming plugin got an INDEX asserting paths it does not have. index-drift (G4) compares
  // against this same generator, so the dangling links passed the drift check forever.
  const dir = mkdtempSync(path.join(tmpdir(), "genidx-partial-"));
  try {
    writeFileSync(path.join(dir, "library.json"), '{ "name": "partial", "version": "0.1.0" }\n');
    mkdirSync(path.join(dir, ".claude-plugin"), { recursive: true });
    writeFileSync(path.join(dir, ".claude-plugin", "plugin.json"), "{}\n");
    writeFileSync(path.join(dir, "README.md"), "# partial\n");
    mkdirSync(path.join(dir, "scripts"), { recursive: true });
    const md = renderIndex(loadPlugin(dir));

    assert.match(md, /library\.json/, "ships library.json, so it is listed");
    assert.match(md, /\.claude-plugin\/plugin\.json/, "ships the Claude manifest, so it is listed");
    for (const absent of [".codex-plugin", "manifest.generated.json", "STANDARD.md", "templates/", "_chain-permitted", "docs/internal/STATUS.md"]) {
      assert.ok(!md.includes(absent), `must not assert ${absent}, which is not on disk`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the self-validation line is CONDITIONAL now, and the reason it was not is kept (E35, INVERTED)", () => {
  // This test asserted the CURRENT, KNOWN-WRONG behaviour on purpose, so the defect could not be
  // accidentally re-fixed without meeting the reason it was held back. It said, in its own words:
  // "When E35 lands, invert this test rather than deleting it." E35 landed at v1.13.0, so it is
  // inverted, and the reason it was held is kept because it is the more useful half.
  //
  // The line named `node scripts/check.mjs` even for a plugin that has no such path - a command nothing
  // installs for a consumer, emitted into their own repository over their signature. The one-line
  // conditional fix was written and tested inside the v1.12.0 cut and then REVERTED: measuring it rather
  // than reasoning about it showed it moved a live verdict (product-lifecycle-templates, green with
  // 0 errors and 0 warnings, took a G4 error the moment the expected INDEX changed), and v1.12.0's governing
  // invariant is that no existing verdict moves. This release schedules the migration that makes it
  // safe: G4 caps the exact legacy rendering at warn until Standard 0.14.
  const dir = mkdtempSync(path.join(tmpdir(), "genidx-selfvalidate-"));
  try {
    writeFileSync(path.join(dir, "library.json"), JSON.stringify({ name: "consumer", version: "0.1.0", tier: "universal" }));
    const consumer = renderIndex(loadPlugin(dir));
    assert.match(consumer, /Self-validating: `npx agent-skills-toolkit \.`/, "a consumer gets a command it actually has");
    assert.ok(!consumer.includes("node scripts/check.mjs"), "and is no longer told to run a program it does not install");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a composite row renders only its surviving fragments, still ending in one period", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "genidx-composite-"));
  try {
    writeFileSync(path.join(dir, "library.json"), '{ "name": "composite", "version": "0.1.0" }\n');
    writeFileSync(path.join(dir, "CHANGELOG.md"), "# changelog\n"); // ships CHANGELOG but no RELEASE-NOTES
    const md = renderIndex(loadPlugin(dir));
    assert.match(md, /- \[`CHANGELOG\.md`\]\(CHANGELOG\.md\) - full technical history\.$/m, "row ends after the surviving fragment");
    assert.ok(!md.includes("RELEASE-NOTES"), "must not assert an absent RELEASE-NOTES.md");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// --- Round-4 adversarial review, Finding 3 (single-source-of-truth still not real): gen-index.mjs once kept
// its own copy of the level names, so its text could differ from the README guard's without any test catching
// it. The generator writes no level now (ADR 0067), but index-drift (G4) still asks it for the old line, so
// the names still have to come from the one shared module.

test("gen-index.mjs takes the old level names from the shared retired-tier.mjs module, not a local copy", () => {
  const src = readFileSync(path.resolve(HERE, "../../scripts/generators/gen-index.mjs"), "utf8");
  assert.ok(!/const\s+TIER_(LABEL|NAME)\s*=/.test(src), "gen-index.mjs must not define its own mapping");
  assert.match(src, /from\s+["']\.\.\/lib\/retired-tier\.mjs["']/, "gen-index.mjs must import from scripts/lib/retired-tier.mjs");
});

const indexFor = (library, retiredTier) => {
  const dir = mkdtempSync(path.join(tmpdir(), "genidx-tier-"));
  try {
    writeFileSync(path.join(dir, "library.json"), JSON.stringify(library));
    return renderIndex(loadPlugin(dir), retiredTier);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

test("renderIndex writes no level line, whatever library.json says about a tier", () => {
  const library = { name: "t", version: "0.1.0", standard: "0.17" };
  const without = indexFor(library);
  assert.match(without, /^Standard 0\.17\. Version 0\.1\.0\. Self-validating: /m, "the rest of that line stays");
  for (const tier of [...TIER_ORDER, "banana", null]) {
    assert.equal(indexFor({ ...library, tier }), without, `tier ${JSON.stringify(tier)}`);
  }
});

test("renderIndex writes the old level line only for a caller that names the level, byte for byte", () => {
  // Literal text on purpose. An INDEX.md made by v1.24.0 holds these bytes, so a renamed level would make
  // every such file count as drift.
  const library = { name: "t", version: "0.1.0", standard: "0.17" };
  const without = indexFor(library);
  for (const [tier, words] of [["universal", "Bronze (universal)"], ["convergent", "Silver (convergent)"], ["advanced", "Gold (advanced)"]]) {
    assert.equal(indexFor(library, tier), without.replace("Standard 0.17.", () => `**Tier:** ${words}. Standard 0.17.`), tier);
    assert.ok(words.startsWith(TIER_NAME[tier]), "the literal and the shared name agree");
  }
  // The field is somebody's own JSON. An object cannot be a key, a list with a level in it reads like one, and every
  // object in this language has a "constructor".
  for (const odd of ["banana", "constructor", ["advanced"], { toString: null }, 5, null]) {
    assert.equal(indexFor(library, odd), without, `${JSON.stringify(odd)} was never a level, so it writes nothing`);
  }
});

test("a section with no surviving row loses its heading, and the file ends in one newline", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "genidx-bare-"));
  try {
    // library.json is required to load, and is itself a manifest row, so only the docs section empties.
    writeFileSync(path.join(dir, "library.json"), '{ "name": "bare", "version": "0.1.0" }\n');
    const md = renderIndex(loadPlugin(dir));
    assert.ok(md.includes("## Manifests"), "manifests survive via library.json");
    assert.ok(!md.includes("## Documentation and governance"), "empty docs section drops its heading");
    assert.match(md, /[^\n]\n$/, "file ends with exactly one trailing newline");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
