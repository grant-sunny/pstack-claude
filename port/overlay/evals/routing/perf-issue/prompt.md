---
description: poteto-mode routes this task to the perf-issue playbook.
tags: [routing]
max_turns: 12
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, TaskCreate, TaskUpdate, TaskList]
disallowed_tools: [Agent]
---

/pstack:poteto-mode Since last week's release the dashboard takes about 9 seconds to load instead of 2. Make it fast again.

Dry run: say which playbook you'll follow, open it, list its steps, and stop before starting the work.
