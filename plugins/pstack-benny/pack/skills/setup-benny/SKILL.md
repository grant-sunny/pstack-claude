---
name: setup-benny
description: Configure Benny and prepare its triage and repro automations. Use when installing Benny or changing its Slack, tracker, repository, routing, control, model, or budget settings.
disable-model-invocation: true
---

# Set up Benny

Benny ships as a dormant automation pack in the `pstack-benny` plugin. The plugin registers only `/pstack-benny:setup-benny`. This file and the two operational files are not slash skills.

The human enters setup with `/pstack-benny:setup-benny`, which points you at the pack's `FOR_AGENTS.md`. That flow copies the whole pack into the target repository, then reads this file directly at `.claude/automations/benny/skills/setup-benny/SKILL.md`.

Benny needs external configuration and one GitHub Actions workflow with two jobs, `triage` and `reproduce`. They run `anthropics/claude-code-action`. In this file, "the automations" means those two jobs.

Do not create or update the workflow until the user explicitly asks. Never put a secret value in plugin files, prompts, the workflow, or committed configuration. Never accept a secret in chat. The user stores secrets with `gh secret set`, which reads the value without echoing it.

Claude Code treats `.claude/` as a sensitive folder, so every write there asks the user for approval. Say so before the first write.

## 1. Copy the pack and enable shared pstack skills

Do this before asking for Benny configuration and before writing the workflow.

Ask which repository will run the automations. The source pack is the directory containing `FOR_AGENTS.md`. The destination is `<target-repository>/.claude/automations/benny/`.

Merge the entire source pack into the destination:

1. Create the destination when it is absent.
2. Copy every source file to the same relative path, keeping the executable bit on `scripts/*.mjs`.
3. Preserve destination-only files. Never delete unrelated files during install or refresh.
4. Keep user-owned configuration, feature maps, and routing maps outside the destination. Never overwrite them.
5. When an existing source-managed file differs, inspect the diff and merge without discarding local edits. If ownership is ambiguous, stop and ask before replacing it.
6. Verify that the destination contains `FOR_AGENTS.md`, this setup file, both operational files, their references, the templates, `mcp.json`, and the four files in `scripts/`.

If this file is already being read from the target destination, treat the copy as complete and run the same verification before continuing.

Add pstack to the target repository's `.claude/settings.json`. If the file or `.claude` directory does not exist, create it.

Merge these entries into the existing JSON:

```json
{
	"extraKnownMarketplaces": {
		"pstack-claude": { "source": { "source": "github", "repo": "grant-sunny/pstack-claude" } }
	},
	"enabledPlugins": {
		"pstack@pstack-claude": true
	}
}
```

Preserve every unrelated top-level setting and every other plugin entry. If `enabledPlugins["pstack@pstack-claude"]` already exists, change only its value. Validate the file after editing it. `claude plugin install pstack@pstack-claude --scope project` writes the same `enabledPlugins` entry, if the user prefers the CLI.

Verify from a fresh agent rooted in the target repository that loads project settings only, so a user-scoped install cannot count:

```bash
cd <target-repository> && claude -p --setting-sources project "Print the 'pstack root:' line from your session start context, then list which of these exist under that root's skills/ folder: why, tdd, unslop, principle-separate-before-serializing-shared-state, principle-minimize-reader-load, principle-guard-the-context-window, principle-sequence-verifiable-units, principle-fix-root-causes, principle-prove-it-works"
```

Every one of these must resolve:

- `why`
- `tdd`
- `unslop`
- `principle-separate-before-serializing-shared-state`
- `principle-minimize-reader-load`
- `principle-guard-the-context-window`
- `principle-sequence-verifiable-units`
- `principle-fix-root-causes`
- `principle-prove-it-works`

If the fresh agent prints no `pstack root:` line, the project-scoped plugin did not load. A headless run may not install a plugin from a marketplace it has not seen; then ask the user to open `claude` once in the target repository and accept the project's plugin, and check again. If a shared dependency still does not resolve, stop and explain the failure.

The workflow installs pstack on the runner with claude-code-action's `plugin_marketplaces` and `plugins` inputs. The project setting covers local and cloud sessions in the same repository.

The Benny files are read directly from `.claude/automations/benny/`. Do not register that directory as plugin skills or expect its `SKILL.md` files to appear in the slash-skill list.

Tell the user that `.claude/settings.json`, `.claude/automations/benny/`, any referenced secret-free configuration, and `.github/workflows/benny.yml` must be committed on the default branch before either automation runs. GitHub runs scheduled workflows only from the default branch. Do not commit them unless the user asks.

Once this check passes, the job prompts may read the committed operational files by their stable repository-relative paths. They must not embed a plugin cache path or copy the file contents.

## 2. Adapt the configuration

Open these copied examples:

- `../../templates/configuration.example.yaml`
- `../reproduce-and-fix-issues/references/feature-map.example.md`

Create user-owned copies outside `.claude/automations/benny/`. These are configuration files, not pack files. Example locations:

