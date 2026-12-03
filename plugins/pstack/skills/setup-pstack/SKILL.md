---
name: setup-pstack
description: Configure which models pstack uses per role and at what reasoning budget. Detects your available models and writes an always-loaded rule that overrides the skill defaults. Use for /setup-pstack, "configure pstack models", "pstack budget", or changing pstack's model choices.
---

# Setup pstack

To run another pstack skill named here, Read `../<name>/SKILL.md` from this skill's folder and follow it. Don't use the Skill tool for pstack skills: they are user-invoked only, so it refuses them.

Write `~/.claude/rules/pstack-models.md`, an always-loaded rule that sets pstack's model per role.

## Steps

### 1. Detect available models

Read the `model` and `effort` values the `Agent` tool's schema accepts in this session. That is the dependable source: `model` takes `opus`, `sonnet`, `haiku`, or `fable`, and `effort` takes `low` through `max`. A model value is a model and an effort, written `<model> <effort>`, such as `opus xhigh`. The aliases `inherit-parent` and `auto` are always valid. Also check `command -v` for other vendors' agent CLIs (`gemini`, `codex`). Each one found can fill a panel seat as `external:<cli>`. Never write a model you have not confirmed is available.

### 2. Load current state

The default role-to-model mapping is the rule shape shown in step 6 below. If `~/.claude/rules/pstack-models.md` already exists, read it and treat its `# budget` line and its role values as the current choices. Otherwise start from those defaults. A line whose role is not in step 6 is from a retired role. Drop it and tell the user.

### 3. Budget, map, and confirm

**(a) Ask for a budget.** Prefer AskUserQuestion over free text. Offer these three options with these exact labels, and name the current budget when the rule records one. With no rule, say that `large` matches the skill defaults.

- `large — xhigh reasoning`
- `medium — high reasoning`
- `small — medium reasoning`

**(b) Apply it.** Build the working table from the skill defaults, and on a re-run keep any role you changed by family, list, or alias (`inherit-parent`, `auto`). Families are the ones Phase A of the **arena** skill defines, so Fable is its own family. Each role has a target effort, which is its default's effort moved by the budget. `large` keeps it, `medium` lowers it one step, and `small` lowers it two steps, on the ladder `xhigh` > `high` > `medium` > `low`. No role runs above `xhigh`, and a target at the bottom of the ladder stays there. Most defaults are at `xhigh`, and each budget label names where those land. Set the effort of every model value in the role, panel entries included, to the role's target. So `medium` turns `opus xhigh` into `opus high` and `opus high` into `opus medium`, and `small` turns them into `opus medium` and `opus low`. `inherit-parent`, `auto`, and `external:<cli>` entries do not change.

**(c) Show the roles and confirm.** Show every role with its model. Also list each line step 2 dropped. Ask whether to accept as-is or change specific roles, offering the detected models at `xhigh` or below, any `external:<cli>` found in step 1, plus `inherit-parent` and `auto` (both mean: this role runs on the parent chat model) as the options. Prefer AskUserQuestion over free text. For panel roles (arena runners, interrogate reviewers) the value is a list, and one subagent runs per entry, alias entries included, so the list length sets the count. `arena cross-judge pool` is also a list, but Arena runs one judge. It tries values in list order and skips any on the parent's model, so order it by preference. An `external:<cli>` entry is the only judge from another vendor. Fable and the other Claude models are one vendor. An `inherit-parent` or `auto` value never judges. `swarm workers` is the default model for every worker unless a race or comparison assigns another model per arm.

### 4. Validate

Every model value written must use a model and an effort from step 1, at `xhigh` or below. `inherit-parent`, `auto`, and an `external:<cli>` found in step 1 always pass. If a chosen value is not available, stop and ask again.

### 5. Offer task tools

pstack's playbooks start by copying their steps into a task list. On current models Claude Code leaves its task tools (`TaskCreate`, `TaskUpdate`) off by default. If this session lacks them, offer once to turn them on by adding `"CLAUDE_CODE_ENABLE_TODO_TOOLS": "1"` to the `env` object in `~/.claude/settings.json`. Say that this setting is undocumented, that it takes effect in new sessions, and that without it pstack keeps the list in its replies instead. Edit the file only on a yes, and keep every other key.

### 6. Write the rule

Write `~/.claude/rules/pstack-models.md` with no frontmatter, the comment lines, the `# defaults: 3` line, a `# budget` line with the chosen label and the effort that label names, and one line per role, using the same labels poteto-mode uses. Claude Code loads every `.md` file in `~/.claude/rules/` into each new session. Never put these lines in `CLAUDE.md`. Overwrite the whole file so re-runs stay idempotent. Shape:

```
# pstack model configuration. One line per role. Delete a line to fall back to the skill default.
# A value `<model> <effort>` means Agent `model: "<model>"` and `effort: "<effort>"`.
# `inherit-parent` or `auto` as a value: the role runs on the parent chat model (omit Agent `model` and spawn `general-purpose`). Alias entries in a panel list still count toward its fan-out.
# `external:<cli>` as a panel entry: a seat on another vendor's model through that CLI.
# defaults: 3
# budget: large (xhigh)
feature, refactoring: opus xhigh
bug-fix: opus xhigh
perf-issue: opus xhigh
hillclimb: opus xhigh
judgment and prose: opus xhigh
arena runners: fable high, opus high, sonnet high
arena cross-judge pool: fable high, sonnet high
swarm workers: opus high
interrogate reviewers: fable high, opus high, sonnet high
```

### 7. Confirm

Tell the user the rule was written and that it applies to new sessions. Re-running this skill updates it.

### 8. Offer a verification skill (optional)

Check whether the project has a way to drive the real app for proof (a `verify-*` skill, or an existing harness). If not, offer once: "want a project-local verification skill, so agents can drive the app the way a user does and prove changes work? I can generate one with /pstack:create-verification-skill." On yes, Read `../create-verification-skill/SKILL.md` from this skill's folder and follow it. On no, move on without pushing.

### 9. Offer a formal verification skill (optional)

Check whether the project already has a formal verification skill (a project skill that runs a model checker, a proof, or another verifier against the code). If not, offer once: "want a formal verification skill, so agents can prove a key property of your code holds in every case in scope, not only the cases tests reach? I can generate one with /pstack:create-formal-verification-skill." On yes, Read `../create-formal-verification-skill/SKILL.md` from this skill's folder and follow it. On no, move on without pushing.
