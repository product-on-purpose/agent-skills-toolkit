// what-it-is:   PROTOTYPE of the redirect proof (AC-4.5)
// what-it-does: x
// why:          x
// used-by:      x
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BASE, REDIRECTS } from './redirects.mjs';

const refreshOf = (html) => /<meta http-equiv="refresh" content="0;url=([^"]+)"/.exec(html)?.[1] ?? null;
const fileOf = (dist, route) => path.join(dist, route.split('#')[0], 'index.html');

/** One line per old address that does not lead to its page. */
export function redirectProblems(dist, redirects = REDIRECTS) {
  const out = [];
  for (const [from, to] of Object.entries(redirects)) {
    const old = fileOf(dist, from);
    if (!fs.existsSync(old)) { out.push(`${from}: nothing is built at this address`); continue; }
    const target = refreshOf(fs.readFileSync(old, 'utf8'));
    if (target === null) { out.push(`${from}: a real page is built here, not a redirect`); continue; }
    if (target !== BASE + to) { out.push(`${from}: leads to ${target}, not to ${BASE + to}`); continue; }
    const file = fileOf(dist, to);
    if (!fs.existsSync(file)) { out.push(`${from}: its target ${to} is not built`); continue; }
    const html = fs.readFileSync(file, 'utf8');
    if (refreshOf(html) !== null) { out.push(`${from}: its target ${to} is a redirect too`); continue; }
    const id = to.split('#')[1];
    if (id && !html.includes(`id="${id}"`)) out.push(`${from}: its target has no heading "${id}"`);
  }
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dist = path.resolve(process.argv[2] ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist'));
  const problems = redirectProblems(dist);
  for (const p of problems) console.error(`  ${p}`);
  console.log(problems.length ? `check-redirects: ${problems.length} old address(es) do not lead to their page` : `check-redirects: all ${Object.keys(REDIRECTS).length} old addresses lead to their page`);
  process.exitCode = problems.length ? 1 : 0;
}
