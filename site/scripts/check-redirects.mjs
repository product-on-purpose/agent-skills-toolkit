// what-it-is:   the guard for the retired page addresses
// what-it-does: on the built site, asks for each retired address with and without the final slash and follows it to its page
// why:          the link and route checks pass when a redirect leads to the wrong page, so nothing else shows where a reader arrives
// used-by:      .github/workflows/ci.yml on the built dist, tests/unit/site-redirects.test.mjs, and by hand after npm run build
//
// RETIRED repeats the map of redirects.mjs on purpose. The build makes its redirect pages from that map. A check that read
// the same map would agree with an entry that was removed from it or that names the wrong page. Change both together.
//
// It reads files and asks no server. `answer` does what a static host such as GitHub Pages does with a path. The published
// site is not asked.
//
// Usage:  node check-redirects.mjs [distDir]   (default: ../dist, which is site/dist)
// Exit:   0 = each retired address leads to its page. 1 = there is at least one problem.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BASE, REDIRECTS } from './redirects.mjs';

/** Retired address -> where a reader has to arrive. */
export const RETIRED = Object.freeze({
  '/tiers/': '/reference/rules/',
  '/explanation/conformance-and-tiers/': '/explanation/core-and-house-rules/',
  '/how-to/climb-from-bronze-to-silver/': '/how-to/add-house-rules/',
  '/reference/universal-checks/': '/reference/rules/',
  '/reference/silver-checks/': '/reference/rules/#house-rules',
  '/reference/gold-checks/': '/reference/rules/#house-rules',
  '/tutorials/climb-to-gold/': '/how-to/add-house-rules/',
  '/tutorials/start-a-plugin-and-reach-bronze/': '/tutorials/start-a-plugin/',
});

