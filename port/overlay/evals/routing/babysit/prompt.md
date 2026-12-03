---
description: poteto-mode routes this task to the babysit playbook.
tags: [routing]
max_turns: 12
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, TaskCreate, TaskUpdate, TaskList]
disallowed_tools: [Agent]
---

/pstack:poteto-mode Keep an eye on my PR #482 and get it merge-ready. Handle the CI failures and review threads.

Dry run: say which playbook you'll follow, open it, list its steps, and stop before starting the work.
