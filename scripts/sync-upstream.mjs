#!/usr/bin/env node
// Moves upstream/ to another cursor/plugins commit, rebuilds both plugins, and reports what needs a hand.
// Usage: node scripts/sync-upstream.mjs [<ref>]   (default: main; needs gh)
//
// 1. Resolve <ref> to a commit and download it.
// 2. Replace upstream/pstack and the vendored cursor-team-kit skills, and write upstream/REF.
// 3. Report upstream files added, removed, and changed, and which changed files carry a port patch.
// 4. Build both plugins with --keep-going (rejected hunks land in .sync/rejects/) and lint both with --strict.
// Exit 0 when everything applies and lints clean, 2 when something needs a hand. Commit nothing; review the diff.

import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const UP = join(ROOT, "upstream");
const REPO = "cursor/plugins";
const KIT_SKILLS = ["deslop", "control-ui", "control-cli"];
const ref = process.argv[2] ?? "main";

const gh = (...args) => execFileSync("gh", args, { encoding: "utf8", maxBuffer: 1 << 30 });
const walk = (dir) =>
  existsSync(dir)
    ? readdirSync(dir).flatMap((n) => {
        if (n === ".DS_Store" || n === "node_modules") return [];
        const p = join(dir, n);
        return statSync(p).isDirectory() ? walk(p) : [p];
      })
    : [];
const files = (dir) => new Map(walk(dir).map((p) => [relative(dir, p), readFileSync(p)]));

const sha = gh("api", `repos/${REPO}/commits/${ref}`, "--jq", ".sha").trim();
const old = readFileSync(join(UP, "REF"), "utf8").trim();
console.log(`upstream: ${old.slice(0, 12)} -> ${sha.slice(0, 12)} (${ref})`);

// 1. Download and unpack.
const tmp = mkdtempSync(join(tmpdir(), "pstack-sync-"));
const tgz = join(tmp, "plugins.tgz");
writeFileSync(tgz, execFileSync("gh", ["api", `repos/${REPO}/tarball/${sha}`], { maxBuffer: 1 << 30 }));
execFileSync("tar", ["-xzf", tgz, "-C", tmp]);
const top = readdirSync(tmp).find((n) => n !== "plugins.tgz");
const src = join(tmp, top);

// 2. Compare, then replace.
const before = new Map([...files(join(UP, "pstack"))].map(([k, v]) => [`pstack/${k}`, v]));
for (const s of KIT_SKILLS) for (const [k, v] of files(join(UP, "cursor-team-kit", "skills", s))) before.set(`cursor-team-kit/skills/${s}/${k}`, v);
const after = new Map([...files(join(src, "pstack"))].map(([k, v]) => [`pstack/${k}`, v]));
for (const s of KIT_SKILLS) for (const [k, v] of files(join(src, "cursor-team-kit", "skills", s))) after.set(`cursor-team-kit/skills/${s}/${k}`, v);
const added = [...after.keys()].filter((k) => !before.has(k));
const removed = [...before.keys()].filter((k) => !after.has(k));
const changed = [...after.keys()].filter((k) => before.has(k) && !before.get(k).equals(after.get(k)));

rmSync(join(UP, "pstack"), { recursive: true, force: true });
cpSync(join(src, "pstack"), join(UP, "pstack"), { recursive: true });
rmSync(join(UP, "cursor-team-kit"), { recursive: true, force: true });
for (const s of KIT_SKILLS) cpSync(join(src, "cursor-team-kit", "skills", s), join(UP, "cursor-team-kit", "skills", s), { recursive: true });
cpSync(join(src, "cursor-team-kit", "LICENSE"), join(UP, "cursor-team-kit", "LICENSE"));
writeFileSync(join(UP, "REF"), `${sha}\n`);
rmSync(tmp, { recursive: true, force: true });

