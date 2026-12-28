// what-it-is:   the words that the retired quality levels left behind, and where one of them may still stand
// what-it-does: finds a retired term in a text, reads the markers of dated records, and holds the allowlist
// why:          the tiers are retired (ADR 0067). A page or a script that names one again tells a reader that a
//               plugin still has a level
// used-by:      tests/unit/retired-terms.test.mjs. It uses only what Node ships and does nothing on import,
//               so a scan outside this repository can read the same list
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

// ---------------------------------------------------------------------------------------------------------------
// 1. The terms
// ---------------------------------------------------------------------------------------------------------------

/**
 * One word in each form that a page, a file name or an identifier gives it: gold, Gold, GOLD, potemkinGold, GOLD_SET,
 * %20gold. A longer word that only holds the letters is not a hit: golden, frontier.
 */
const word = (w, endings = "s?") => {
  const cap = w[0].toUpperCase() + w.slice(1), up = w.toUpperCase();
  return `(?:(?:(?<=%[0-9A-Fa-f]{2})|(?<![A-Za-z]))${w}${endings}(?![a-z])|${cap}${endings}(?![a-z])|(?<![A-Z])${up}S?(?![A-Z]))`;
};
const MEDAL = new RegExp([word("bronze"), word("silver"), word("gold"), word("medal")].join("|"), "g");
const TIER = new RegExp(word("tier", "(?:s|ed|ing|less)?"), "g");
const CONVERGENT = new RegExp(word("convergent", ""), "g");
// "universal" and "advanced" are ordinary words too, so they count only beside a word that makes a level of them.
// "Advanced Skill Library Standard" is the name of the Standard.
const LEVEL = new RegExp(`(?:${word("universal", "")}|${word("advanced", "")})(?!\\s+Skill Library)`, "g");
// What may stand between two words of one term in prose, in a link and in a name. A line end becomes a run of spaces.
const NEAR = "(?:[ \\t]*[*_`\"'()+-]){0,4}[ \\t]*";
const RATED = "(?:tiers?|graded?|conform[a-z]*)";
const LEVEL_AFTER = [
  new RegExp(`^${NEAR}(?:[a-z]+[ \\t-])?(?:tiers?|levels?|grade[sd]?|checks?|rules?|errors?|findings?|requirements?|blockers?|badges?|gates?|plugins?)(?![a-z])`, "i"),
  new RegExp(`^[^.\\n]{0,40}(?<![a-z])${RATED}(?![a-z])`, "i"),
  new RegExp(`^${NEAR}[USG]\\d`), // "Universal (`U1-U9`)"
];
const LEVEL_BEFORE = new RegExp(`(?<![a-z])${RATED}(?![a-z])[^.\\n]{0,40}$`, "i");
const CLAIM_BEFORE = new RegExp(`(?<![a-z])(?:at|declar(?:es?|ed|ing)|earn(?:s|ed|ing)?|reach(?:es|ed|ing)?|claim(?:s|ed|ing)?|rat(?:ed|es|ing)|gate)${NEAR}$`, "i");
// Two levels in one breath: "from Universal to Advanced", "Universal, Convergent". In lower case only a step from one to
// the other counts, because "universal and advanced" is ordinary English.
const NAMES = "(?:universal|convergent|advanced|bronze|silver|gold)(?![a-z])";
const STEP = "(?:to|->|into)", JOIN = `(?:${STEP}|,|/|and|or|through)`;
const pair = (join) => [new RegExp(`^${NEAR}${join}${NEAR}${NAMES}`, "i"), new RegExp(`(?<![a-z])${NAMES}${NEAR}${join}${NEAR}$`, "i")];
const [STEP_AFTER, STEP_BEFORE] = pair(STEP), [PAIR_AFTER, PAIR_BEFORE] = pair(JOIN);
const OR_HIGHER = new RegExp(`^${NEAR}(?:or|and)[ \\t]+(?:higher|lower|above|below|up)(?![a-z])`, "i");
// A capital letter inside a sentence, in brackets or in quotes makes a name of the word. "Universal" is a name there
// unless it begins a longer one, such as "Universal Windows Platform". "Advanced" is also the label of a tab, a menu or a
// section in many programs. So it is a level only where the word stands alone, as in "(Advanced)", "is Advanced." and
// "Advanced 0/0", or before a word that the old pages used with it. After "open", "click" or "go to" it is a label, and so
// it is right after the word "settings" or "menu", as in "Go to Settings, then Advanced".
const MID_SENTENCE = /(?:[a-z0-9,;:/][ \t]+[*_`"'(]{0,3}|[("/])$/;
const LONGER_NAME = /^[ \t]+(?!(?:SHOULD|MUST|MAY)(?![A-Za-z]))[A-Z]/;
const ALONE = /^[*_`"']{0,3}(?:$|[.,;:)\]|/]|[ \t]+(?:[(|\d]|\/[ \t]*\d|with[ \t]+\d|-[ \t]|(?:set|band|floor|bar|rung|ladder|requirements?|capabilit(?:y|ies)|hooks?|components?|SHOULD|MUST)(?![a-z])))/;
const LABEL_BEFORE = /(?<![a-z])(?:open|click|choose|select|press|tap|see|expand|under|tab|menu|panel|section|heading|button)[ \t]+[*_`"'(]{0,3}$|(?<![a-z])(?:go to(?![a-z])[^.\n]*|(?:settings|preferences|options|menu)[*_`"')]*[ \t]*[,:/]?[ \t]*(?:(?:and|then|to)[ \t]+){0,3})[*_`"'(]{0,3}$/i;
const namesLevel = (w, before, after) => MID_SENTENCE.test(before) && !LABEL_BEFORE.test(before) && (/^u/i.test(w) ? !LONGER_NAME.test(after) : ALONE.test(after));
const isCell = (before, after) => /\|[ \t]*$/.test(before) && /^[ \t]*\|/.test(after);
const isLevel = (w, before, after) =>
  LEVEL_AFTER.some((re) => re.test(after)) || LEVEL_BEFORE.test(before) || STEP_AFTER.test(after) || STEP_BEFORE.test(before) || OR_HIGHER.test(after) ||
  (/^[A-Z]/.test(w) && (CLAIM_BEFORE.test(before) || PAIR_AFTER.test(after) || PAIR_BEFORE.test(before) || namesLevel(w, before, after) || isCell(before, after)));

/**
 * The same text with the same length, in which a line end inside a paragraph is a space, and so is the comment sign
 * or the quote sign of the next line. A term that a line end splits is found this way.
 */
export const flow = (text) => text.replace(/\r?\n[ \t]*(?:(?:\/\/+|\*|#+|>+)(?=[ \t]))?[ \t]*(?=\S)/g, (m) => " ".repeat(m.length));

/**
 * Every retired term in one text, in order: { index, end, word, kind }. "grade" alone is no term, because the report
 * format uses the word.
 */
export function termsIn(text) {
  const flat = flow(text), found = [];
  const add = (kind, re, holds = () => true) => {
    for (const m of flat.matchAll(re)) {
      const index = m.index, end = index + m[0].length;
      if (holds(m[0], flat.slice(Math.max(0, index - 60), index), flat.slice(end, end + 60))) found.push({ index, end, word: m[0], kind });
    }
  };
  add("medal", MEDAL);
  add("tier", TIER);
  add("level", CONVERGENT);
  add("level", LEVEL, isLevel);
  return found.sort((a, b) => a.index - b.index);
}

// ---------------------------------------------------------------------------------------------------------------
// 2. What is history
// ---------------------------------------------------------------------------------------------------------------

/** The internal pages that are kept up to date. Everything else below docs/internal/ is a frozen record. */
export const LIVING_INTERNAL = ["docs/internal/RELEASE.md", "docs/internal/STATUS.md", "docs/internal/roadmap.md", "docs/internal/DESIGN.md"];
/** The pages in which a block may be marked as a dated record. */
export const MARKED_PAGES = ["docs/internal/STATUS.md", "docs/internal/roadmap.md", "docs/internal/DESIGN.md"];
/** The guard itself: it has to spell what it looks for. */
export const GUARD_FILES = ["tests/unit/_retired-terms.mjs", "tests/unit/retired-terms.test.mjs"];
/** The last version that had tiers. A section about it, or about an older one, is history in the two files below. */
const LAST_WITH_TIERS = [1, 24, 0];
const BY_VERSION = ["CHANGELOG.md", "RELEASE-NOTES.md"];

const isRecord = (file) => (file.startsWith("docs/internal/") && !LIVING_INTERNAL.includes(file)) || /(?:^|\/)package-lock\.json$/.test(file);
const BINARY = /\.(?:png|jpe?g|gif|webp|avif|ico|woff2?|ttf|otf|zip|gz|tgz|pdf|pptx|docx|xlsx|mp4|webm)$/i;

/** The text with the lines from `from` up to `to` emptied, so that every line number stays right. */
const without = (lines, blocks) => lines.map((line, i) => (blocks.some(([from, to]) => i >= from && i < to) ? "" : line)).join("\n");

/** The blocks of a changelog or of release notes that are about a version with tiers. */
function oldSections(lines) {
  const heads = lines.flatMap((line, i) => (/^## /.test(line) ? [i] : []));
  return heads.flatMap((from, n) => {
    const v = /^## \[?(\d+)\.(\d+)\.(\d+)\]?(?=\s|$)/.exec(lines[from])?.slice(1).map(Number);
    if (!v) return [];
    const newer = v[0] - LAST_WITH_TIERS[0] || v[1] - LAST_WITH_TIERS[1] || v[2] - LAST_WITH_TIERS[2];
    return newer > 0 ? [] : [[from, heads[n + 1] ?? lines.length]];
  });
}

/**
 * The section about the version that retires the tiers, as [first line, line after the last], or null when the file has
 * none yet. It is the lowest one that is not about a version 0 or 1. So it is found while it has no number, after the
 * release has given it one, and when later versions stand above it.
 */
function retiringSection(lines) {
  const heads = lines.flatMap((line, i) => (/^## /.test(line) ? [i] : []));
  const n = heads.findLastIndex((i) => !/^## \[?[01]\.\d/.test(lines[i]));
  return n === -1 ? null : [heads[n], heads[n + 1] ?? lines.length];
}

// ---------------------------------------------------------------------------------------------------------------
// 3. The markers of a dated record
// ---------------------------------------------------------------------------------------------------------------

const OPEN = /^<!-- dated record: (\d{4}-\d{2}-\d{2}) -->$/;
const CLOSE = "<!-- end of dated record -->";
const HOW_TO_MARK = "Write `<!-- dated record: YYYY-MM-DD -->` on a line of its own before the record and `<!-- end of dated record -->` on a line of its own after it.";

const isDate = (d) => { const t = new Date(`${d}T00:00:00Z`); return !Number.isNaN(t.getTime()) && t.toISOString().startsWith(d); };

/** How many letters have to change to make `b` of `a`. */
function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

/**
 * A line that was meant as a marker and is not one: a slip in a word, a space too few, a missing sign, a wrong date,
 * other text on the same line. The words are compared without signs and digits, so that no slip hides in those.
 * A page may explain the markers: what stands between backticks marks nothing and is left alone.
 */
function isBrokenMarker(source) {
  const line = source.replace(/`[^`]*`/g, "");
  if (!/<!|<-|->/.test(line)) return false;
  if (/dated[\s_-]*record/i.test(line)) return true;
  if (!/^[ \t]*<[!-]/.test(line)) return false; // an arrow in a diagram ends in the same sign
  const letters = line.toLowerCase().replace(/[^a-z]/g, "");
  return ["datedrecord", "endofdatedrecord"].some((want) => Math.abs(letters.length - want.length) <= 5 && distance(letters, want) <= 5);
}

/** The marked blocks of one page as [first line, line after the last], and what is wrong with its markers. */
export function markersIn(text) {
  const blocks = [], problems = [];
  let open = null;
  text.split(/\r?\n/).forEach((line, i) => {
    const date = OPEN.exec(line)?.[1];
    if (date && isDate(date)) {
      if (open !== null) problems.push({ line: i + 1, what: `a marker opens a dated record inside the one that line ${open + 1} opens` });
      open = i; // so that a wrong pair hides as little as it can
    } else if (line === CLOSE) {
      if (open === null) problems.push({ line: i + 1, what: "a marker closes a dated record that no marker opens" });
      else blocks.push([open, i + 1]);
      open = null;
    } else if (isBrokenMarker(line)) problems.push({ line: i + 1, what: `this line looks like a marker of a dated record and is none: ${line.trim().slice(0, 80)}` });
  });
  if (open !== null) problems.push({ line: open + 1, what: "a marker opens a dated record that no marker closes" });
  return { blocks, problems };
}

// ---------------------------------------------------------------------------------------------------------------
// 4. The scan
// ---------------------------------------------------------------------------------------------------------------

const list = (x) => (Array.isArray(x) ? x : [x]);
/** The spaces of an allowed text stand for any space, so that a line may end inside it. */
const asPattern = (t) => (t instanceof RegExp ? new RegExp(t.source, `${t.flags.replace("g", "")}g`)
  : new RegExp(t.split(/\s+/).map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s+"), "g"));

/**
 * Reads the given files, each { file, text }, and returns
 *   findings  a retired term that no entry allows: { file, line, word, kind, excerpt }. Line 0 is the file's own name.
 *   markers   what is wrong with a marker: { file, line, what }
 *   idle      each part of an entry that allows nothing: a file, or a text
 * An entry allows a term only where the term stands inside the allowed text. A second one on the same line counts.
 * An entry with `only: RETIRING` allows it in one section of the file, the one about the version that retires the tiers.
 * Such an entry is never idle. People still write that section, and a sentence that they leave out is no mistake.
 */
export function scan(files, allow = ALLOW) {
  const entries = allow.map((e) => ({
    only: e.only,
    files: list(e.file).map((f) => ({ f, used: false })),
    texts: list(e.text).map((t) => ({ t, re: asPattern(t), used: false })),
  }));
  const findings = [], markers = [];
  for (const { file, text } of files) {
    if (GUARD_FILES.includes(file)) continue;
    const { blocks, problems } = markersIn(text);
    if (MARKED_PAGES.includes(file)) markers.push(...problems.map((p) => ({ file, ...p })));
    else for (const [i, line] of text.split(/\r?\n/).entries()) if (OPEN.test(line) || line === CLOSE || isBrokenMarker(line)) markers.push({ file, line: i + 1, what: `a marker of a dated record works only in ${MARKED_PAGES.join(", ")}` });
    if (isRecord(file)) continue;
    const mine = entries.flatMap((e) => { const f = e.files.find((x) => (x.f instanceof RegExp ? x.f.test(file) : x.f === file)); return f ? [{ f, texts: e.texts, only: e.only }] : []; });
    const lines = text.split("\n");
    const current = MARKED_PAGES.includes(file) ? without(lines, blocks) : BY_VERSION.includes(file) ? without(lines, oldSections(lines)) : text;
    const section = mine.some((e) => e.only) ? retiringSection(lines) : null;
    for (const [part, first] of [[file, 0], [current, 1]]) {
      const hits = termsIn(part);
      if (!hits.length) continue;
      const flat = flow(part);
      const starts = [0]; // where each line begins, to turn the section into positions
      for (const line of part.split("\n")) starts.push(starts.at(-1) + line.length + 1);
      const inside = (only, m) => !only || (first === 1 && section !== null && m.index >= starts[section[0]] && m.index < starts[section[1]]);
      const allowed = mine.flatMap(({ f, texts, only }) => texts.flatMap((t) => [...flat.matchAll(t.re)].filter((m) => inside(only, m)).map((m) => ({ f, t, from: m.index, to: m.index + m[0].length }))));
      for (const h of hits) {
        const by = allowed.filter((a) => a.from <= h.index && a.to >= h.end);
        for (const a of by) a.f.used = a.t.used = true;
        if (by.length) continue;
        findings.push({ file, line: first && part.slice(0, h.index).split("\n").length, word: h.word, kind: h.kind, excerpt: flat.slice(Math.max(0, h.index - 60), h.end + 60).replace(/\s+/g, " ").trim() });
      }
    }
  }
  const idle = entries.filter((e) => !e.only).flatMap((e) => [...e.files.filter((f) => !f.used).map((f) => `the file ${f.f} in the entry for ${allowName(e)}`), ...e.texts.filter((t) => !t.used).map((t) => `the text ${t.t} in the entry for ${allowName(e)}`)]);
  return { findings, markers, idle };
}
const allowName = (e) => `${e.files[0].f}: ${e.texts[0].t}`;

/** The text files that git tracks, or the given ones, each { file, text }. A folder without git stops the scan. */
export function readFiles(root, names = execFileSync("git", ["-C", root, "ls-files", "-z"], { encoding: "utf8", maxBuffer: 1 << 27 }).split("\0").filter(Boolean)) {
  return names.filter((f) => existsSync(path.join(root, f))).map((file) => {
    if (BINARY.test(file)) return { file, text: "" }; // its name is still read
    const text = readFileSync(path.join(root, file), "utf8");
    if (text.includes("\0")) throw new Error(`${file} is not UTF-8 text, so nobody can look for a retired term in it. Save it as UTF-8, or add its ending to BINARY in tests/unit/_retired-terms.mjs.`);
    return { file, text };
  });
}

/** What to write in place of each kind of term. */
const INSTEAD = {
  medal: "Say what ran and what came out: \"passes the 13 core rules\", or \"passes with every house rule on\" (--profile house).",
  tier: "A plugin has no tier. Say which rules it runs: the core rules, and the house rules that its askit.config.json selects.",
  level: "There are two kinds of rules: core rules, which every plugin runs, and house rules, which a plugin selects. Name the kind, or the rule by its ID.",
};

/** The message of a failure: what stands where, what to write in its place, and what to do when the word has to stay. */
export function explain({ findings, markers = [], idle = [] }) {
  const out = [];
  if (findings.length) {
    out.push("The quality tiers are retired (ADR 0067), and these places name one:");
    out.push(...findings.map((f) => (f.line ? `  ${f.file}:${f.line}: "${f.word}" in: ${f.excerpt}` : `  ${f.file}: "${f.word}" in the name of the file`)));
    out.push("Write this in its place:", ...[...new Set(findings.map((f) => f.kind))].map((k) => `  ${INSTEAD[k]}`));
    out.push("If the text has to name the old field, an old record or another meaning of the word, add an entry with a reason to ALLOW in tests/unit/_retired-terms.mjs.");
    if (findings.some((f) => MARKED_PAGES.includes(f.file))) out.push(`If it is a dated record, mark it. ${HOW_TO_MARK}`);
  }
  if (markers.length) out.push("The markers of dated records are wrong here:", ...markers.map((m) => `  ${m.file}:${m.line}: ${m.what}`), HOW_TO_MARK);
  if (idle.length) out.push("These parts of ALLOW in tests/unit/_retired-terms.mjs allow nothing any more. Take them out:", ...idle.map((i) => `  ${i}`));
  return out.join("\n");
}

// ---------------------------------------------------------------------------------------------------------------
// 5. The allowlist
// ---------------------------------------------------------------------------------------------------------------

// How to add an entry: name the file, the smallest text that has to stay, and the reason. A text allows only the
// term inside it, so a second term on the same line still fails. An entry is wide in its files or loose in its text,
// and never both: a folder as the file goes with one fixed form of words. A part that allows nothing fails the test.
// CHANGELOG.md and RELEASE-NOTES.md grow with each version. A loose text there gets `only: RETIRING`, so that it holds for
// one section and may allow nothing there. A later version that has to name the old field, for example to remove
// `tierRetirementNotice`, gets an entry of its own with the exact text.

const ADR_0043 = "0043-bronze-scaffold-defaults-a-minimal-native-manifest.md";
const ADR_0063 = "0063-an-advisory-layer-beside-the-tier-and-a-health-number-that-never-enters-it.md";
const ADR_0064 = "0064-the-vendors-plugin-eval-is-beside-askits-tier-not-versus.md";
const ADR_0067 = "0067-retire-the-tiers-core-rules-for-everyone-house-rules-by-choice.md";
const IS_A_RECORD = "the title or the file name of a record, which keeps its name";
const THE_MOVE = "tells the author of a plugin that still has the field what to do with it";
const THE_CODE = "the code that reads or names a leftover field, an old waiver, an old INDEX.md or an old report";
const OLD_ADDRESS = "an old address or an old command that other repositories still use";
const OTHER_MEANING = "another meaning of the word";
const FIXTURE_NAME = "the name of a test fixture";
const OLD_REPORT = "the format of the reports up to 1.24.0, which is frozen";
/** The value of `only`: the entry holds in the section about the version that retires the tiers, and in no other. */
export const RETIRING = "the version that retires the tiers";
/** The field with a value, as a library.json, a component header or a test writes it. */
const FIELD = /\\?["']?\btier\\?["']?: ?(?:\\?["'](?:[a-z]*|ADVANCED|Gold)\\?["']|(?:universal|convergent|advanced|none|null)\b)/;
/** The word itself, for a file whose subject is the leftover field. The medals and the level names still fail there. */
const TIER_WORD = /tier(?:s|ed|less)?/i;

export const ALLOW = [
  // --- records, wherever a page cites them ---
  { file: ["docs/internal/DESIGN.md", "docs/internal/roadmap.md", "docs/explanation/core-and-house-rules.md", "docs/reference/rules.md", "scripts/gen-rules.mjs", "STANDARD.md"], text: [ADR_0067, "retire the tiers)"], why: IS_A_RECORD },
  { file: ["CHANGELOG.md", "docs/internal/roadmap.md"], text: [ADR_0067, "ADR 0067 (retire the tiers: core rules for everyone"], why: IS_A_RECORD },
  { file: ["docs/internal/roadmap.md", "docs/reference/health-score.md", "scripts/advisory/README.md"], text: ADR_0063, why: IS_A_RECORD },
  { file: ["docs/internal/roadmap.md", "docs/explanation/comparison.md"], text: ADR_0064, why: IS_A_RECORD },
  { file: ["docs/explanation/limitations.md", "tests/unit/check-parity.test.mjs"], text: ADR_0043, why: IS_A_RECORD },
  { file: ["scripts/advisory/adv4-substance.mjs", "scripts/lib/health-score.mjs"], text: "the tier certifies file shape", why: IS_A_RECORD },
  { file: ["scripts/gha-action-outputs.mjs", "scripts/lib/findings.mjs"], text: "(F-011, the grader config drags the tier down)", why: IS_A_RECORD },
  { file: "docs/internal/roadmap.md", text: "plan_retire-the-tiers", why: IS_A_RECORD },
  { file: ["docs/reference/standard-coverage.md", "scripts/gen-standard-coverage.mjs"], text: "'sec 7.3 HISTORY.md at Silver+ - Demote to SHOULD", why: "a quotation from ADR 0059 (every MUST maps to a check)" },

  // --- the living internal pages, outside their dated records ---
  { file: "docs/internal/DESIGN.md", text: "**Tiers are retired.**", why: "says that the design below is history" },
  { file: "docs/how-to/drop-the-tier.md", text: ["` at Gold`", "`Guide at Gold.md`"], why: "quotes a part of an old message, which the check still compares" },
  { file: "docs/internal/STATUS.md", text: "`universal-checks.md` had stopped at `U13`", why: "what an old release corrected in a page that is gone" },
  { file: "docs/internal/roadmap.md", text: ["its subject ended when the tiers were retired", "the tiers are retired.**", "that made the `tier` field optional", "is moot since the tiers were retired", "The tiers were retired in December 2026"], why: "says which plans ended with the tiers" },

  // --- the Standard: its notes on earlier editions, and the clause about a leftover field ---
  { file: "STANDARD.md", text: ["**the tiers are retired, and a plugin conforms", "Bronze, Silver and Gold (Universal, Convergent and Advanced) leave this Standard", "less than Bronze asked for", "A `tier` that is still in a file has no meaning", "lose only their words about tiers", "Only its words about tiers changed"], why: "the note on edition 0.19, which retires them" },
  { file: "STANDARD.md", text: ["**declaring a tier becomes optional", "A `library.json` without `tier` is complete", "that still declares a tier is held to", "The tiers themselves are retired"], why: "the note on edition 0.18" },
  { file: "STANDARD.md", text: ["while its gate reported Gold**", "would have lost a tier to it", "the four Silver checks", "The Universal checks are now `U1-U9`", "added to the Universal tier"], why: "the notes on editions 0.11 to 0.17" },
  { file: "STANDARD.md", text: ["the tier-inclusion statement", "(`mermaid-valid`, Bronze -", "(`docs-presence`) at Gold", "The Gold checks are now", "(name/version/tier) is now REQUIRED at every tier", "version all tiers; HISTORY required Silver+, recommended Bronze", "graded Bronze/Silver/Gold - a grade", "tier-reporting format", "now REQUIRED at every tier", "the 2.5 Bronze cell", "**Gold criteria frozen", "Appendix A Gold item resolved", "tier requirements (2.5)"], why: "the notes on editions 0.2 to 0.10" },
  { file: "STANDARD.md", text: ["Gold (Advanced) requirement set frozen", "the tiers are retired, and Section 2.6", "a blanket Convergent MUST", "(v1 reports the tier, does not brand it)", "which rules ran, and no tier"], why: "the dated decisions of Appendix A" },
  { file: "STANDARD.md", text: ["A `tier` that is still in `library.json`", "**A leftover `tier`.**", "could have a `tier`. Tiers are retired"], why: THE_MOVE },

  // --- the changelog and the release notes: the one version that retires the tiers ---
  { file: ["CHANGELOG.md", "RELEASE-NOTES.md"], only: RETIRING, text: TIER_WORD, why: "the section about the version that retires them says what went and what to do" },
  { file: ["CHANGELOG.md", "RELEASE-NOTES.md"], only: RETIRING, text: [/Bronze, Silver,? (?:and|or) Gold/, /Universal, Convergent,? (?:and|or) Advanced/, "UNIVERSAL_CHECKS_REL", "If your tier was the highest one, `advanced`", "asks for less than Bronze did", "asked for all three from Silver up", "names Bronze or Silver", "- Advanced (Gold)\"", "\"tier universal\"", "**Tier:** Gold (advanced).", "/reference/universal-checks/", "/reference/silver-checks/", "/reference/gold-checks/", "/how-to/climb-from-bronze-to-silver/", "/tutorials/climb-to-gold/", "/tutorials/start-a-plugin-and-reach-bronze/"], why: "the same section, where it names an old level or an old address" },
  { file: "RELEASE-NOTES.md", text: "Entries for 1.24.0 and earlier speak of tiers, which are retired", why: "the header says how to read the older notes" },

  // --- pages that tell a reader what to do with a leftover field ---
  { file: "docs/how-to/drop-the-tier.md", text: TIER_WORD, why: "the page about the move" },
  { file: "docs/how-to/drop-the-tier.md", text: "from a Bronze, Silver or Gold tier", why: "a search for the old words has to find the page about the move" },
  { file: ["README.md", "QUICKSTART.md", "docs/explanation/core-and-house-rules.md", "docs/explanation/document-map.md", "docs/how-to/README.md", "docs/how-to/add-house-rules.md", "docs/how-to/adopt-a-foreign-repo.md", "docs/how-to/run-the-gate-in-github-actions.md", "docs/reference/gate-config.md", "docs/reference/rules.md", "docs/tutorials/start-a-plugin.md", "scripts/gen-rules.mjs", "scripts/lib/run-result.mjs", "skills/askit-evaluate/SKILL.md", "skills/askit-migrate/SKILL.md", "site/scripts/route-manifest.txt"], text: ["drop-the-tier", "[Drop the tier]", "[drop the tier]"], why: "the link to the page about the move" },
  { file: "README.md", text: "Does your `library.json` still have a `tier`?", why: THE_MOVE },
  { file: "QUICKSTART.md", text: "A `library.json` that still has a `tier` changes nothing", why: THE_MOVE },
  { file: "docs/explanation/core-and-house-rules.md", text: ["sorted its rules into three tiers", "A tier read like a quality award", "still has a `tier`, it chooses no rules any more"], why: "the section on why they went" },
  { file: "docs/how-to/README.md", text: "moving a plugin from a tier to the core rules", why: THE_MOVE },
  { file: "docs/how-to/add-house-rules.md", text: "That file has no `tier`", why: THE_MOVE },
  { file: "docs/how-to/adopt-a-foreign-repo.md", text: "a `library.json` with a `tier`", why: THE_MOVE },
  { file: "docs/how-to/run-the-gate-in-github-actions.md", text: "a plugin that still has a `tier`", why: THE_MOVE },
  { file: "docs/reference/gate-config.md", text: ["For a plugin with a `tier`, this page", "In 1.24.0 the `tier` still switches", "A `tier` in `library.json` switches no rule on or off: tiers are retired", "when `library.json` had a `tier`", "that still has a `tier`"], why: THE_MOVE },
  { file: ["docs/reference/rules.md", "scripts/gen-rules.mjs"], text: [/`library\.json\\?` still has a \\?`tier\\?`/, "Plugins that still declare a tier", "Tiers (Bronze, Silver and Gold) are retired", /checks a plugin against its \\?`tier\\?`/], why: THE_MOVE },
  { file: "docs/tutorials/start-a-plugin.md", text: ["You may see a `tier` field in older plugins", "The tiers are retired, so leave it out"], why: THE_MOVE },
  { file: "skills/askit-migrate/SKILL.md", text: "If the file has a `tier` field, it has no effect any more", why: THE_MOVE },
  { file: ["skills/askit-evaluate/SKILL.md", "agents/askit-evaluator.md", "skills/askit-evaluate/references/report-format.md"], text: ["`tierRetirementNotice`", "`library.json` still has a `tier`", "the tier switches no"], why: THE_MOVE },

  // --- pages with a dated table, an old example or another meaning ---
  { file: "docs/reference/family-registry.md", text: [/\| (?:Universal|Convergent|Advanced) \| (?:Universal|Convergent|Advanced) \| \d+ \| \d+ \| \d+ \| \d/, "Tier distribution across graded members: Advanced 2, Convergent 2, Universal 1, none 1.", "declares Advanced (Gold) and earns Convergent (Silver) at its pinned sha", "declares no tier at all", "with no tier ceiling"], why: "the dated run of 2026-09-01 and the text about it" },
  { file: "docs/reference/health-score.md", text: ["Clean Bronze plugin plus an unparseable", "Tier-computation edge case (one Convergent error)", "Tier-computation edge case (one Universal error)", "Tier-computation edge case (one Gold error)", "`16-history-missing-at-silver`", "Missing `HISTORY.md` at Silver", "deserving their declared tier"], why: "labels that were fixed before the measurement" },
  { file: "docs/explanation/comparison.md", text: ["score + badge tiers", "score, no tiers", "severity tiers", "a tiered score"], why: "what other tools do" },
  { file: "docs/explanation/limitations.md", text: ["three model tiers", "under 1.00 at every tier", "a reviewer of that tier", "a cheap-tier run"], why: `${OTHER_MEANING}: size classes of models` },
  { file: "docs/reference/token-usage-estimates.md", text: ["not model tier", "**Model tier changes", "a Haiku-tier", "by model tier"], why: `${OTHER_MEANING}: size classes of models` },
  { file: "docs/explanation/architecture-internals.md", text: "The multi-tier eval engine", why: `${OTHER_MEANING}: the layers of an engine` },
  { file: "site/src/content/docs/the-standard.md", text: "concept-convergent", why: `${OTHER_MEANING}: the same idea on two agents` },
  { file: "foundation/sources/agent-plugins.md", text: ["a climbable tier ladder", "with no tier, no gate"], why: "a dated reading of another project" },
  { file: ["foundation/synthesis/README.md", "foundation/synthesis/tier-basis.md", "docs/internal/STATUS.md", "skills/askit-capability-gap-analysis/SKILL.md"], text: "tier-basis.md", why: "ADR 0055 (the evidence gets an address) fixes the name of this file" },
  { file: "skills/askit-decision/references/authoring-decisions.md", text: ["a plugin with no declared tier must not be reported", "`tier-report.mjs humanLine()`"], why: "an example from an earlier version, told as history" },
  { file: "skills/askit-standards-watch/examples/pin-historical-2026-05-15.json", text: ["Standard section, tier, since", "docs/reference/universal-checks.md", "the Universal tier claims"], why: "a dated example, kept as it was written" },
  { file: ["docs/explanation/limitations.md", "docs/internal/roadmap.md", "docs/reference/health-score.md", "scripts/advisory/README.md", "scripts/advisory/adv4-substance.mjs", "scripts/check-stale-state.mjs", "scripts/lib/health-calibration.mjs", "scripts/lib/health-constants.mjs", /^tests\//], text: "potemkin-gold", why: FIXTURE_NAME },
  { file: ["scripts/gha-sarif-guard.mjs", /^tests\//], text: "silver-fixture", why: FIXTURE_NAME },

  // --- old addresses, old files and the retired command ---
  { file: ".github/workflows/deploy-pages.yml", text: ["badges/tier.json", "address until tiers were retired"], why: OLD_ADDRESS },
  { file: ["scripts/README.md", "scripts/gen-site-reports.mjs"], text: "tier-report.json", why: OLD_ADDRESS },
  { file: ["scripts/README.md", "scripts/tier-report.mjs", "bin/agent-skills-toolkit.mjs", "package.json", "docs/how-to/install-and-run-via-npm.md", "scripts/checks/self-hosting.mjs", "tests/unit/self-hosting-invocation.test.mjs"], text: /tier-report(?:\.mjs)?(?!\.json)/, why: OLD_ADDRESS },
  { file: "scripts/tier-report.mjs", text: ["tiers are retired (ADR 0067)", "plugins no longer have a tier (ADR 0067)"], why: OLD_ADDRESS },
  { file: ["site/scripts/redirects.mjs", "site/scripts/check-redirects.mjs", "site/scripts/route-manifest.txt"], text: ["/tiers/", "/explanation/conformance-and-tiers/", "/how-to/climb-from-bronze-to-silver/", "/reference/universal-checks/", "/reference/silver-checks/", "/reference/gold-checks/", "/tutorials/climb-to-gold/", "/tutorials/start-a-plugin-and-reach-bronze/"], why: OLD_ADDRESS },

  // --- code that still meets a leftover field ---
  { file: ["scripts/check.mjs", "scripts/evaluate.mjs", "scripts/checks/library-json.mjs", "scripts/gha-step-summary.mjs", "scripts/lib/marketplace/evaluate-marketplace.mjs", "scripts/lib/report-render.mjs", "scripts/lib/result-render.mjs", "scripts/lib/run-result.mjs", "schemas/README.md", "schemas/report.v1.json", "schemas/report.v2.json"], text: "tierRetirementNotice", why: THE_CODE },
  { file: ["scripts/check.mjs", "scripts/lib/README.md", "scripts/lib/config.mjs", "scripts/lib/registry.mjs", "scripts/lib/retired-tier.mjs", "scripts/lib/run-result.mjs"], text: "declaresNoTier", why: THE_CODE },
  { file: ["scripts/checks/index-drift.mjs", "scripts/generators/gen-index.mjs", "scripts/lib/README.md", "scripts/lib/config.mjs", "scripts/lib/registry.mjs", "scripts/lib/retired-tier.mjs", "scripts/lib/run-result.mjs"], text: "retired-tier.mjs", why: THE_CODE },
  { file: "bin/agent-skills-toolkit.mjs", text: "Tiers are retired: a \"tier\" in library.json chooses no rules", why: THE_MOVE },
  { file: "scripts/check.mjs", text: ["A library.json that still has a `tier` gets no hint", "`_retired` was the declared tier"], why: THE_CODE },
  { file: "scripts/evaluate.mjs", text: ["whether or not it declares a tier", "when library.json still has a `tier`", "for a plugin with a tier, and older versions", "--target-tier advanced"], why: THE_CODE },
  { file: "scripts/checks/components-mirror.mjs", text: "A component's `tier` is not compared: tiers are retired (ADR 0067)", why: THE_CODE },
  { file: "scripts/checks/index-drift.mjs", text: ["wrote the `tier` of library.json into the file", "whatever library.json says about a tier today", "sameButTheTier", "TIER_ORDER", "some((tier) =>", "norm(render(ctx, tier))", "The tier in library.json decides", "ctx.library?.data?.tier", "The old layout with another tier"], why: THE_CODE },
  { file: "scripts/checks/library-json.mjs", text: "A `tier` is not looked at: tiers are retired", why: THE_CODE },
  { file: "scripts/checks/metadata-placement.mjs", text: "`tier` left both the section and this list when tiers were retired", why: THE_CODE },
  { file: "scripts/check-doc-enumerations.mjs", text: ["docs/reference/universal-checks.md", "\"Bronze - Universal (U1-U9"], why: "the two old lines that the script was written for" },
  { file: "scripts/generators/gen-index.mjs", text: ["Tiers are retired (ADR 0067), so no level is written", "TIER_NAME", "TIER_ORDER", "retiredTier", "the `tier` in library.json is not read", "**Tier:** ${label}"], why: THE_CODE },
  { file: "scripts/generators/gen-manifest.mjs", text: "A `tier` in library.json is not copied. Tiers are retired (ADR 0067)", why: THE_CODE },
  { file: "scripts/gha-sarif-guard.mjs", text: ["An above-tier finding then became", "no finding is above a tier"], why: "a dated correction in the header of the script" },
  { file: "scripts/lib/README.md", text: ["what is left of the retired tiers", "what still reads a retired `tier` field"], why: THE_CODE },
  { file: "scripts/lib/config.mjs", text: ["said nothing about when a tier was declared", "did not mention to a plugin with a tier", "whose library.json still has a `tier`", "the retired tier report"], why: THE_CODE },
  { file: "scripts/lib/eval-run-aggregate.mjs", text: ["`gate.tier` is not on this list", "\", Tier none\""], why: THE_CODE },
  { file: "scripts/lib/gate-args.mjs", text: ["a climb between tiers", "--target-tier", "plugins no longer have a tier (ADR 0067)"], why: "the message for two retired options" },
  { file: "scripts/lib/profiles.mjs", text: "until the tiers were retired (ADR 0067)", why: THE_CODE },
  { file: "scripts/lib/prose-metrics.mjs", text: "declared-tier", why: "a list of words that this project made up, which the script counts in a text" },
  { file: "scripts/lib/report-render.mjs", text: ["### Members that still have a `tier`", "Members that still have a <code>tier</code>"], why: THE_MOVE },
  { file: "scripts/lib/result-render.mjs", text: ["did for a plugin with a tier, and its \"pass\"", "rules that failed above that tier"], why: THE_CODE },
  { file: "scripts/lib/retired-tier.mjs", text: ["what is left of the retired tiers", "a `tier` field", "no `tier` field", "tiers are retired (ADR 0067)", "TIER_ORDER = [\"universal\", \"convergent\", \"advanced\"]", "**Tier:** Gold (advanced).", "TIER_NAME = { universal: \"Bronze\", convergent: \"Silver\", advanced: \"Gold\" }", FIELD, "!Object.hasOwn(Object(data), \"tier\")"], why: THE_CODE },
  { file: "scripts/lib/run-result.mjs", text: ["told it had earned a tier", "Format 1 described tiers", "DROP_THE_TIER_URL", "whose library.json still has a `tier`", "\"Tiers are retired (ADR 0067). The `tier` in library.json"], why: THE_CODE },
  { file: "scripts/lib/suppressions.mjs", text: ["messages named the tier that asked", "a plugin that declared a tier", "REQUIRED at Convergent", /at every tier(?="|\\b)/, "\"Bronze \"", "A Bronze plugin", /"Gold requires"|\\bGold requires\\b/, /"? ?at Gold(?: ?"| it\\b|\\b)/, "a plugin WITHOUT a tier", "Guide at Gold.md", "a plugin without a tier ever saw it", "while the tiers existed"], why: "an old waiver may quote the words that a message had up to 1.24.0" },
  { file: "schemas/README.md", text: ["none has a field about tiers", "while `library.json` still has a `tier`"], why: "says that format 2 has none" },
  { file: "schemas/report.v2.json", text: ["Format 2 has no field about tiers", "library.json still has a 'tier'"], why: "says that format 2 has none" },
  { file: "schemas/report.v1.json", text: ["a scope-specific field (tier,", "written before the tiers were retired", "a target without a tier", "plugin-scope 'tier' is the string", "library.json still has a 'tier'", "\"id\", \"tier\", \"outcome\"", "\"tier\": { \"type\": \"string\", \"enum\": [\"universal\", \"convergent\", \"advanced\"] }"], why: OLD_REPORT },

  // --- tests ---
  { file: /^tests\//, text: FIELD, why: "input: a library.json, an entry or a component header that still has the field" },
  { file: /^tests\/unit\/[^/]+\.mjs$/, text: ["_tierless-plugin.mjs", "retired-tier.mjs", "tierRetirementNotice", "(retire the tiers)", "the tier certifies file shape", "the grader config drags the tier down", "Tiers are retired"], why: "the name of a file, a field or a record that a test reads or cites" },
  {
    file: ["_tierless-plugin", "action-run-step.test", "action-yml.test", "adr-implementation-sites.test", "advisory-corpus-parity.test", "advisory-partition.test", "bin-help.test", "check-machine-outputs.test", "check-readme-version.test", "check-runner.test", "cli-stdout-drain.test", "cli-truth.test", "component-version-mirror.test", "components-mirror.test", "config.test", "craft-review.test", "eval-run-aggregate.test", "eval-run.test", "evaluate.test", "gate-display.test", "gen-index.test", "gen-manifest.test", "gen-result-badge.test", "gen-rules.test", "gen-site-reports.test", "gha-action-outputs.test", "gha-step-summary.test", "health-score.test", "index-drift.test", "library-json.test", "marketplace-scope.test", "metadata-placement.test", "no-level-names.test", "no-tier-in-scaffolds.test", "profile-flag.test", "registry-sync.test", "report-render.test", "report-v1-schema.test", "report-v2-schema.test", "retired-options.test", "retired-tier.test", "sarif-render.test", "self-validation-declaration.test", "standards-watch.test", "text-formats.test", "tier-field-ignored.test", "tier-report.test", "tierless-result.test", "trust-visibility.test"].map((name) => `tests/unit/${name}.mjs`),
    text: TIER_WORD, why: "tests that a leftover field, an old caller or an old command changes nothing, or that no output names a tier",
  },
  { file: /^tests\/unit\/[^/]+\.mjs$/, text: /(?<=["'])(?:universal|convergent|advanced)(?=["'])/, why: "input: a value that the old field could hold, alone between quotes" },
  { file: /^tests\//, text: /\*\*Tier:\*\* (?:Bronze \(universal\)|Silver \(convergent\)|Gold \(advanced\))/, why: "input: the level line of an INDEX.md that an older version wrote" },
  { file: ["tests/unit/gen-index.test.mjs", "tests/unit/tier-field-ignored.test.mjs"], text: /(?<=")(?:Bronze \(universal\)|Silver \(convergent\)|Gold \(advanced\))(?=")/, why: "input: the level line of an INDEX.md that an older version wrote" },
  { file: ["tests/unit/tier-field-ignored.test.mjs", /^tests\/fixtures\/report-format-1\//], text: ["REQUIRED at Convergent+", "Gold requires"], why: "a message as 1.24.0 printed it, which an old waiver may quote" },
  { file: "tests/unit/tier-field-ignored.test.mjs", text: ["(bronze|silver|gold|convergent|universal|advanced)", "Gold (universal)", "took \" at Gold\" out", "Guide at Gold.md", "Guide at Silver.md", "A Bronze plugin", "\"ADVANCED\", \"Gold\", \"\", null", "**Tier:** Platinum (advanced)", "at Gold - G3", "an error at Gold,", "at Gold it is generated"], why: "the words that a leftover field once put into a message or into a file" },
  { file: ["tests/unit/site-redirects.test.mjs", "tests/unit/route-parity-guard.test.mjs"], text: /(?<![\w-])\/?(?:tiers(?:\/|\.html|\.md)|\\\/tiers(?:\\\/|:)|<h1>Tiers<\/h1>)/, why: OLD_ADDRESS },
  { file: "tests/unit/site-redirects.test.mjs", text: [/conformance-and-tiers(?=\/|\.md)/, "climb-from-bronze-to-silver", "universal-checks", "silver-checks", "gold-checks", "climb-to-gold", "start-a-plugin-and-reach-bronze", "drop-the-tier.md"], why: OLD_ADDRESS },
  { file: "tests/unit/retired-tier.test.mjs", text: ["{ universal: \"Bronze\", convergent: \"Silver\", advanced: \"Gold\" }", "TIER_ORDER is universal, convergent, advanced"], why: "the three old names, which an old INDEX.md still shows" },
  { file: "tests/unit/no-level-names.test.mjs", text: ["it had earned Gold", "(bronze|silver|gold|universal|convergent|tiers?|earn(?:s|ed|ing)?|medals?)\\b|\\bAdvanced"], why: "the guard that reads what a person sees of a result" },
  { file: "tests/unit/no-tier-in-scaffolds.test.mjs", text: ["(?:universal|convergent|advanced|bronze|silver|gold)", "(?:bronze|silver|gold|tier)", "tier Bronze with 0 errors"], why: "the guard that reads what an author copies" },
  { file: "tests/unit/report-render.test.mjs", text: ["(tiers?|bronze|silver|gold|universal|convergent|medals?)\\b|\\bAdvanced", "/bronze|silver|gold|tier/", "(bronze|silver|gold|\\w*-?tier)"], why: "tests that a report names no level" },
  { file: "tests/unit/doc-enumerations.test.mjs", text: ["/universal|convergent|advanced|bronze|silver|gold|\\btier/", "never a tier (ADR 0067)"], why: "tests that a message names no level" },
  { file: "tests/unit/doc-enumerations.test.mjs", text: ["**Bronze - Universal (`U1-U9`", "The Gold checks are `G1`", "each Universal check (`U1`"], why: "input: old lines that the script has to judge" },
  { file: "tests/unit/check-readme-version.test.mjs", text: "- **Tier** - Silver (Convergent).", why: "input: an old line that the script leaves alone" },
  { file: "tests/unit/check-release-counts.test.mjs", text: "gate Advanced 0/0", why: "input: a line as old release packets have it" },
  { file: "tests/unit/prose-metrics.test.mjs", text: ["required at every tier (Standard sec 3.10)", "**Bronze (Universal)** - the start line"], why: "input: old sentences that the script measures" },
  { file: "tests/unit/description-score.test.mjs", text: ["the tier, and remediation", "the next tier"], why: "input: an old description that the rule scores" },
  { file: "tests/unit/capability-matrix-drift.test.mjs", text: ["the line read \"An Advanced-tier plugin MUST\"", "synthesis/tier-basis.md"], why: "a line that once fooled the test, and the name of a file" },
  { file: "tests/unit/cli-truth.test.mjs", text: "a folder of loose skills gets a wall of Gold", why: IS_A_RECORD },
  { file: "tests/unit/compatibility-matrix.test.mjs", text: "tierless-result.test.mjs", why: "the name of a test file" },
  { file: "tests/unit/evaluate.test.mjs", text: "The fixture declares the universal tier", why: "says what the leftover field of the fixture used to do" },
  { file: ["tests/unit/potemkin-gold.test.mjs", "tests/unit/report-render-behavioral.test.mjs", "tests/unit/report-render-review.test.mjs"], text: ["assert.equal(\"tier\" in", "the tier in its library.json is not in the report"], why: "tests that a report has no such field" },
  { file: "tests/unit/retired-options.test.mjs", text: ["--target-tier=advanced", "\"--target-tier\", \"gold\""], why: "input: a retired option with an old value" },
  { file: ["tests/unit/eval-run.test.mjs", "tests/unit/evaluate-conditional.test.mjs", "tests/unit/gen-result-badge.test.mjs", "tests/unit/gha-action-outputs.test.mjs", "tests/unit/report-v2-schema.test.mjs"], text: /\bSILVER(?:_FIXTURE)?\b/, why: FIXTURE_NAME },
  { file: "tests/unit/health-score.test.mjs", text: "POTEMKIN_GOLD", why: FIXTURE_NAME },
  { file: /^tests\//, text: ["history-missing-at-silver", /(?:behavioral|release|review)-silver\.expected/], why: FIXTURE_NAME },
  { file: [/^tests\/fixtures\/golden\/report-render\/review-silver\./, "tests/unit/report-render-review.test.mjs"], text: "the self-proving Gold tail", why: "input: a sentence of a stored review" },

  // --- fixtures: input that a test reads. Changing it would change what the test proves ---
  { file: /^tests\/fixtures\/golden\/report-render\/.*\.expected\.(?:md|html)$/, text: [/Tiers are retired \(ADR 0067\)\. The [^ ]*tier[^ ]* in library\.json/, "how-to/drop-the-tier/"], why: "the line that a report prints for a plugin with a leftover field" },
  { file: /^tests\/fixtures\/report-format-1\//, text: ["\"declaredTier\"", "\"earnedTier\"", "\"noTier\"", "\"tierDistribution\"", "\"tierRetirementNotice\"", /"(?:universal|convergent)"/, "at Gold it is generated", "Tiers are retired (ADR 0067). The declared tier still works", "how-to/drop-the-tier/", "plugin-with-tier.json"], why: OLD_REPORT },
  { file: [/^tests\/fixtures\/anti\/[^/]+\/(?:AGENTS\.md|library\.json)$/, /^tests\/fixtures\/golden\/silver-fixture\//, "tests/fixtures/report-format-1/marketplace.json"], text: ["Silver-shaped fixture", "used by the Convergent validation suite", "used to prove the Convergent checks pass"], why: "the description of a fixture, which stored reports quote" },
  { file: "tests/fixtures/golden/minimal-skill/library.json", text: "used to prove the Universal checks pass", why: "the description of a fixture, which stored reports quote" },
  { file: ["tests/fixtures/golden/silver-fixture/.codex-plugin/plugin.json", "tests/fixtures/audit-corpus/potemkin-gold/.codex-plugin/plugin.json"], text: ["\"displayName\": \"Silver Fixture\"", "\"displayName\": \"Potemkin Gold\""], why: FIXTURE_NAME },
  { file: "tests/fixtures/anti/bad-plugin-json/library.json", text: "a Universal plugin whose", why: "the description of a fixture" },
  { file: "tests/fixtures/anti/overclaim-advanced/library.json", text: ["declares tier advanced but is missing", "it fails the Universal tier"], why: "a fixture with a leftover field that claims too much" },
  { file: /^tests\/fixtures\/anti\/tier-disagree\//, text: ["tier-disagree", "frontmatter tier", /library\.json entry says `convergent`/, "S8 tier-mirroring check"], why: "a fixture with two leftover fields that disagree" },
  { file: "tests/fixtures/anti/seeded-defects/simulated-runs/reading-17-cheap.advisory.json", text: "a real cheap-tier run", why: `${OTHER_MEANING}: size classes of models` },
  { file: "tests/fixtures/seeded-defect-keys/privacy-notice-toolkit.key.1.1.0.json", text: "standard.{0,10}tier", why: "a frozen answer key for a measurement" },
  { file: "tests/fixtures/audit-corpus/README.md", text: "(the tier certifies file shape)", why: IS_A_RECORD },
  { file: "tests/fixtures/audit-corpus-labelled/inventory.json", text: ["Clean Bronze plugin plus an unparseable", "Tier-computation edge case (one Convergent error)", "Tier-computation edge case (one Universal error)", "Tier-computation edge case (one Gold error)", "Missing HISTORY.md at Silver"], why: "labels that were fixed before the measurement" },
  { file: "tests/fixtures/claim-citations/pre-fix/foundation/synthesis/captured-phantom-citations.md", text: ["foundation/synthesis/tier-basis.md:74", "Hook | 3.5 (Advanced)"], why: "a captured line, kept as it was" },
];
