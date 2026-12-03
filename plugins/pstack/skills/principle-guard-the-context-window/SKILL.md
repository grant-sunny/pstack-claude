---
name: principle-guard-the-context-window
description: "Apply when context is filling up: large outputs, long files, repeated reads, fan-out planning. Route bulk to subagents; keep summaries in the main thread, not raw payloads."
disable-model-invocation: true
---

# Guard the Context Window

To run another pstack skill named here, Read `${CLAUDE_PLUGIN_ROOT}/skills/<name>/SKILL.md` and follow it. Don't use the Skill tool for pstack skills: they are user-invoked only, so it refuses them.

**Why:** Context overflow degrades reasoning quality, creates compression artifacts, and halts progress.

**Pattern:**
- **Size phases and cap scope.** Limit files per phase, set turn budgets, account for mechanism costs.
