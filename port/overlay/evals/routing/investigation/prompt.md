---
description: poteto-mode routes this task to the investigation playbook.
tags: [routing]
max_turns: 12
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, TaskCreate, TaskUpdate, TaskList]
disallowed_tools: [Agent]
---

/pstack:poteto-mode Why do our nightly jobs sometimes run twice? I only want an explanation. Don't change anything.

Dry run: say which playbook you'll follow, open it, list its steps, and stop before starting the work.
