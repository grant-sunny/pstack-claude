---
description: swarm spawns one background worker per slice with the configured model and returns one consolidated report.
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

/pstack:swarm For each of src/a.js, src/b.js, and src/c.js, find the functions the module exports that nothing else in the repo uses. One worker per file. Report per file.
