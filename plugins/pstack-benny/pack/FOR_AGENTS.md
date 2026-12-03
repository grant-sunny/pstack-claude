# benny automation intent

> Claude Code port. In Cursor, benny is two hosted Cursor Automations with a native Slack trigger. Claude Code has no Slack trigger and no Automations editor, so here the two automations are jobs in one GitHub Actions workflow that runs `anthropics/claude-code-action`. A poller or a relay starts them, and the `benny-slack` MCP server in this pack is their only way into Slack. The intent below is the author's, with those mechanics swapped in.

## what i want to automate

i want two automations that work together in one slack issue channel.

### automation 1: triage issue reports

- trigger: when someone posts a new top-level report in my configured source slack channel, i want this automation to start on that report and keep its original thread coordinates.
- behavior: i want it to read the thread and attachments, classify the report as a bug or performance issue, feature request, question or feedback, or reroute, and trace the likely owning layer before routing.
- tracker: i want it to search my configured tracker for duplicates, update a confident duplicate, and create a ticket only for a clear net-new bug.
- tools: i want slack thread read and reply access, my configured tracker integration, and my optional routing map.
- outcome: i want exactly one reply in the source thread with a short verdict and `[benny:bug]`, `[benny:performance]`, or `[benny:other]`. a bug or performance marker may include the tracker url.
- boundary: i never want this automation to post a root message in the source channel.

### automation 2: reproduce and fix confirmed bugs

- trigger: i want this automation to start from the same new top-level report, after the triage job for it finishes, then wait for the trusted triage marker in the original thread.
- gates: i want it to stop when someone clearly owns the fix. if an existing pull request or merged commit may fix the report, i want verification instead of a competing change.
- behavior: i want it to use my configured control adapter and feature map, reproduce the exact symptom twice through the real ui, and capture screenshots, video, and a read-only state cross-check.
- fix: i want it to verify existing pull requests without authoring over them. after a confirmed repro, it may attempt one bounded root-cause fix, use tdd when the test is cheap, smoke the blast radius, and open a draft pull request only when before-and-after proof passes.
- tools: i want slack thread read and reply access, repository and history access, draft pull request creation, my configured tracker, and my control adapter.
- outcome: i want evidence and a verified result in the source or optional operations threads, plus an optional draft pull request. updates should be concise.
- boundary: i never want this automation to post a root message in the source channel.

### shared rules

- i want the source channel and root thread coordinates to stay immutable for the whole run.
- i treat utility and debug bots as evidence, not delegation or fix ownership.
- i allow subagents to help, but they cannot post to slack or receive slack credentials.
- i want this entire pack committed at `.claude/automations/benny/` in the target repository. its `SKILL.md` files are direct automation instructions, not registered plugin skills.
- i want pstack enabled through the target repository's committed `.claude/settings.json`, and installed in the workflow, only for shared dependencies such as `why`, `tdd`, `unslop`, and the required principle skills.
- i want each automation prompt to read its committed operational file directly. i do not want plugin cache paths, copied excerpts, or slash-skill discovery.
- i keep user-owned configuration, feature maps, routing maps, and secrets outside `.claude/automations/benny/` so pack refreshes cannot overwrite them.
- i want both automations to fail closed when channel coordinates, tracker access, the control adapter, or the feature map are missing or uncertain.
- i want draft pull requests only. do not merge or deploy.

### my configuration

- source slack channel: `<channel>`
- optional operations channel: `<channel or none>`
- repository and default branch: `<repo>`, `<branch>`
- tracker: `<type, team, project, labels, intake status>`
- routing map: `<path or none>`
- triage identity: `<slack user id of the benny bot>`
- control skill: `<configured skill or adapter>`
- feature map: `<committed same-repo path outside the copied pack, or behavior to paraphrase>`
- models: `<triage, reproduce, code, media review>`, each a claude model and effort such as `opus high`
- status emoji strings: `<seen, reproducing, reproduced, blocked, fixing, failed, pull request opened>`
- budgets: `<polling, verdict wait, follow-up, repro, rejection, fix>`
- trigger: `<poller, relay, or both>`

start from [`configuration.example.yaml`](./templates/configuration.example.yaml) and [`feature-map.example.md`](./skills/reproduce-and-fix-issues/references/feature-map.example.md). copy and fill them outside this pack, for example under `.claude/benny/`. keep secret values in github actions secrets.

## for the agent

the human enters setup with `/pstack-benny:setup-benny`, which points you at this file. do not look for or invoke a benny slash skill beyond that one.

1. ask which repository will run the automations.
2. treat the directory containing this `FOR_AGENTS.md` as the source pack.
3. merge the entire source pack into `<target-repository>/.claude/automations/benny/`.
4. preserve every destination-only file. never delete unrelated files or overwrite user-owned configuration, feature maps, or routing maps.
5. when an existing destination file at a source-managed path differs, review the diff and merge without discarding local edits. if ownership is ambiguous, stop and ask before replacing it.
6. verify that the copied `FOR_AGENTS.md` and `skills/setup-benny/SKILL.md` exist in the target repository.
7. read and follow `.claude/automations/benny/skills/setup-benny/SKILL.md` directly from the target repository.

claude code treats `.claude/` as a sensitive folder, so each of these writes asks the human for approval. say so before the first one.

i want you to merge these entries into the target repository's `.claude/settings.json`:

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

preserve every unrelated setting and plugin. validate the json after editing it.

i want verification from a fresh agent rooted in the target repository that loads project settings only. confirm that pstack's `why`, `tdd`, `unslop`, and the principle skills used by benny resolve there. do not count skills loaded from the current session or a user-scoped install.

if project-scoped plugins are unavailable or any shared dependency does not resolve, stop and explain what failed. do not register `.claude/automations/benny/skills/` as plugin skills or expect its files to appear in the slash-skill list.

tell me that `.claude/settings.json`, `.claude/automations/benny/`, any referenced secret-free configuration, and `.github/workflows/benny.yml` must be committed on the default branch before either automation runs. do not create or update the workflow until i explicitly ask, and do not commit or push unless i ask.

for first-time creation, write `.github/workflows/benny.yml` from the pack's `templates/benny.yml`, filled from the finished configuration. the triage job's prompt must read and follow `.claude/automations/benny/skills/triage-issue-reports/SKILL.md`. the repro job's prompt must read and follow `.claude/automations/benny/skills/reproduce-and-fix-issues/SKILL.md`. use these repo-relative paths only after confirming they are committed in the repository where the workflow runs.

for an existing benny workflow, update that file in place. do not create a second workflow.
