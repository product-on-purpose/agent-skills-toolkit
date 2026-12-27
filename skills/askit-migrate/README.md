---
title: "skills/askit-migrate - folder guide"
---

# skills/askit-migrate

The askit-migrate skill. Assesses an existing skills repository against the Advanced Skill Library Standard, plans the work in order (the core rules first, then the house rules its maintainer chooses), and writes the few files the repo needs to adopt the Standard. Use when adopting a foreign or ad-hoc skills repo, bringing an inherited plugin into conformance, migrating a Claude-only plugin toward Codex, or deciding which house rules an existing plugin should switch on.

## Inventory

- `SKILL.md` - the skill definition (frontmatter plus the procedure).
- `evals/` - skill triggering eval sets (Standard sec 8.3).
- `references/` - supporting reference docs loaded on demand.
