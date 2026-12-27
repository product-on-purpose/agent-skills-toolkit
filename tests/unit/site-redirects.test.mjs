// what-it-is:   the tests of the retired page addresses
// what-it-does: reads the redirect map, the site configuration and the CI workflow without a site build, shows that
//               check-redirects.mjs finds each kind of mistake, and finds a link that still names a retired page
// why:          a lost or wrong redirect breaks a published link, and the site checks follow an old link without a word
// used-by:      npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";
import { astroRedirects, BASE, REDIRECTS } from "../../site/scripts/redirects.mjs";
import { redirectProblems, refreshOf, RETIRED } from "../../site/scripts/check-redirects.mjs";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (file) => readFileSync(path.join(REPO, file), "utf8");
const CHECK = path.join(REPO, "site/scripts/check-redirects.mjs");

// Written out here and not read from the map, so that an entry cannot leave both without a failing test.
const WRITTEN = {
  "/tiers/": "/reference/rules/",
  "/explanation/conformance-and-tiers/": "/explanation/core-and-house-rules/",
  "/how-to/climb-from-bronze-to-silver/": "/how-to/add-house-rules/",
  "/reference/universal-checks/": "/reference/rules/",
  "/reference/silver-checks/": "/reference/rules/#house-rules",
  "/reference/gold-checks/": "/reference/rules/#house-rules",
  "/tutorials/climb-to-gold/": "/how-to/add-house-rules/",
  "/tutorials/start-a-plugin-and-reach-bronze/": "/tutorials/start-a-plugin/",
};

test("the map and the list of the check name the eight retired addresses and their pages", () => {
  assert.deepEqual({ ...REDIRECTS }, WRITTEN);
  assert.deepEqual({ ...RETIRED }, WRITTEN);
});

test("the site configuration builds the redirects, with the base path on each target", () => {
  const config = read("site/astro.config.mjs");
  assert.equal(/^\s*base: '([^']+)',/m.exec(config)?.[1], BASE);
  assert.match(config, /^\s*redirects: astroRedirects\(\),/m);
  assert.deepEqual(astroRedirects(), Object.fromEntries(Object.entries(WRITTEN).map(([from, to]) => [from, BASE + to])));
});

/** The file that a published address is built from, or undefined. The generated copies under site/ do not count. */
function sourceOf(route) {
  const parts = route.split("#")[0].split("/").filter(Boolean);
  const stem = parts.length === 1 ? `site/src/content/docs/${parts[0]}` : `docs/${parts.join("/")}`;
  return [`${stem}.md`, `${stem}.mdx`].find((file) => existsSync(path.join(REPO, file)));
}

const headingIds = (markdown) =>
  markdown
    .replace(/^(```|~~~)[\s\S]*?^\1/gm, "")
    .split(/\r?\n/)
    .filter((line) => /^#{2,6} /.test(line))
    .map((line) => line.replace(/^#+ /, "").trim().toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, "").replaceAll(" ", "-"));

test("each target is a page that exists, with the heading that the redirect names, and each old page is gone", () => {
  for (const [from, to] of Object.entries(REDIRECTS)) {
    assert.equal(sourceOf(from), undefined, `${from} still has a source file, and a real page wins over its redirect`);
    const source = sourceOf(to);
    assert.ok(source, `${from} leads to ${to}, and no page is built from a source for it`);
    const id = to.split("#")[1];
    if (id) assert.ok(headingIds(read(source)).includes(id), `${source} has no heading for #${id}`);
  }
});

test("the route manifest keeps each retired address and holds each page that took a place", () => {
  const routes = new Set(read("site/scripts/route-manifest.txt").split(/\r?\n/));
  for (const address of Object.entries(WRITTEN).flat()) {
    const route = `${address.split("#")[0]}index.html`;
    assert.ok(routes.has(route), `${route} is not in site/scripts/route-manifest.txt`);
  }
});

test("CI runs the check on the site that it built", () => {
  const job = parseYaml(read(".github/workflows/ci.yml")).jobs["build-site"];
  assert.equal(job.defaults.run["working-directory"], "site");
  const build = job.steps.findIndex((step) => step.run === "npm run build");
  const at = job.steps.findIndex((step) => step.run === "node scripts/check-redirects.mjs dist");
  assert.ok(build !== -1 && at > build, "no step runs check-redirects.mjs after the build");
  assert.equal(job.steps[build].id, "build");
  assert.match(job.steps[at].if, /steps\.build\.outcome == 'success'/);
  assert.ok(!job.steps[at]["continue-on-error"], "a failing check has to fail the job");
});

/* ------------------------------------------------------------------------
 * The check itself, on a small folder that stands for a built site.
 * --------------------------------------------------------------------- */

// The parts of the page that Astro writes for a redirect which the check reads.
const redirectPage = (target) =>
  `<!doctype html><title>Redirecting to: ${target}</title><meta http-equiv="refresh" content="0;url=${target}">` +
  `<meta name="robots" content="noindex"><body>\t<a href="${target}">Redirecting</a></body>`;

const sitemap = (routes) =>
  `<urlset>${routes.map((route) => `<url><loc>https://example.test${BASE}${route}</loc></url>`).join("")}</urlset>`;

