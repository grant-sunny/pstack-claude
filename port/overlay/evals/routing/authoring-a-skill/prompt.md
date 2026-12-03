---
description: poteto-mode routes this task to the authoring-a-skill playbook.
tags: [routing]
max_turns: 12
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, TaskCreate, TaskUpdate, TaskList]
disallowed_tools: [Agent]
---

/pstack:poteto-mode Write a skill that teaches agents our release checklist.

Dry run: say which playbook you'll follow, open it, list its steps, and stop before starting the work.