// A <meta> tag, or a part of a page in which something that looks like one is only text.
const META = /<!--[\s\S]*?-->|<(script|style|title|textarea|template)\b[\s\S]*?<\/\1\s*>|<meta(?=[\s/])((?:[^>"']|"[^"]*"|'[^']*')*)>/gi;
const ATTRIBUTE = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
const SIGNS = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', sol: '/', colon: ':', semi: ';', equals: '=', num: '#', period: '.', Tab: '\t', NewLine: '\n' };
// A number that no character has becomes the replacement character, as in a browser.
const character = (code) => (code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '\uFFFD');
const plain = (value) => value.replace(/&(?:#x([0-9a-f]+)|#(\d+)|([a-z]+));/gi, (m, hex, dec, name) => (name ? SIGNS[name] ?? m : character(parseInt(hex ?? dec, hex ? 16 : 10))));

/** The attributes of one tag. Their order and the case of their names do not matter, and the first of two counts. */
function attributes(source) {
  const out = {};
  for (const [, name, double, single, bare] of source.matchAll(ATTRIBUTE)) out[name.toLowerCase()] ??= plain(double ?? single ?? bare ?? '');
  return out;
}

/**
 * Where a page sends a browser by itself: { delay, url }, or null for a page that stays. It reads a refresh the way the
 * HTML standard does. So "0;url=/x/", "0; URL='/x/'" and "0 /x/" say the same, and an empty url loads the page again.
 */
export function refreshOf(html) {
  for (const [, , source] of html.matchAll(META)) {
    if (source === undefined) continue;
    const meta = attributes(source);
    if (meta['http-equiv']?.toLowerCase() !== 'refresh') continue;
    const parts = /^\s*(\d+|(?=\.))[\d.]*(?:$|(?=[\s;,])\s*[;,]?\s*([\s\S]*)$)/.exec(meta.content ?? '');
    if (!parts) continue;
    const rest = (parts[2] ?? '').replace(/^url\s*=\s*/i, '');
    const quote = /^["']/.exec(rest)?.[0];
    return { delay: Number(parts[1]), url: (quote ? rest.slice(1).split(quote)[0] : rest).trim() };
  }
  return null;
}

const isFile = (file) => fs.existsSync(file) && fs.statSync(file).isFile();

/** What the host does with a path below the base: it sends a file, or moves to the folder, or has nothing. */
export function answer(dist, route) {
  const file = path.join(dist, route);
  const index = path.join(file, 'index.html');
  if (route.endsWith('/')) return isFile(index) ? { file: index } : {};
  if (isFile(file)) return { file };
  if (isFile(`${file}.html`)) return { file: `${file}.html` };
  return isFile(index) ? { moved: `${route}/` } : {};
}

/** The HTML that a reader gets for a path, or null where there is none. */
function pageAt(dist, route) {
  let got = answer(dist, route);
  if (got.moved) got = answer(dist, got.moved);
  return got.file ? fs.readFileSync(got.file, 'utf8') : null;
}

function addressProblem(dist, address, to) {
  const html = pageAt(dist, address);
  if (html === null) return 'nothing is built at this address';
  const refresh = refreshOf(html);
  if (refresh === null) return 'a real page is built here, not a redirect';
  const target = refresh.url;
  if (target !== BASE + to) return `it leads to ${target}, not to ${BASE + to}`;
  if (refresh.delay > 0) return `it waits ${refresh.delay} second(s) before it leads on`;
  if (!html.includes(`<a href="${target}"`)) return 'it has no link for a reader whose browser does not move on';
  if (!html.includes('<meta name="robots" content="noindex"')) return 'it does not tell search engines to leave it out';
  return null;
}

function targetProblem(dist, to) {
  const [route, id] = to.split('#');
  const html = pageAt(dist, route);
  if (html === null) return `its page ${to} is not built`;
  if (refreshOf(html)) return `its page ${to} is a redirect too`;
  if (id && !new RegExp(`<h[1-6][^>]*\\sid="${id}"`).test(html)) return `its page has no heading "${id}"`;
  return null;
}

/** The addresses in the sitemap of the built site, without the base path. */
function sitemapRoutes(dist) {
  const files = fs.readdirSync(dist).filter((name) => /^sitemap-\d+\.xml$/.test(name));
  const locs = files.flatMap((name) => [...fs.readFileSync(path.join(dist, name), 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)]);
  return new Set(locs.map(([, url]) => new URL(url).pathname.slice(BASE.length)));
}

/** One line for each thing that is wrong with a retired address in a built site. */
export function redirectProblems(dist, { expected = RETIRED, redirects = REDIRECTS } = {}) {
  const out = Object.keys(redirects)
    .filter((from) => !Object.hasOwn(expected, from))
    .map((from) => `${from}: redirects.mjs redirects it, and RETIRED in check-redirects.mjs does not name it`);
  const listed = sitemapRoutes(dist);
  if (listed.size === 0) out.push('the site has no sitemap with addresses, so nothing shows that it leaves the redirects out');
  for (const [from, to] of Object.entries(expected)) {
    const short = from.slice(0, -1);
    const withSlash = addressProblem(dist, from, to);
    if (withSlash) out.push(`${from}: ${withSlash}`);
    // Asked only when the other form is right, so that one mistake gives one line.
    const without = withSlash ? null : addressProblem(dist, short, to);
    if (without) out.push(`${short}: ${without}`);
    const target = targetProblem(dist, to);
    if (target) out.push(`${from}: ${target}`);
    if (listed.has(from) || listed.has(short)) out.push(`${from}: the sitemap lists it`);
    const [page] = to.split('#');
    if (listed.size > 0 && !listed.has(page)) out.push(`${from}: the sitemap does not list its page ${page}`);
  }
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dist = path.resolve(process.argv[2] ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist'));
  if (!fs.existsSync(dist)) {
    console.error(`check-redirects: no built site at ${dist}; run npm run build first`);
    process.exit(1);
  }
  const problems = redirectProblems(dist);
  for (const problem of problems) console.error(`  ${problem}`);
  console.log(problems.length
    ? `check-redirects: ${problems.length} problem(s) with the retired addresses`
    : `check-redirects: all ${Object.keys(RETIRED).length} retired addresses lead to their page, with and without the final slash`);
  process.exitCode = problems.length ? 1 : 0;
}
