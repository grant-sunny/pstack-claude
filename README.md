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
- `scripts/save-patch.mjs`: saves a hand edit in a built plugin as a patch (`--plugin pstack-benny` for Benny).

## Build

```bash
node scripts/build.mjs && node scripts/lint.mjs && claude plugin validate plugins/pstack --strict
node scripts/build-benny.mjs && node scripts/lint.mjs --plugin pstack-benny --strict && claude plugin validate plugins/pstack-benny --strict
```

## Try it locally

```bash
claude --plugin-dir plugins/pstack
```

## Install from this repo

```bash
claude plugin marketplace add grbellar/pstack-claude
claude plugin install pstack@pstack-claude
claude plugin install pstack-benny@pstack-claude   # optional: Benny
```

Don't install this alongside `pstack@cursor-plugins`; both use the `pstack` namespace.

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
