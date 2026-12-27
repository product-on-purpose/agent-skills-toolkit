import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { check, linkAddress } from "../../scripts/checks/reference-links.mjs";

function skillCtx(body) {
  const root = mkdtempSync(path.join(tmpdir(), "rl-"));
  const dir = path.join(root, "skills", "s");
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, "SKILL.md"), "x");
  return { root, skills: [{ name: "s", dir, skillMdPath: path.join(dir, "SKILL.md"), body, frontmatter: { name: "s" }, parseError: null }] };
}

test("resolving relative link - no error", () => {
  const ctx = skillCtx("see [ref](references/a.md)");
  mkdirSync(path.join(ctx.skills[0].dir, "references"), { recursive: true });
  writeFileSync(path.join(ctx.skills[0].dir, "references", "a.md"), "hi");
  assert.equal(check(ctx).filter((f) => f.severity === "error").length, 0);
});

test("broken relative link is a U6 error", () => {
  const ctx = skillCtx("see [ref](references/missing.md)");
  const findings = check(ctx);
  assert.ok(findings.some((f) => f.reqId === "U6" && f.severity === "error"));
});

test("http links are ignored", () => {
  const ctx = skillCtx("see [x](https://example.com)");
  assert.equal(check(ctx).length, 0);
});

test("link inside a fenced code block is ignored (U6)", () => {
  const ctx = skillCtx("Example skill:\n\n```yaml\nUse [the template](openapi-template.yaml) as the structure.\n```\n");
  assert.equal(check(ctx).filter((f) => f.severity === "error").length, 0);
});

test("non-http schemes (computer://, file://) are ignored (U6)", () => {
  const ctx = skillCtx("save to [here](computer:///path/to/file.html) or [there](file:///tmp/x.html)");
  assert.equal(check(ctx).filter((f) => f.severity === "error").length, 0);
});

test("a broken link outside a fence is still flagged when fences are present (U6)", () => {
  const ctx = skillCtx("```\n[ignored](inside-fence.md)\n```\n\nsee [real](references/missing.md)");
  const errs = check(ctx).filter((f) => f.severity === "error");
  assert.equal(errs.length, 1);
  assert.ok(/missing\.md/.test(errs[0].message));
});

// Finding 5 (batch-2 C1 triage): a markdown link or a regex written as `inline code` is an authored
// example of syntax, not a live reference. stripFences handled ``` fences; this is the inline-code case
// the C1 plugins are full of (`[text](path)`, `[file.md](link)`, regexes like `[^'"]+`).
test("a link inside an inline code span is ignored (U6)", () => {
  const ctx = skillCtx("Extract markdown links with the pattern `[text](path)` as shown.");
  assert.equal(check(ctx).filter((f) => f.severity === "error").length, 0);
});

test("a regex written as inline code is not parsed as a link (U6)", () => {
  const ctx = skillCtx("Match imports with `import\\s+.*from\\s+['\"]([^'\"]+)['\"]` and capture the path.");
  assert.equal(check(ctx).filter((f) => f.severity === "error").length, 0);
});

test("a broken link OUTSIDE inline code is still flagged when inline code is present (U6)", () => {
  const ctx = skillCtx("The syntax `[example](demo.md)` is illustrative, but see [real](references/missing.md).");
  const errs = check(ctx).filter((f) => f.severity === "error");
  assert.equal(errs.length, 1, "only the real out-of-code link is flagged");
  assert.ok(/missing\.md/.test(errs[0].message));
});

test("an unbalanced stray backtick does not swallow a following line's real broken link (U6)", () => {
  const ctx = skillCtx("Inline `code` and a stray ` tick here\nthen [real](references/missing.md) on the next line");
  assert.ok(check(ctx).some((f) => f.reqId === "U6" && /missing\.md/.test(f.message)), "the real link on the next line is still caught");
});

// Adversarial-review catch (ADR 0032): inline code can be delimited by a run of N backticks (used when
// the content itself contains a backtick), closed by the same-length run. A link-shaped example inside a
// double/triple-backtick span must be treated as code too, not scanned as a live reference.
test("a link inside a double-backtick inline code span is ignored (U6)", () => {
  const ctx = skillCtx("Use ``[text](path)`` to show a link literally.");
  assert.equal(check(ctx).filter((f) => f.severity === "error").length, 0);
});