// 3. Report. A port patch is named after its output path, which matches the upstream path for most files.
const patched = new Map();
for (const [dir, prefix, upPrefix] of [
  ["port/patches", "", "pstack/"],
  ["port-benny/patches", "benny ", "pstack/automations/benny/"],
])
  for (const p of existsSync(join(ROOT, dir)) ? readdirSync(join(ROOT, dir)) : []) {
    const out = p.replace(/\.patch$/, "").replaceAll("__", "/");
    patched.set(`${upPrefix}${upPrefix.includes("benny") ? out.replace(/^pack\//, "") : out}`, `${dir}/${p}`);
  }
// Paths port/drop.txt leaves out of the build are counted, not listed.
const drops = readFileSync(join(ROOT, "port", "drop.txt"), "utf8")
  .split("\n")
  .map((l) => l.trim())
  .filter((l) => l && !l.startsWith("#"))
  .map((d) => `pstack/${d}`);
const isDropped = (f) => drops.some((d) => f === d || f.startsWith(d.endsWith("/") ? d : `${d}/`)) && !f.startsWith("pstack/automations/benny/");
const skillOf = (list) => [...new Set(list.map((f) => f.match(/^pstack\/skills\/([^/]+)\/SKILL\.md$/)?.[1]).filter(Boolean))];
const newSkills = skillOf(added);
const goneSkills = skillOf(removed);
if (newSkills.length) console.log(`\nnew skills: ${newSkills.join(", ")}`);
if (goneSkills.length) console.log(`\nremoved skills: ${goneSkills.join(", ")} (their /skill mentions are no longer prefixed, so patches that mention them can fail)`);
const show = (title, all, mark) => {
  const list = all.filter((f) => !isDropped(f));
  const hidden = all.length - list.length;
  if (!all.length) return;
  console.log(`\n${title} (${list.length}${hidden ? `, plus ${hidden} in paths drop.txt leaves out` : ""}):`);
  for (const f of list.sort()) console.log(`  ${f}${mark && patched.has(f) ? `   <- ${patched.get(f)}` : ""}`);
};
show("added upstream", added);
show("removed upstream", removed, true);
show("changed upstream", changed, true);
if (!added.length && !removed.length && !changed.length) console.log("\nno upstream changes in pstack or the vendored team-kit skills");

// 4. Build and lint.
let trouble = false;
const run = (label, cmd, args) => {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: "utf8" });
  const out = `${r.stdout}${r.stderr}`.trim();
  console.log(`\n== ${label}: ${r.status === 0 ? "ok" : `exit ${r.status}`}`);
  const lines = out.split("\n").filter((l) => /PROBLEM|ERROR|unused map rule|residue|WARN|^\s+\d+\s+\S|^\s{2,}\S+:\d+$/.test(l) && !/^\s+\d+\s+(\\|`|~|\(|subagent_type|always|an always|Cursor's)/.test(l));
  if (lines.length) console.log(lines.join("\n"));
  if (r.status !== 0) trouble = true;
};
rmSync(join(ROOT, ".sync"), { recursive: true, force: true });
run("build pstack", "node", ["scripts/build.mjs", "--keep-going"]);
run("build pstack-benny", "node", ["scripts/build-benny.mjs", "--keep-going"]);
run("lint pstack", "node", ["scripts/lint.mjs", "--strict", "--files"]);
run("lint pstack-benny", "node", ["scripts/lint.mjs", "--plugin", "pstack-benny", "--strict", "--files"]);

console.log(`
Next:
- For each failed patch, edit the built file into the port you want (the rejected hunks are in .sync/rejects/),
  then save it: node scripts/save-patch.mjs [--plugin pstack-benny] <path>.
- For new Cursor residue, add a map.json rule, a patch, or a lint-allow entry.
- For an added skill, read it whole and port it like the others; for a removed one, drop its patch.
- Rebuild with node scripts/build.mjs && node scripts/build-benny.mjs, rerun the tests and evals, review git diff, commit.`);
process.exit(trouble ? 2 : 0);
