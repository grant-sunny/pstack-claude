#!/usr/bin/env node
// Saves hand edits to files in plugins/pstack/ as patches in port/patches/.
// Usage: node scripts/save-patch.mjs [--plugin pstack-benny] <path relative to the plugin> [...]
// With --plugin pstack-benny it works on plugins/pstack-benny/ and port-benny/ instead.
// For each file: rebuild into a temp dir without that file's patch, diff against the edited file,
// and write <port>/patches/<path with / as __>.patch (or delete it when there is no difference).
// Only edit files that came from upstream this way; port-only files go in <port>/overlay/.

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const REF = readFileSync(join(ROOT, "upstream", "REF"), "utf8").trim();
const args = process.argv.slice(2);
const PLUGIN = args[0] === "--plugin" ? args.splice(0, 2)[1] : "pstack";
const TARGETS = {
  pstack: { build: "build.mjs", port: "port" },
  "pstack-benny": { build: "build-benny.mjs", port: "port-benny" },
};
if (!TARGETS[PLUGIN]) {
  console.error(`unknown plugin: ${PLUGIN}`);
  process.exit(64);
}
const { build, port } = TARGETS[PLUGIN];
const OUT = join(ROOT, "plugins", PLUGIN);
const files = args;
if (!files.length) {
  console.error("usage: save-patch.mjs [--plugin pstack-benny] <path relative to the plugin> [...]");
  process.exit(64);
}
for (const rel of files) {
  const name = `${rel.replaceAll("/", "__")}.patch`;
  const tmp = mkdtempSync(join(tmpdir(), "pstack-base-"));
  const base = join(tmp, PLUGIN);
  execFileSync("node", [join(ROOT, "scripts", build), "--out", base, "--skip-patch", name, "--quiet"], { stdio: "inherit" });
  if (!existsSync(join(base, rel))) {
    console.error(`${rel}: not in the upstream build; put port-only files in ${port}/overlay/`);
    process.exit(1);
  }
  const d = spawnSync("diff", ["-u", "--label", `a/${rel}`, "--label", `b/${rel}`, join(base, rel), join(OUT, rel)], { encoding: "utf8" });
  rmSync(tmp, { recursive: true, force: true });
  const dst = join(ROOT, port, "patches", name);
  if (d.status === 0) {
    rmSync(dst, { force: true });
    console.log(`${rel}: no change, no patch`);
  } else if (d.status === 1) {
    // Store the pinned upstream commit as a placeholder; the build fills in the current one.
    writeFileSync(dst, d.stdout.replaceAll(REF, "{{UPSTREAM_REF}}"));
    console.log(`${rel}: wrote ${port}/patches/${name} (${d.stdout.split("\n").filter((l) => /^[+-][^+-]/.test(l)).length} changed lines)`);
  } else {
    console.error(d.stderr);
    process.exit(1);
  }
}