function write(dist, file, text) {
  mkdirSync(path.dirname(path.join(dist, file)), { recursive: true });
  writeFileSync(path.join(dist, file), text);
}

const PAGES = [...new Set(Object.values(WRITTEN).map((to) => to.split("#")[0]))];

function builtSite(t) {
  const dist = mkdtempSync(path.join(tmpdir(), "redirects-"));
  t.after(() => rmSync(dist, { recursive: true, force: true }));
  for (const [from, to] of Object.entries(WRITTEN)) write(dist, `${from}index.html`, redirectPage(BASE + to));
  for (const page of PAGES) write(dist, `${page}index.html`, '<h2 id="house-rules">House rules</h2>');
  write(dist, "sitemap-0.xml", sitemap(PAGES));
  return dist;
}

const remove = (file) => (dist) => rmSync(path.join(dist, file));
const put = (file, text) => (dist) => write(dist, file, text);
const rewrite = (file, from, to) => (dist) => write(dist, file, readFileSync(path.join(dist, file), "utf8").replace(from, to));

const MISTAKES = [
  ["an entry is gone from the build", remove("tiers/index.html"), /^\/tiers\/: nothing is built/],
  ["a real page is at an old address", put("tiers/index.html", "<h1>Tiers</h1>"), /^\/tiers\/: a real page/],
  ["an entry names the wrong page", put("tiers/index.html", redirectPage(`${BASE}/reference/gate-config/`)), /^\/tiers\/: it leads to .*gate-config/],
  ["a target has no base path", put("tiers/index.html", redirectPage("/reference/rules/")), /^\/tiers\/: it leads to \/reference\/rules\/, not/],
  ["a redirect page has no link", rewrite("tiers/index.html", "<a href", "<span data-href"), /^\/tiers\/: it has no link/],
  ["a redirect page can be indexed", rewrite("tiers/index.html", "noindex", "index"), /^\/tiers\/: it does not tell search engines/],
  ["a file takes the address without the slash", put("tiers.html", "<h1>Tiers</h1>"), /^\/tiers: a real page/],
  ["a target is not built", remove("how-to/add-house-rules/index.html"), /^\/tutorials\/climb-to-gold\/: its page .* is not built/],
  ["a target is a redirect too", put("reference/rules/index.html", redirectPage(`${BASE}/the-standard/`)), /^\/tiers\/: its page .* is a redirect too/],
  ["a target leads back, in another spelling", put("reference/rules/index.html", `<meta http-equiv="refresh" content="0; url=${BASE}/tiers/"><h2 id="house-rules">House rules</h2>`), /^\/tiers\/: its page .* is a redirect too/],
  ["a redirect waits", rewrite("tiers/index.html", 'content="0;', 'content="5;'), /^\/tiers\/: it waits 5 second/],
  ["a heading is renamed", put("reference/rules/index.html", '<h2 id="house">House</h2>'), /^\/reference\/gold-checks\/: its page has no heading "house-rules"/],
  ["the anchor is on something else than a heading", put("reference/rules/index.html", '<div id="house-rules"></div>'), /no heading "house-rules"/],
  ["the sitemap lists an old address", put("sitemap-0.xml", sitemap([...PAGES, "/tiers/"])), /^\/tiers\/: the sitemap lists it/],
  ["the sitemap misses a page", put("sitemap-0.xml", sitemap(PAGES.slice(1))), /the sitemap does not list its page/],
  ["there is no sitemap", remove("sitemap-0.xml"), /no sitemap/],
];

test("a right site has no problem, and each kind of mistake gives one", (t) => {
  assert.deepEqual(redirectProblems(builtSite(t)), []);
  for (const [name, plant, says] of MISTAKES) {
    const dist = builtSite(t);
    plant(dist);
    const problems = redirectProblems(dist);
    assert.ok(problems.some((line) => says.test(line)), `${name}: ${JSON.stringify(problems)}`);
  }
  const added = redirectProblems(builtSite(t), { redirects: { ...REDIRECTS, "/extra/": "/reference/rules/" } });
  assert.deepEqual(added, ["/extra/: redirects.mjs redirects it, and RETIRED in check-redirects.mjs does not name it"]);
});

