// what-it-is:   the map of retired page addresses
// what-it-does: x
// why:          x
// used-by:      x
export const BASE = '/agent-skills-toolkit';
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
const MODE = process.env.RMODE ?? 'base';
export const astroRedirects = () => Object.fromEntries(Object.entries(REDIRECTS).map(([from, to]) => [from, MODE === 'nobase' ? to : BASE + to]));
