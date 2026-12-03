---
description: poteto-mode routes this task to the session-pickup playbook.
tags: [routing]
max_turns: 12
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, TaskCreate, TaskUpdate, TaskList]
disallowed_tools: [Agent]
---

/pstack:poteto-mode Pick up where my last session on the billing refactor left off.

Dry run: say which playbook you'll follow, open it, list its steps, and stop before starting the work.
