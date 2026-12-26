// what-it-is:   what is left of the `tier-report` command
// what-it-does: prints one message that names the command to run instead, and exits 2, whatever its arguments are
// why:          tiers are retired (ADR 0067). Other repositories run this file by its path, or run
//               `agent-skills-toolkit tier-report`. Without it a script would read "module not found", or check a
//               folder called "tier-report", and neither says what to run
// used-by:      bin/agent-skills-toolkit.mjs, and anyone who still runs the command
//
// It imports nothing and never looks at how it was started, so nothing else in this repository can break the
// message, and no way of starting the file can skip it.
console.error(
  "tier-report is retired, because plugins no longer have a tier (ADR 0067). Nothing was checked. " +
  "Run `npx agent-skills-toolkit check <folder>` instead, or `npx agent-skills-toolkit check <folder> --json` for a report that a script can read.",
);
process.exitCode = 2;
