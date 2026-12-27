// what-it-is:   the map of retired page addresses, each with the page that took its place
// what-it-does: exports the base path of the site, the map, and the form of the map that astro.config.mjs takes
// why:          released versions, old release notes and bookmarks link these addresses, so each one still has to arrive
// used-by:      site/astro.config.mjs, site/scripts/check-redirects.mjs, tests/unit/site-redirects.test.mjs
//
// The build writes one small page for each entry. That page sends the reader on without JavaScript and holds a link.
// An entry is never removed. A new or changed entry also goes into RETIRED in check-redirects.mjs.

export const BASE = '/agent-skills-toolkit';

/** Retired address -> the page that took its place, both without the base path. */
export const REDIRECTS = Object.freeze({
  '/tiers/': '/reference/rules/',
  '/explanation/conformance-and-tiers/': '/explanation/core-and-house-rules/',
  '/how-to/climb-from-bronze-to-silver/': '/how-to/add-house-rules/',
  '/reference/universal-checks/': '/reference/rules/',
  '/reference/silver-checks/': '/reference/rules/#house-rules',
  '/reference/gold-checks/': '/reference/rules/#house-rules',
  '/tutorials/climb-to-gold/': '/how-to/add-house-rules/',
  '/tutorials/start-a-plugin-and-reach-bronze/': '/tutorials/start-a-plugin/',
});

/** Astro adds the base path to the old address and not to the new one. */
export const astroRedirects = () => Object.fromEntries(Object.entries(REDIRECTS).map(([from, to]) => [from, BASE + to]));
