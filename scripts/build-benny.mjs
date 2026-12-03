#!/usr/bin/env node
// Builds plugins/pstack-benny/ from upstream/pstack/automations/benny/ + port-benny/. Never edit the output by hand.
//
// Order: copy the upstream pack into pack/ -> map.json rules -> overlay -> manifest and license -> patches.
// Patches are made with: node scripts/save-patch.mjs --plugin pstack-benny <path>

import { execFileSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const UP_PSTACK = join(ROOT, "upstream", "pstack");
const UP = join(UP_PSTACK, "automations", "benny");
const PORT = join(ROOT, "port-benny");
const argv = process.argv.slice(2);
const arg = (name) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : undefined);
const OUT = arg("--out") ?? join(ROOT, "plugins", "pstack-benny");
const SKIP_PATCH = arg("--skip-patch");
const QUIET = argv.includes("--quiet");
const KEEP_GOING = argv.includes("--keep-going"); // as in build.mjs
const problems = [];

const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    if (name === ".DS_Store" || name === "node_modules") return [];
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
const read = (p) => readFileSync(p, "utf8");
const write = (p, s) => {
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, s);
};
const copyTree = (from, to) => {
  for (const src of walk(from)) {
    const dst = join(to, relative(from, src));
    mkdirSync(dirname(dst), { recursive: true });
    cpSync(src, dst);
    chmodSync(dst, statSync(src).mode);
  }
};

// 1. The upstream pack, whole, under pack/.
rmSync(OUT, { recursive: true, force: true });
copyTree(UP, join(OUT, "pack"));

// 2. map.json rules on the upstream text.
const { rules } = JSON.parse(read(join(PORT, "map.json")));
const counts = new Map();
for (const path of walk(join(OUT, "pack")).filter((p) => /\.(md|ya?ml)$/.test(p))) {
  let text = read(path);
  const before = text;
  for (const r of rules) {
    const re = new RegExp(r.find, r.flags ?? "g");
    text = text.replace(re, () => {
      counts.set(r.find, (counts.get(r.find) ?? 0) + 1);
      return r.replace;
    });
  }
  if (text !== before) write(path, text);
}

// 3. Overlay (port-only files) wins over upstream.
if (existsSync(join(PORT, "overlay"))) copyTree(join(PORT, "overlay"), OUT);

// 4. Manifest and license.
const up = JSON.parse(read(join(UP_PSTACK, "plugin.json")));
const cfg = JSON.parse(read(join(PORT, "manifest.json")));
const manifest = { name: cfg.name, displayName: cfg.displayName, description: cfg.description };
for (const k of cfg.keep) if (up[k] !== undefined) manifest[k] = up[k];
manifest.keywords = cfg.keywords;
for (const k of ["homepage", "repository"]) if (cfg[k]) manifest[k] = cfg[k];
manifest.version = `${up.version}${cfg.versionSuffix}`;
mkdirSync(join(OUT, ".claude-plugin"), { recursive: true });
cpSync(join(UP_PSTACK, "assets", "logo.png"), join(OUT, ".claude-plugin", "icon.png"));
manifest.icon = ".claude-plugin/icon.png";
write(join(OUT, ".claude-plugin", "plugin.json"), `${JSON.stringify(manifest, null, 2)}\n`);
cpSync(join(UP_PSTACK, "LICENSE"), join(OUT, "LICENSE"));

// 5. Hand patches, applied last.
const PATCHES = join(PORT, "patches");
const patches = existsSync(PATCHES) ? readdirSync(PATCHES).filter((p) => p.endsWith(".patch") && p !== SKIP_PATCH).sort() : [];
const REJECTS = join(ROOT, ".sync", "rejects");
for (const p of patches) {
  const rej = join(REJECTS, `benny__${p.replace(/\.patch$/, "")}.rej`);
  if (KEEP_GOING) mkdirSync(REJECTS, { recursive: true });
  try {
    execFileSync("patch", ["-p1", "-s", "-N", "-r", KEEP_GOING ? rej : "-", "-d", OUT, "-i", join(PATCHES, p)], { stdio: "pipe" });
  } catch (e) {
    if (!KEEP_GOING) {
      console.error(`patch failed: port-benny/patches/${p}\n${e.stdout}${e.stderr}`);
      process.exit(1);
    }
    problems.push(`patch failed: port-benny/patches/${p} (rejected hunks: ${relative(ROOT, rej)})`);
  }
}

for (const p of problems) console.error(`PROBLEM ${p}`);
if (!QUIET) {
  console.log(`built plugins/pstack-benny (version ${manifest.version}), patches: ${patches.length}`);
  for (const [re, n] of counts) console.log(`  ${String(n).padStart(4)}  ${re}`);
  for (const r of rules.filter((r) => !counts.has(r.find))) console.log(`  unused map rule: ${r.find}`);
}
if (problems.length) process.exit(2);