test("a link inside a triple-backtick inline span is ignored (U6)", () => {
  const ctx = skillCtx("Like ```[a](b.md)``` shown inline.");
  assert.equal(check(ctx).filter((f) => f.severity === "error").length, 0);
});

// PSR-3 (ADR 0036): a link whose TARGET contains a substitution token is a template slot, not a live
// reference - the generator fills it in later, so there is nothing on disk for U6 to resolve and the
// error is a false positive on well-built template files. The token syntax at the point of use is what
// marks template intent (no filename convention, no frontmatter flag, nothing the target must adopt),
// because a brace is not a character any real relative repo path carries.
test("a link target with a {{double-brace}} substitution token is not a live reference (U6)", () => {
  const ctx = skillCtx("see [the guide]({{docs_path}}/guide.md)");
  assert.equal(check(ctx).filter((f) => f.severity === "error").length, 0);
});

test("a link target with a {single-brace} substitution token is not a live reference (U6)", () => {
  const ctx = skillCtx("download the [release]({release-url})");
  assert.equal(check(ctx).filter((f) => f.severity === "error").length, 0);
});

test("a real broken link in the same file as a template slot is still flagged (U6)", () => {
  const ctx = skillCtx("slot [a]({{path}}/x.md) and real [b](references/missing.md)");
  const errs = check(ctx).filter((f) => f.severity === "error");
  assert.equal(errs.length, 1, "only the real dangling link is flagged");
  assert.ok(/missing\.md/.test(errs[0].message));
});

// H1.11 (v1.7.0): the U6 finding message must say WHAT a relative link resolves against. Recorded as
// eval-run sensor reading 8: a Sonnet/high advisory read the links as resolving from the repo root,
// declared 11 real defects false positives, and recommended weakening U6. CommonMark resolves against
// the CONTAINING FILE, so the message now says so. Asserted here because no golden report snapshot
// exercises a U6 failure path (every render fixture is a clean plugin), which left the wording untested.
test("the U6 finding message states the resolution base (H1.11)", () => {
  const ctx = skillCtx("see [ref](references/missing.md)");
  const f = check(ctx).find((x) => x.reqId === "U6");
  assert.ok(f, "expected a U6 finding");
  assert.match(f.message, /resolves relative to the containing file/, "the message must name the resolution base");
  assert.match(f.message, /does not resolve/, "and must still state the defect");
});

// ---------------------------------------------------------------------------------------------
// A leading slash is not a relative link (the 2026-09-04 cohort false positive).
//
// U6's own message says a link "resolves relative to the containing file". A target beginning `/`
// is by construction not that: it is a web route or a repo-root-relative path, and the old pattern
// resolved it against the containing file, which serves neither reading. The pair that matters is
// the last two tests: the strip must remove the false finding WITHOUT removing the check's ability
// to fail, and the cost it does have is asserted rather than left unstated.
// ---------------------------------------------------------------------------------------------

test("a root-relative WEB path is not resolved on disk (U6)", () => {
  // The exact shape observed on a third-party repository: a skill documenting a website links to
  // one of that website's routes. There is nothing on disk to resolve and U6 must not try.
  const ctx = skillCtx("Learn more about [analytics](/features/analytics)");
  assert.equal(check(ctx).filter((f) => f.reqId === "U6").length, 0);
});

test("a root-relative path that LOOKS like a repo path is still not resolved (U6)", () => {
  // `/docs/guide.md` is the reading under which somebody might expect resolution from the plugin
  // root. U6 deliberately does not guess: it skips, because guessing wrong publishes a false
  // finding about somebody else's tree.
  const ctx = skillCtx("see [the guide](/docs/guide.md)");
  assert.equal(check(ctx).filter((f) => f.reqId === "U6").length, 0);
});

test("protocol-relative //host/path is still skipped (U6)", () => {
  // The narrower case the pattern covered before the leading slash subsumed it. Pinned so that a
  // future rewrite of SKIP_SCHEME cannot drop it silently.
  const ctx = skillCtx("see [cdn](//cdn.example.com/lib.js)");
  assert.equal(check(ctx).filter((f) => f.reqId === "U6").length, 0);
});

