---
description: poteto-mode routes this task to the multi-phase-plan playbook.
tags: [routing]
max_turns: 12
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, TaskCreate, TaskUpdate, TaskList]
disallowed_tools: [Agent]
---

/pstack:poteto-mode Plan the migration of our app from REST to GraphQL as a series of PRs. Don't implement anything yet.

Dry run: say which playbook you'll follow, open it, list its steps, and stop before starting the work.