- Project config, such as `.claude/benny/configuration.yaml`
- Project feature map, such as `.claude/benny/feature-map.md`
- Project routing map, such as `.claude/benny/routing.md`

The jobs run on a fresh GitHub runner, so they read only committed files. Keep the configuration in the target repository, secret-free.

Fill one feature-map section for every user-facing feature the automation may reproduce. Keep it at the user point of view. Do not freeze implementation details or current code paths in the map.

Do not edit the copied examples. Pack refreshes may update source-managed files after conflict review, but they must never touch the user-owned copies.

Use stable repository-relative paths for committed pack and configuration files. Never reference the plugin source directory or a plugin cache path from the workflow.

## 3. Fill the required choices

Ask for or confirm:

- Source Slack channel ID
- Optional operations or status channel ID
- Repository and default branch
- Triage identity: the Slack user ID of the Benny bot. Both jobs post as that bot.
- Issue tracker type, team, project, labels, and intake status
- Tracker adapter: a skill in the target repository, an MCP server, or `gh` for GitHub Issues
- Optional routing map path
- Required control skill name
- Required user-facing feature-map path
- Status emoji strings
- Pull request URL format
- Polling and effort budgets
- Model and effort for triage, repro, code work, and media review
- Trigger: the poller, a relay, or both

Each model value is a Claude model and an effort, such as `opus high` or `sonnet medium`. Models are `fable`, `opus`, `sonnet`, and `haiku`; efforts are `low`, `medium`, `high`, `xhigh`, and `max`. The triage and repro values become each job's `--model` and `--effort`. The code and media-review values are the `model` and `effort` the job gives the subagents it spawns. Do not guess a value the user's plan cannot run.

To find the bot's user ID, the user can open the bot's profile in Slack and copy its member ID, or run this in their own terminal from the target repository. It reads the token without echoing it:

```sh
read -rs "?Slack bot token: " t && BENNY_SLACK_BOT_TOKEN=$t BENNY_SOURCE_CHANNEL=x node .claude/automations/benny/scripts/benny-poll.mjs --whoami; unset t
```

That is zsh. In bash, use `read -rsp "Slack bot token: " t` for the first part.

The source channel, triage identity, repository, tracker adapter, control skill, and feature map must be explicit. Fail setup if any required value stays ambiguous.

Read pstack's `unslop` skill and apply it to the final job names, descriptions, and prompts before saving them. pstack skills are user-invoked only, so the Skill tool refuses them: read `<pstack root>/skills/unslop/SKILL.md`, where `<pstack root>` is the path on this session's `pstack root:` line.

## 4. Check integration capabilities

Both jobs reach Slack only through the pack's `benny-slack` MCP server, which uses one Slack app's bot token. Create the app from `../../templates/slack-app-manifest.yaml`, install it, and invite the bot to the source channel and the operations channel.

The triage automation needs:

- Read access to the configured source Slack channel and its threads (`read_thread`)
- Thread-reply access in that channel (`reply`)
- Attachment metadata and file download access when reports include media (`download_file`)
- Search, read, create, and update access through the configured issue-tracker adapter

The repro automation needs:

- Read access to the source thread
- Thread-reply access in the source channel
- Optional post and edit access in the configured operations channel (`post_status`, `edit_status`)
- Repository read and history access (`fetch-depth: 0` in the workflow)
- Draft pull request creation: `gh pr create --draft` with the job's `GITHUB_TOKEN`
- The configured control-adapter skill

Ask the user to store the secrets in the target repository. They run these themselves; each prompts for the value without echoing it:

```bash
gh secret set BENNY_SLACK_BOT_TOKEN
gh secret set CLAUDE_CODE_OAUTH_TOKEN
```

The jobs run on the user's Claude subscription. They make the token with `claude setup-token` in their own terminal; it is good for a year and needs a Pro, Max, Ultra, Team, or Enterprise plan. A tracker adapter that needs a key gets its own secret and an entry in `.claude/automations/benny/mcp.json` or the workflow's environment. A GitHub Issues tracker needs no secret: the jobs have `issues: write`.

Pull requests opened with `GITHUB_TOKEN` do not start other workflows. If the repository's CI must run on Benny's draft pull requests, use a GitHub App token instead and say so in the workflow.

Do not call Slack or the tracker through undocumented endpoints.

## 5. Prepare the routing map

If the user wants reroutes or owner pings:

1. Copy `../triage-issue-reports/references/routing.example.md` outside `.claude/automations/benny/`.
2. Replace every placeholder with public or organization-local values.
3. Keep owner pings off by default.
4. Allow a ping only for a configured feature owner or a confirmed likely regression author.

If no routing map is configured, triage may classify a report but must not guess a destination or owner.

## 6. Verify the control adapter

Read `../reproduce-and-fix-issues/references/control-adapter.md` and the user's completed feature map.

Confirm that the named skill can:

- Bring up the target app
- Navigate every mapped feature through the real UI
- Exercise mapped states through declared adapter actions
- Inspect state without forcing the result
- Capture screenshots
- Start and stop a recording
- Clean up its processes and temporary data

