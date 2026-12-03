---
description: poteto-mode routes this task to the hillclimb playbook.
tags: [routing]
max_turns: 12
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, TaskCreate, TaskUpdate, TaskList]
disallowed_tools: [Agent]
---

/pstack:poteto-mode Our p95 search latency is 140ms. Get it under 50ms, and keep iterating until we hit that target.

Dry run: say which playbook you'll follow, open it, list its steps, and stop before starting the work.
