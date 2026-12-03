# pstack-claude

Native Claude Code port of [pstack](https://github.com/cursor/plugins/tree/main/pstack) by Lauren Tan (MIT), with three skills from Cursor's cursor-team-kit (MIT).

`plugins/pstack/` is generated. Do not edit it by hand.

## Layout

- `upstream/`: pinned copy of the Cursor sources (`upstream/REF` holds the commit).
- `port/map.json`: mechanical term replacements.
- `port/patches/`: hand rewrites, as unified diffs against `plugins/pstack/`.
- `port/overlay/`: port-only files.
- `port/drop.txt`: upstream paths left out.
- `port/output-style.json`: how the build turns the poteto-mode skill into the `poteto-mode` output style.
- `scripts/build.mjs`: builds `plugins/pstack/`.
- `scripts/lint.mjs`: checks frontmatter and reports leftover Cursor terms (`--strict` fails on them, `--files` lists lines).

## Build

```bash
node scripts/build.mjs && node scripts/lint.mjs && claude plugin validate plugins/pstack --strict
```

## Try it locally

```bash
claude --plugin-dir plugins/pstack
```

## Install from this repo

```bash
claude plugin marketplace add grbellar/pstack-claude
claude plugin install pstack@pstack-claude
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
```
