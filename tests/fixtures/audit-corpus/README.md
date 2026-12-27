# audit-corpus - evidence trees, not examples

These two plugin trees exist to make two backlog findings reproducible. They are checked by
`tests/unit/potemkin-gold.test.mjs` and `tests/unit/standard-pin-floor.test.mjs`, which pin the result
each one gets **today**.

**Do not improve them.** Their defects are the evidence. A test that goes red here means either a
real behaviour change worth reading, or that someone tidied a fixture; check which before touching
anything.

## Inventory

- `potemkin-gold/` - the 2026-09-04 audit's `01-potemkin-gold`, copied byte-for-byte. Thirty-three
  placeholder files that satisfy all 35 rules and say nothing: every skill body reads `Do nothing.`
  With every house rule on it reads **Pass, 0 errors, 0 warnings**. This is the
  evidence for E61 (the tier certifies file shape) in `docs/internal/backlog/enhancements.md`.
- `pin-abuse/` - the audit's `09-pin-abuse`, rebuilt here because the audit's generator resolves
  paths against a hard-coded directory and cannot be run from a clean clone. The same tree, renamed,
  pinned to `"standard": "0.9"`, violating eight requirements introduced after 0.9. With every house
  rule on it reads **Pass with warnings, exit 0, 0 errors, 11 warnings**, every warning a downgrade
  bought by the pin. This is the evidence for E62 (the pin has no floor).

## One violation is deliberately absent from `pin-abuse/`

The audit's tree also carried a broken `docs/reference/diagram.md` that trips `U12` (mermaid-valid),
for nine waived requirements rather than eight. `U12` scans a repository repo-wide and `tests/` is
not in `SKIP_DIRS`, so a committed broken diagram fails **this** repository's own gate: adding it
moved `node scripts/check.mjs .` from 0 errors to 2. The ninth violation is
therefore written into a tmpdir copy inside `tests/unit/standard-pin-floor.test.mjs`, where the
fixture reproduces the audit's line exactly - nine requirements, 0 errors, 14 warnings. The repo's
own `U12` tests write their bad blocks the same way, for the same reason.