test("a refresh is read in every spelling that a browser follows, and text that only looks like one is not", () => {
  const to = `${BASE}/reference/rules/`;
  for (const tag of [
    `<meta http-equiv="refresh" content="0;url=${to}">`,
    `<meta http-equiv="refresh" content="0; url=${to}">`,
    `<meta http-equiv="refresh" content=" 0 ; URL = ${to} ">`,
    `<META CONTENT="0;URL='${to}'" HTTP-EQUIV="Refresh" />`,
    `<meta content='0;url="${to}"' http-equiv='refresh'>`,
    `<meta http-equiv=refresh content=0;url=${to}>`,
    `<meta\n  http-equiv = "refresh"\n  content = "0,url=${to}"\n>`,
    `<meta http-equiv="refresh" content="0 ${to}">`,
    `<meta http-equiv="refresh" content="0.5;${to}">`,
    `<meta http-equiv="refresh" content="0;url=${to.replaceAll("/", "&#x2F;")}">`,
    `<meta http-equiv="refresh" content="0&Tab;;&NewLine;url=${to}">`,
    `<meta name="description" content="&#1114112; &#xFFFFFFFFFF; &#0;"><meta http-equiv="refresh" content="0;url=${to}">`,
    `<meta charset="utf-8"><meta data-x="a > b" http-equiv="refresh" content="0;url=${to}">`,
  ]) assert.deepEqual(refreshOf(`<!doctype html><title>x</title>${tag}<body></body>`), { delay: 0, url: to }, tag);
  assert.deepEqual(refreshOf('<meta http-equiv="refresh" content="30">'), { delay: 30, url: "" }, "the page loads itself again");
  for (const html of ["<h1>Rules</h1>", '<meta name="refresh" content="0;url=/x/">', '<meta http-equiv="refresh">', '<meta http-equiv="refresh" content="soon;url=/x/">', '<meta http-equiv="refresh" content="0x;url=/x/">',
    '<!-- <meta http-equiv="refresh" content="0;url=/x/"> -->', "<script>const t = '<meta http-equiv=\"refresh\" content=\"0;url=/x/\">';</script>", '<code>&lt;meta http-equiv="refresh" content="0;url=/x/"&gt;</code>',
    '<metadata http-equiv="refresh" content="0;url=/x/">']) assert.equal(refreshOf(html), null, html);
});

test("the command that CI runs ends with 0 on a right site and with 1 on a wrong one", (t) => {
  const dist = builtSite(t);
  const run = () => spawnSync(process.execPath, [CHECK, dist], { encoding: "utf8" });
  assert.equal(run().status, 0, run().stderr);
  rmSync(path.join(dist, "tiers/index.html"));
  const failed = run();
  assert.equal(failed.status, 1);
  assert.match(failed.stderr, /\/tiers\/: nothing is built at this address/);
});

/* ------------------------------------------------------------------------
 * Old links. A redirect hides them from the site check, and they are dead on GitHub.
 * --------------------------------------------------------------------- */

const NAMES = new Set(Object.keys(WRITTEN).map((from) => from.split("/").filter(Boolean).at(-1)));

/** Each link in a text that leads to a retired page. A mention of a file name that is not a link does not count. */
function retiredLinks(text) {
  const found = [
    ...text.matchAll(/\]\(\s*<?([^)\s>]+)|^\s*\[[^\]]+\]:\s*<?([^\s>]+)|\b(?:href|link)\s*[=:]\s*["']?([^"'\s}>]+)/gm),
    ...text.matchAll(/((?:https?:\/\/[^\s"'<>()`\]]+)|(?:\/agent-skills-toolkit\/[^\s"'<>()`\]]*))/g),
  ].map((match) => match.slice(1).find(Boolean));
  return [...new Set(found)].filter((target) => {
    // A link to another project may well have a page with one of these names.
    if (/^[a-z][a-z0-9+.-]*:/i.test(target) && !target.includes("agent-skills-toolkit")) return false;
    const last = target.split(/[?#]/)[0].replace(/\/$/, "").split("/").at(-1);
    return NAMES.has(last.replace(/\.mdx?$/, ""));
  });
}

// History keeps its old links, and these files have to name the old addresses.
const NOT_SCANNED = /^(?:CHANGELOG\.md$|RELEASE-NOTES\.md$|docs\/internal\/|tests\/|site\/scripts\/(?:check-)?redirects\.mjs$)/;

test("no current file links to a retired page", () => {
  const files = execFileSync("git", ["ls-files", "-z", "*.md", "*.mdx", "*.mjs", "*.json", "*.yml"], { cwd: REPO, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 })
    .split("\0")
    .filter((file) => file && !NOT_SCANNED.test(file) && existsSync(path.join(REPO, file)));
  assert.ok(files.length >= 300, `only ${files.length} files were read, so this scan is not reaching the repository`);
  for (const file of ["README.md", "QUICKSTART.md", "docs/reference/rules.md", "site/src/content/docs/index.mdx"]) {
    assert.ok(files.includes(file), `${file} was not read`);
  }
  assert.deepEqual(files.flatMap((file) => retiredLinks(read(file)).map((link) => `${file}: ${link}`)), []);
});

test("the scan for old links sees each form of a link and leaves the rest", () => {
  for (const link of [
    "[x](../reference/gold-checks.md#g1)",
    "[x](/agent-skills-toolkit/tiers/)",
    "[x]: ../tutorials/climb-to-gold.md",
    '<a href="../how-to/climb-from-bronze-to-silver/">x</a>',
    "see https://product-on-purpose.github.io/agent-skills-toolkit/reference/silver-checks/ now",
    "[x](https://github.com/product-on-purpose/agent-skills-toolkit/blob/main/docs/explanation/conformance-and-tiers.md)",
  ]) assert.equal(retiredLinks(link).length, 1, link);
  assert.deepEqual(retiredLinks("[a](../how-to/drop-the-tier.md) [b](https://example.com/docs/tiers.md) and `reference/universal-checks.md`"), []);
});
