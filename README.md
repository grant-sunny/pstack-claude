# pstack-claude

Native Claude Code port of [pstack](https://github.com/cursor/plugins/tree/main/pstack) by Lauren Tan (MIT), with three skills from Cursor's cursor-team-kit (MIT).

`plugins/pstack/` is generated. Do not edit it by hand.

## Layout

- `upstream/`: pinned copy of the Cursor sources (`upstream/REF` holds the commit).
- `port/map.json`: mechanical term replacements.
- `port/patches/`: hand rewrites, as unified diffs against `plugins/pstack/`.
- `port/overlay/`: port-only files.
- `port/drop.txt`: upstream paths left out.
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
claude plugin marketplace add <owner>/pstack-claude
claude plugin install pstack@pstack-claude
```

Don't install this alongside `pstack@cursor-plugins`; both use the `pstack` namespace.
