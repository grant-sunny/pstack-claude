---
description: poteto-mode routes this task to the worktree-cleanup playbook.
tags: [routing]
max_turns: 12
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, TaskCreate, TaskUpdate, TaskList]
disallowed_tools: [Agent]
---

/pstack:poteto-mode I have dozens of old git worktrees eating disk space. Clean them up safely.

Dry run: say which playbook you'll follow, open it, list its steps, and stop before starting the work.
