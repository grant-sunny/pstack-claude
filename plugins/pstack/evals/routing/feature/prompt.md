---
description: poteto-mode routes this task to the feature playbook.
tags: [routing]
max_turns: 12
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, TaskCreate, TaskUpdate, TaskList]
disallowed_tools: [Agent]
---

/pstack:poteto-mode Add a dark mode toggle to the settings page that remembers the user's choice.

Dry run: say which playbook you'll follow, open it, list its steps, and stop before starting the work.
