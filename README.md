# pstack-claude

Native Claude Code port of [pstack](https://github.com/cursor/plugins/tree/main/pstack) by Lauren Tan (MIT), with three skills from Cursor's cursor-team-kit (MIT), and of pstack's benny automation pack.

Two plugins:

- `plugins/pstack/`: the skills, agents, output style, and docs.
- `plugins/pstack-benny/`: Benny, two GitHub Actions jobs that triage a Slack issue channel and reproduce confirmed bugs. See [its README](plugins/pstack-benny/README.md).

Both are generated. Do not edit them by hand.

## Layout

- `upstream/`: pinned copy of the Cursor sources (`upstream/REF` holds the commit).
- `port/map.json`: mechanical term replacements.
- `port/patches/`: hand rewrites, as unified diffs against `plugins/pstack/`.
- `port/overlay/`: port-only files.
- `port/drop.txt`: upstream paths left out.
- `port/output-style.json`: how the build turns the poteto-mode skill into the `poteto-mode` output style.
- `scripts/build.mjs`: builds `plugins/pstack/`.
- `scripts/lint.mjs`: checks frontmatter and reports leftover Cursor terms (`--strict` fails on them, `--files` lists lines, `--plugin pstack-benny` lints Benny).
- `port-benny/`: the same pieces for `plugins/pstack-benny/` (`map.json`, `patches/`, `overlay/`, `manifest.json`, `lint-allow.json`). Its overlay holds the `benny-slack` MCP server, the poller, the guard hook, and the workflow template.
- `scripts/build-benny.mjs`: builds `plugins/pstack-benny/` from `upstream/pstack/automations/benny/`.
- `scripts/save-patch.mjs`: saves a hand edit in a built plugin as a patch (`--plugin pstack-benny` for Benny). A patch writes `{{UPSTREAM_REF}}` where the pinned upstream commit goes, so moving the pin does not break it.
- `scripts/sync-upstream.mjs`: moves `upstream/` to another cursor/plugins commit and reports what needs a hand.
- `port/overlay/evals/`: the `claude plugin eval` suite, built into `plugins/pstack/evals/`.

## Build

```bash
node scripts/build.mjs && node scripts/lint.mjs && claude plugin validate plugins/pstack --strict
node scripts/build-benny.mjs && node scripts/lint.mjs --plugin pstack-benny --strict && claude plugin validate plugins/pstack-benny --strict
```

## Sync with upstream

```bash
node scripts/sync-upstream.mjs          # or a commit, tag, or branch of cursor/plugins
```

It replaces `upstream/pstack` and the three vendored team-kit skills, writes `upstream/REF`, lists upstream files added, removed, and changed (marking the ones a port patch covers), then builds both plugins with `--keep-going` and lints them. It exits 2 when something needs a hand:

- A failed patch: its rejected hunks are in `.sync/rejects/`. Edit the built file into the port you want, then `node scripts/save-patch.mjs [--plugin pstack-benny] <path>`.
- New Cursor residue: add a `map.json` rule, a patch, or a `lint-allow.json` entry.
- A new skill: read it whole and port it like the others. A removed skill: drop its patch.
- A changed file that carries a patch: the patch can still apply while the upstream change makes it wrong, so read the upstream diff.

Then rebuild, run the tests and evals, and review `git diff` before committing.

## Evals

`plugins/pstack/evals/routing/` has one case per poteto-mode playbook. Each sends `/pstack:poteto-mode <task>` as a dry run and checks, from the tool calls, that the run opened the right playbook and at most one other.

```bash
claude plugin eval plugins/pstack --ablation none --model opus --runs 3 --threshold 1 -j 4 --no-publish
```

Opus routes all 13 cases. Sonnet opens perf-issue for the hillclimb case first and sometimes stops there.

`plugins/pstack/evals/workflows/` runs arena, swarm, and interrogate on small scaffolded repositories and checks the subagents they spawn (models, efforts, isolation, judge) and what they produce. They spawn real subagents and need a shell:

```bash
claude plugin eval plugins/pstack --tag workflow --ablation none --model sonnet --runs 1 --scaffold --allow-tools Bash Write Edit --threshold 1 -j 3 --no-publish
```

Results land in `plugins/pstack/evals/results/`, which the next build deletes.

## CI

`.github/workflows/ci.yml` checks on every pull request and push to `main` that the built plugins match their sources, then lints, validates, and runs the unit tests. Those checks make no model calls.

A second job runs the routing evals once each on Opus. Running the workflow by hand with `suite: all` adds the workflow evals. The evals run on your Claude subscription through the `CLAUDE_CODE_OAUTH_TOKEN` secret and count against your plan's usage limits; the dollar figures they print (about $1.50 for routing) are list-price estimates, not charges. Without the secret, the eval job is skipped. Make the token with `claude setup-token` (good for a year) and store it with `gh secret set CLAUDE_CODE_OAUTH_TOKEN`, which reads it without echoing. `scripts/eval-summary.mjs` turns a `--json` result into the job summary.

## Try it locally

```bash
claude --plugin-dir plugins/pstack
```

## Install from this repo

```bash
claude plugin marketplace add grant-sunny/pstack-claude
claude plugin install pstack@pstack-claude
claude plugin install pstack-benny@pstack-claude   # optional: Benny
```

Don't install this alongside `pstack@cursor-plugins`; both use the `pstack` namespace.

To turn pstack on for one repository only, run these from that repository and commit `.claude/settings.json`:

```bash
claude plugin marketplace add grant-sunny/pstack-claude --scope project
claude plugin install pstack@pstack-claude --scope project
```

Each teammate still has to install it once in their own clone, with the same `install` command, or by trusting the folder in an interactive `claude` session and accepting the plugin it offers. A `claude -p` run in a folder that was never trusted ignores the project's marketplace and loads nothing.

## Use

- Start a task with `/pstack:poteto-mode`, or keep it on every turn by picking the `pstack:poteto-mode` output style (`/output-style`, or `"outputStyle": "pstack:poteto-mode"` in settings). The style replaces Cursor's Custom Mode.
- Run `/pstack:setup-pstack` once to pick models per role. It writes `~/.claude/rules/pstack-models.md`.
- `/pstack:setup-pstack`, `/pstack:create-verification-skill`, and other skills that write under `.claude/` or `~/.claude/` need you to approve the write. Claude Code treats those folders as sensitive, and headless (`-p`) runs refuse those writes.
- The PR watcher (`skills/poteto-mode/scripts/watch-pr/watch-pr`) needs `gh` and Node 22.18 or newer, or Bun.

## Tests

```bash
cd plugins/pstack/skills/poteto-mode/scripts && bun test watch-pr
node --test tests/benny/benny.test.mjs
```

The Benny tests run the `benny-slack` server, the poller, and the guard hook against a fake Slack (`tests/benny/fake-slack.mjs`).