test("the leading-slash strip does NOT neuter U6: a dangling relative link is still an error", () => {
  // The guard the write-up asked for. Without this, a change that made SKIP_SCHEME match everything
  // would pass every other test in this block while turning U6 into a check that cannot fail.
  const ctx = skillCtx("web route [ok](/features/analytics) and repo link [bad](references/missing.md)");
  const errors = check(ctx).filter((f) => f.reqId === "U6" && f.severity === "error");
  assert.equal(errors.length, 1, "the relative link must still be reported while the root-relative one is skipped");
  assert.match(errors[0].message, /references\/missing\.md/, "and it must be the relative one that is named");
});

test("ACCEPTED COST: a dangling root-relative repo path is deliberately not reported (U6)", () => {
  // Stated as a test rather than left unstated. Option (b) - resolving a leading `/` from the plugin
  // root - would have caught this, and was refused because it fires on every web route in every
  // skill that documents a website. If this assertion is ever inverted, that decision is being
  // reversed and needs an ADR, not an edit.
  const ctx = skillCtx("see [nowhere](/docs/does-not-exist.md)");
  assert.equal(check(ctx).filter((f) => f.reqId === "U6").length, 0);
});

// --- A link with a title, and the other spellings of an address that CommonMark allows ---------------
// U6 read everything between the parentheses as the path, so `[a](guide.md "The guide")` was reported as
// broken although guide.md is there. Each spelling is tested twice: the target exists, and it does not.

/** A skill with these files under references/, and the U6 messages for this body. */
function u6(body, files = []) {
  const ctx = skillCtx(body);
  const refs = path.join(ctx.skills[0].dir, "references");
  mkdirSync(refs, { recursive: true });
  for (const f of files) writeFileSync(path.join(refs, f), "x");
  return check(ctx).map((f) => f.message);
}
const broken = (raw) => `reference link "${raw}" does not resolve (resolves relative to the containing file).`;

for (const [raw, file] of [
  ['references/guide.md "The guide"', "guide.md"],
  ["references/guide.md 'The guide'", "guide.md"],
  ['references/guide.md#part "The guide"', "guide.md"],
  ['references/guide.md\n"The guide"', "guide.md"],
  ["<references/guide.md>", "guide.md"],
  ["<references/my guide.md>", "my guide.md"],
  ['<references/my guide.md> "The guide"', "my guide.md"],
  ["references/my%20guide.md", "my guide.md"],
  ["references/guide.md?plain=1", "guide.md"],
  ["<references/guide.md#part>", "guide.md"],
  ["references/my%20guide.md#part", "my guide.md"],
  ['references/guide.md\r\n"The guide"', "guide.md"],
  ['references/guide.md\t"The guide"', "guide.md"],
  [' references/guide.md "The guide" ', "guide.md"],
  ['references/guide.md "say \\"hi\\" to it"', "guide.md"],
]) {
  test(`U6 reads the address of (${JSON.stringify(raw).slice(1, -1)}): found when the file is there, reported word for word when it is not`, () => {
    assert.deepEqual(u6(`see [the guide](${raw})`, [file]), []);
    assert.deepEqual(u6(`![the picture](${raw})`, [file]), []);
    assert.deepEqual(u6(`see [the guide](${raw})`), [broken(raw)]);
  });
}

// The finding quotes the text up to the first ")", as it always did: a waiver can match on it.
for (const [link, file, quoted] of [
  ["[g](references/a_(b).md)", "a_(b).md", "references/a_(b"],
  ["[g](references/a_\\(b\\).md)", "a_(b).md", "references/a_\\(b\\"],
  ['[g](references/guide.md "see (this) part")', "guide.md", 'references/guide.md "see (this'],
  ["[g](references/guide.md (The guide))", "guide.md", "references/guide.md (The guide"],
  ['[g](references/a_(b_(c)).md "T")', "a_(b_(c)).md", "references/a_(b_(c"],
  ["[g](references/a\\(b.md)", "a(b.md", "references/a\\(b.md"],
  ['[see (x)](references/guide.md "T")', "guide.md", 'references/guide.md "T"'],
]) {
  test(`U6 reads ${link}, whose address or title holds a parenthesis`, () => {
    assert.deepEqual(u6(link, [file]), []);
    assert.deepEqual(u6(link), [broken(quoted)]);
  });
}

