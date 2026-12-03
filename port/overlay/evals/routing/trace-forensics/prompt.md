---
description: poteto-mode routes this task to the trace-forensics playbook.
tags: [routing]
max_turns: 12
timeout_seconds: 300
allowed_tools: [Read, Glob, Grep, TaskCreate, TaskUpdate, TaskList]
disallowed_tools: [Agent]
---

/pstack:poteto-mode Someone captured a Chrome performance trace of the jank when scrolling the feed (feed-scroll.json). Tell me what's causing it.

Dry run: say which playbook you'll follow, open it, list its steps, and stop before starting the work.
