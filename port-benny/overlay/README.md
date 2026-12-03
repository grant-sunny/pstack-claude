# pstack-benny

Benny for Claude Code. It runs two jobs on GitHub Actions for one Slack issue channel. The first triages each new report and posts one verdict in its thread. The second reproduces confirmed bugs through your app's real UI and may open a small draft fix.

Ported from the benny automation pack in [pstack](https://github.com/cursor/plugins/tree/main/pstack) by Lauren Tan (MIT). Cursor runs Benny as two hosted Automations with a native Slack trigger. Claude Code has neither a Slack trigger nor an Automations editor, so this port runs on GitHub Actions with `anthropics/claude-code-action`. A poller or a relay starts the jobs, and a small MCP server, `benny-slack`, gives them thread-only Slack access.

## Install

```bash
claude plugin marketplace add grant-sunny/pstack-claude
claude plugin install pstack-benny@pstack-claude
```

Then, in the repository that will run Benny:

```text
/pstack-benny:setup-benny
```

Setup copies the pack to `.claude/automations/benny/`, enables pstack in `.claude/settings.json`, writes your configuration under `.claude/benny/`, and prepares `.github/workflows/benny.yml`. It does not commit, push, or turn the poller on until you ask. See [`pack/README.md`](./pack/README.md) for the steps and [`pack/FOR_AGENTS.md`](./pack/FOR_AGENTS.md) for the intent.

## Needs

- A GitHub repository with Actions, and the secrets `BENNY_SLACK_BOT_TOKEN` plus `CLAUDE_CODE_OAUTH_TOKEN` from `claude setup-token`, so the jobs run on your Claude subscription.
- A Slack app from [`pack/templates/slack-app-manifest.yaml`](./pack/templates/slack-app-manifest.yaml), invited to the source channel.
- An issue-tracker adapter (a skill, an MCP server, or `gh` for GitHub Issues) and a control adapter that can drive your app.
