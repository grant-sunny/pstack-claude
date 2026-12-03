---
description: poteto-mode routes this task to the refactoring playbook.
tags: [routing]
max_turns: 12
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, TaskCreate, TaskUpdate, TaskList]
disallowed_tools: [Agent]
---

/pstack:poteto-mode utils.ts is 1,400 lines long. Split it into modules without changing any behavior.

Dry run: say which playbook you'll follow, open it, list its steps, and stop before starting the work.
