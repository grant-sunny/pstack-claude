# benny

benny gives you two automations for slack issue reports. one triages each report. the other reproduces confirmed bugs and may prepare a small draft fix.

> Claude Code port: the two automations are jobs in a GitHub Actions workflow (`templates/benny.yml`) that runs `anthropics/claude-code-action`. Cursor starts them from Slack directly; here a poller, a relay, or a manual run starts them. All Slack access goes through the `benny-slack` MCP server in `scripts/`.

the files in this directory are dormant setup and automation sources. they do not appear as slash skills.

## set it up

1. run `/pstack-benny:setup-benny` and name the target repository.
2. let setup merge this whole directory into the target at `.claude/automations/benny/`. it must preserve destination-only files and review conflicts instead of overwriting local edits.
3. let setup enable pstack in the target repository's `.claude/settings.json` for shared dependencies:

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

4. keep user-owned configuration outside the copied pack, for example in `.claude/benny/`. adapt [`configuration.example.yaml`](./templates/configuration.example.yaml) and [`feature-map.example.md`](./skills/reproduce-and-fix-issues/references/feature-map.example.md).
5. create the slack app from [`slack-app-manifest.yaml`](./templates/slack-app-manifest.yaml), invite it to the source channel, and store its bot token and your claude credentials as github actions secrets.
6. let setup write `.github/workflows/benny.yml` from [`benny.yml`](./templates/benny.yml). commit it with `.claude/settings.json`, `.claude/automations/benny/`, and any secret-free configuration on the default branch.
7. run the workflow by hand on a harmless test report and verify every source-channel post stays in the original thread. then set the repository variable `BENNY_ENABLED` to `true` to turn on the poller.

## how the jobs start

- **poller** (default): the workflow's schedule runs every 5 minutes, finds new top-level reports from people in the source channel, and claims each with a reaction. github may delay scheduled runs.
- **relay** (optional, faster): anything that receives slack's events can start a run at once with `POST /repos/<owner>/<repo>/dispatches` and `{"event_type": "benny-report", "client_payload": {"channel": "<id>", "ts": "<ts>"}}`. the relay is not included. it must check slack's request signature.
- **by hand**: `gh workflow run benny.yml -f channel=<id> -f ts=<ts>`.

every path claims the report first, so a report never gets two runs.

## what keeps slack posts in the thread

- `benny-slack` posts only as a reply under an existing, undeleted root, in the source or operations channel. its one root post is the status message in the operations channel.
- `benny-guard` (a hook the workflow adds) denies every slack tool to subagents, blocks any other route to slack, and blocks `gh pr merge` and `gh pr ready`.
- the bot token reaches the runner as a file that `benny-slack` reads on its first call and then deletes. after that the token is only in that server's memory, not in the environment or on disk.
