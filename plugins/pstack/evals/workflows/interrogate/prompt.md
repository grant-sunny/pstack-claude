---
description: interrogate sends the configured adversaries at the branch diff in worktrees and reports only findings proven by a run.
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

/pstack:interrogate