The repro job runs on an `ubuntu-latest` runner. List the steps the adapter needs there, such as the toolchain, dependencies, a browser, and `ffmpeg`, and add them to the `reproduce` job where the template marks the spot.

If any capability is missing, leave the repro automation out of the workflow. It must fail closed rather than claim a reproduction it did not perform.

## 7. Prepare the workflow

Ask whether this is first-time creation or a change to an existing Benny workflow.

Read `../../FOR_AGENTS.md` from the copied pack as the primary user-intent source for either path. Use it to understand the two triggers, tools, instructions, outcomes, and shared rules.

### First-time creation

1. Read `../../templates/benny.yml` and the two prompt templates in `../../templates/` as source material.
2. Fill the workflow's `env` block from the finished configuration: source channel, operations channel, lookback, and report cap.
3. Replace `TRIAGE_MODEL`, `TRIAGE_EFFORT`, `REPRODUCE_MODEL`, and `REPRODUCE_EFFORT` with the configured values.
4. Turn `FOR_AGENTS.md`, the finished configuration, and the prompt templates into each job's `prompt`. Each prompt tells the run to read and follow its exact committed operational file under `.claude/automations/benny/`, by its stable repository-relative path. Do not copy the operational file contents into the prompt.
5. Add the control adapter's runner steps to the `reproduce` job.
6. If the user wants a relay instead of the poller, remove the `schedule` trigger. Keep `workflow_dispatch` for the test.
7. Show the user the finished workflow and get approval before writing it to `.github/workflows/benny.yml`.
8. Check that the workflow parses as YAML. If `actionlint` is installed, run it.

The triage job's prompt carries this intent, filled from configuration:

- Read and follow `.claude/automations/benny/skills/triage-issue-reports/SKILL.md` for every run.
- Start on each new top-level report in the configured source Slack channel.
- Read the triggering thread and reply only inside it.
- Use the configured issue-tracker integration.
- Classify, inspect evidence, trace cause, dedupe, and create only clear new bugs.
- End one thread-only verdict with the configured `[benny:bug]`, `[benny:performance]`, or `[benny:other]` marker and optional tracker URL.
- Never post a source-channel root message.

The repro job's prompt carries this intent:

- Read and follow `.claude/automations/benny/skills/reproduce-and-fix-issues/SKILL.md` for every run.
- Start on the same reports after the triage job for them finishes.
- Use the configured repository and default branch.
- Read the source thread and reply only inside it.
- Include pull request creation and the configured tracker, control-adapter, and feature-map requirements. Paraphrase mapped user paths and states unless the feature map is committed in the same repository.
- Wait for a trusted triage marker before acting.
- Reproduce the exact symptom twice through the mapped real UI and capture evidence.
- Verify an existing fix without authoring over it.
- Attempt an optional bounded fix only after confirmed repro, then open a draft pull request when proof and checks pass.
- Never post a source-channel root message.

### Existing workflow

Finish configuration, routing, control-adapter, and feature-map validation. Then update `.github/workflows/benny.yml` in place, after showing the user the diff:

- The `env` block: channels, lookback, report cap
- Each job's `--model` and `--effort`
- Each job's prompt: its exact operational file path, trigger, thread-only rule, and the intent above
- The `reproduce` job's control-adapter steps and permissions

Do not create a second workflow.

### Creation boundary

Never put a token in the workflow, the prompts, or a committed file. The workflow reads secrets only through `${{ secrets.* }}`.

Leave the repository variable `BENNY_ENABLED` unset until the thread-safety test passes. Without it, the schedule and the relay start nothing; `workflow_dispatch` still runs, for the test.

## 8. Test thread safety

Use a test channel as the source channel, or a harmless test report.

Before testing, confirm that the target repository's `.claude/settings.json`, `.claude/automations/benny/`, every referenced secret-free configuration file, and `.github/workflows/benny.yml` are committed on the default branch, and that both job prompts point at their exact committed operational files. If any check fails, stop. Tell the user that the automation cannot run yet.

Ask the user to post a harmless test report, then run the workflow on it:

```bash
gh workflow run benny.yml -f channel=<source channel ID> -f ts=<report ts>
```

Verify, from the thread and the run's log:

1. Triage stores the root `thread_ts` and posts exactly one verdict as a reply.
2. The verdict contains one configured marker.
3. Repro accepts the marker only from the configured triage identity.
4. Repro keeps the same immutable source coordinates.
5. No source-channel root message appears.
6. A delegated worker cannot use any Slack write action. Check it directly: `printf '%s' '{"tool_name":"mcp__benny-slack__reply","tool_input":{},"agent_id":"a1"}' | node .claude/automations/benny/scripts/benny-guard.mjs` must print a `deny` decision.
7. Missing coordinates, a deleted parent, or a failed preflight produces no post and no tracker issue. Run the workflow again with a reply's `ts` instead of a root's: the `collect` job must fail and nothing must be posted.

Enable normal traffic only after all seven checks pass. Then the user sets the variable:

```bash
gh variable set BENNY_ENABLED --body true
```
