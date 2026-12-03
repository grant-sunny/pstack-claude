---
description: arena fans out the three configured runners in worktrees, judges with a read-only reader, and lands one slugify.
tags: [workflow]
max_turns: 80
timeout_seconds: 1200
allowed_tools: [Read, Glob, Grep, Agent, TaskCreate, TaskUpdate, TaskList, TaskGet]
append_system_prompt: |
  Contents of ~/.claude/rules/pstack-models.md, a user rule that is always loaded (written by /pstack:setup-pstack):

  # defaults: 3
  # budget: small (low)
  feature, refactoring: sonnet low
  bug-fix: sonnet low
  perf-issue: sonnet low
  hillclimb: sonnet low
  judgment and prose: sonnet low
  arena runners: haiku low, haiku low, sonnet low
  arena cross-judge pool: haiku low
  swarm workers: haiku low
  interrogate reviewers: haiku low, sonnet low
---

/pstack:arena Write slugify(title) in src/slugify.js. It turns a post title into a URL slug: lowercase, ASCII letters and digits only, words joined by single hyphens, no leading or trailing hyphen. Export it with module.exports and add tests in test/slugify.test.js that run with `node --test`.