test("U6 skips an external address or an anchor inside angle brackets, as it does without them", () => {
  assert.deepEqual(u6("[a](<https://example.test/a>) [b](<#part>) [c](<https://example.test> 'Title')"), []);
});

test("a file name that only looks like an escape or a title still resolves (U6)", () => {
  assert.deepEqual(u6("[a](references/a%20b.md) [b](references/100%.md) [c](references/it's.md) [d](references/x 'y'.md)", ["a%20b.md", "100%.md", "it's.md", "x 'y'.md"]), []);
  assert.deepEqual(u6("[b](references/100%.md)"), [broken("references/100%.md")]);
});

test("a text after the address that is no title keeps the finding (U6)", () => {
  for (const raw of ['references/guide.md "never closed', 'references/guide.md"no space"', "references/guide.md two words", "<references/guide.md", '<references/guide.md>"T"', 'references/guide.md\f"T"', "<>", "?a=1", 'references/guide.md?x=( "T"', 'references/guide.md "The guide"\n\n', 'references/guide.md "The guide.\n \t\r\n## Next"']) {
    assert.deepEqual(u6(`see [g](${raw})`, ["guide.md"]), [broken(raw)], raw);
  }
});

test("the forms U6 never read stay unread, so none of them is a new error", () => {
  assert.deepEqual(u6('[a]: references/gone.md "Title"\n\n[a\\]b](references/gone.md) [a [b] c](references/gone.md)'), []);
});

test("one broken and one good link with a title in one line: only the broken one is reported (U6)", () => {
  assert.deepEqual(u6('[a](references/gone.md "A") and [b](references/guide.md "B")', ["guide.md"]), [broken('references/gone.md "A"')]);
});

// Only the reading of the links is measured. The whole check also looks for each file, and that depends on the disk.
test("a page of unfinished links takes linear time (U6)", () => {
  for (const unit of ["[a](b()", "[a](b\\)", "[a](b (c\\)", '[a](b "c)', "[a](<b)", "[a](b (c)", "[a](   b)"]) {
    const page = unit.repeat(40000);
    const started = performance.now();
    for (let open = 3; open < page.length; open += unit.length) linkAddress(page, open);
    const ms = performance.now() - started;
    assert.ok(ms < 3000, `${unit}: ${ms.toFixed(0)} ms`);
  }
});

// The query was decoded together with the path, so "/../" inside it led from a missing file to one that exists.
test("nothing in a query or in an encoded separator makes a missing file look present (U6)", () => {
  for (const raw of ["gone.md?file=%2F..%2FSKILL.md", "<gone.md?file=%2F..%2FSKILL.md>", 'gone.md?file=%2F..%2FSKILL.md "Title"', "gone.md?file=%5C..%5CSKILL.md", "gone%2F..%2FSKILL.md", "gone%5c..%5cSKILL.md", "references%2Fguide.md", "?file=SKILL.md", "gone.md#x?y", 'gone.md?next=/../SKILL.md "Open"', "<gone.md?next=/../SKILL.md>", 'gone.md\\?next=/../SKILL.md "Open"', 'gone.md#x?y/../../SKILL.md "Open"']) {
    const ctx = skillCtx(`see [g](${raw})`);
    writeFileSync(path.join(ctx.skills[0].dir, "SKILL.md"), "x");
    mkdirSync(path.join(ctx.skills[0].dir, "references"), { recursive: true });
    writeFileSync(path.join(ctx.skills[0].dir, "references", "guide.md"), "x");
    assert.deepEqual(check(ctx).map((f) => f.message), [broken(raw)], raw);
  }
});

test("U6 still accepts a link to a folder, and only a real escape is taken out", () => {
  assert.deepEqual(u6('[a](references) [b](references/ "The folder") [c](<references>)', ["guide.md"]), []);
  assert.deepEqual(u6('[a](references\\guide.md "T")'), [broken('references\\guide.md "T"')], "a backslash before a letter is no escape");
});
