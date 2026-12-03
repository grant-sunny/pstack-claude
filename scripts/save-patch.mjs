#!/usr/bin/env node
// Saves hand edits to files in plugins/pstack/ as patches in port/patches/.
// Usage: node scripts/save-patch.mjs <path relative to plugins/pstack> [...]
// For each file: rebuild into a temp dir without that file's patch, diff against the edited file,
// and write port/patches/<path with / as __>.patch (or delete it when there is no difference).
// Only edit files that came from upstream this way; port-only files go in port/overlay/.

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "plugins", "pstack");
const files = process.argv.slice(2);
if (!files.length) {
  console.error("usage: save-patch.mjs <path relative to plugins/pstack> [...]");
  process.exit(64);
}
for (const rel of files) {
  const name = `${rel.replaceAll("/", "__")}.patch`;
  const tmp = mkdtempSync(join(tmpdir(), "pstack-base-"));
  const base = join(tmp, "pstack");
  execFileSync("node", [join(ROOT, "scripts", "build.mjs"), "--out", base, "--skip-patch", name, "--quiet"], { stdio: "inherit" });
  if (!existsSync(join(base, rel))) {
    console.error(`${rel}: not in the upstream build; put port-only files in port/overlay/`);
    process.exit(1);
  }
  const d = spawnSync("diff", ["-u", "--label", `a/${rel}`, "--label", `b/${rel}`, join(base, rel), join(OUT, rel)], { encoding: "utf8" });
  rmSync(tmp, { recursive: true, force: true });
  const dst = join(ROOT, "port", "patches", name);
  if (d.status === 0) {
    rmSync(dst, { force: true });
    console.log(`${rel}: no change, no patch`);
  } else if (d.status === 1) {
    writeFileSync(dst, d.stdout);
    console.log(`${rel}: wrote port/patches/${name} (${d.stdout.split("\n").filter((l) => /^[+-][^+-]/.test(l)).length} changed lines)`);
  } else {
    console.error(d.stderr);
    process.exit(1);
  }
}
