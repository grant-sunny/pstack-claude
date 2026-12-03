---
description: poteto-mode routes this task to the bug-fix playbook.
tags: [routing]
max_turns: 12
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, TaskCreate, TaskUpdate, TaskList]
disallowed_tools: [Agent]
---

/pstack:poteto-mode The CSV export drops the last row whenever the file doesn't end with a newline. Fix it.

Dry run: say which playbook you'll follow, open it, list its steps, and stop before starting the work.
