#!/usr/bin/env node
// Lints plugins/pstack/, or plugins/pstack-benny/ with --plugin pstack-benny.
//   Frontmatter errors always fail (claude plugin validate does not check values).
//   Cursor residue is reported; with --strict it fails too.
// Usage: node scripts/lint.mjs [--plugin pstack-benny] [--strict] [--files]

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const PLUGIN = argv.includes("--plugin") ? argv[argv.indexOf("--plugin") + 1] : "pstack";
const PORT = { pstack: "port", "pstack-benny": "port-benny" }[PLUGIN];
if (!PORT) {
  console.error(`unknown plugin: ${PLUGIN}`);
  process.exit(64);
}
const OUT = join(ROOT, "plugins", PLUGIN);
const strict = process.argv.includes("--strict");
const showFiles = process.argv.includes("--files");

const walk = (dir) =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
const read = (p) => readFileSync(p, "utf8");

// Kept on purpose: Bugbot (a GitHub bot any repo can have), the `origin` forge (gated on its CLI), /loop (Claude Code has it),
// the inherit-parent/auto role aliases (they still mean "omit model").
// Lines matching these are allowed to mention Cursor (credit, links, history).
const ALLOW_FILES = new Set(["LICENSE"]);
const ALLOW_LINE = /github\.com\/cursor\/plugins|cursor\.com\/blog|ported from|Cursor's pstack|upstream/i;
// Deliberate mentions, listed per file in port/lint-allow.json.
const ALLOW_EXACT = JSON.parse(read(join(ROOT, PORT, "lint-allow.json"))).allow;
const allowed = (rel, line) => ALLOW_EXACT.some((a) => a.file === rel && line.includes(a.contains));

const RESIDUE = [
  ["Task tool / Task field", /`Task`|\bTask (tool|subagent|call|spawn)\b|\bTask `/],
  ["readonly field", /readonly: (true|false)|\breadonly (judge|subagent|reviewer)|\breadonly strips\b/],
  ["environment field", /environment: "(cloud|local)"/],
  ["cloud_base_branch", /cloud_base_branch/],
  ["file_attachments", /file_attachments/],
  ["Cursor model slug", /\b(claude-(opus|fable|sonnet|haiku)-\d|gemini-\d|grok-\d|gpt-\d|composer-\d)/],
  ["-fast suffix", /\b(opus|fable) (xhigh|high|medium|low)-fast\b|`-fast`/],
  [".cursor path", /\.cursor\/|\.cursor-plugin|~\/\.cursor/],
  [".mdc / alwaysApply", /\.mdc\b|alwaysApply/],
  ["agent-transcripts", /agent-transcripts/],
  ["Cursor Automations / routines", /Cursor Automation|\/automate\b(?!-)|api2\.cursor\.sh|update_state|SendToUser|Grok Bot/],
  ["Custom Mode / Option+Enter / Agents Window", /Custom Mode|Option\+Enter|[Aa]gents [Ww]indow/],
  ["Cursor Projects / Project worker", /Project worker|Cursor Project/],
  ["cursor-team-kit", /cursor-team-kit/],
  ["Cursor built-ins", /`?\/?create-skill`?|\bbabysit skill|\/autopilot\b(?!-)|\/visualize\b|\/in-cloud\b|\/add-plugin\b|image[- ]generation tool/],
  ["the word Cursor", /\bCursor\b/],
];

const AGENT_MODELS = new Set(["opus", "sonnet", "haiku", "fable", "inherit"]);
const EFFORTS = new Set(["low", "medium", "high", "xhigh", "max"]);
const COLORS = new Set(["red", "blue", "green", "yellow", "purple", "orange", "pink", "cyan"]);
const SKILL_KEYS = new Set([
  "name", "description", "when_to_use", "argument-hint", "arguments", "disable-model-invocation", "user-invocable",
  "allowed-tools", "disallowed-tools", "model", "effort", "context", "agent", "background", "hooks", "paths", "shell",
  "metadata", "license", "compatibility",
]);
const AGENT_KEYS = new Set([
  "name", "description", "tools", "disallowedTools", "model", "effort", "maxTurns", "skills", "memory", "background",
  "isolation", "color", "omitClaudeMd", "autoCompactWindow", "experimental",
]);

const errors = [];
function frontmatter(path) {
  const m = read(path).match(/^---\n([\s\S]*?)\n---/);
  if (!m) return null;
  const out = {};
  for (const line of m[1].split("\n")) {
    const kv = line.match(/^([A-Za-z_-]+):\s*(.*)$/);
    if (kv) out[kv[1]] = kv[2].trim().replace(/^(["'])(.*)\1$/, "$2");
  }
  return out;
}

for (const dir of readdirSync(join(OUT, "skills"))) {
  const path = join(OUT, "skills", dir, "SKILL.md");
  if (!existsSync(path)) continue;
  const fm = frontmatter(path);
  const rel = relative(OUT, path);
  if (!fm) { errors.push(`${rel}: no frontmatter`); continue; }
  if (fm.name !== dir) errors.push(`${rel}: name "${fm.name}" != folder "${dir}"`);
  if (!fm.description) errors.push(`${rel}: no description`);
  for (const k of Object.keys(fm)) if (!SKILL_KEYS.has(k)) errors.push(`${rel}: unknown skill key "${k}"`);
  if (fm.effort && !EFFORTS.has(fm.effort)) errors.push(`${rel}: bad effort "${fm.effort}"`);
  if (fm.context && fm.context !== "fork") errors.push(`${rel}: bad context "${fm.context}"`);
}
for (const file of existsSync(join(OUT, "agents")) ? readdirSync(join(OUT, "agents")).filter((f) => f.endsWith(".md")) : []) {
  const path = join(OUT, "agents", file);
  const rel = relative(OUT, path);
  const fm = frontmatter(path);
  if (!fm) { errors.push(`${rel}: no frontmatter`); continue; }
  if (!fm.name || !fm.description) errors.push(`${rel}: name and description are required`);
  for (const k of Object.keys(fm)) if (!AGENT_KEYS.has(k)) errors.push(`${rel}: unknown or plugin-ignored agent key "${k}"`);
  if (fm.model && !AGENT_MODELS.has(fm.model) && !/^claude-[a-z0-9-]+$/.test(fm.model)) errors.push(`${rel}: bad model "${fm.model}"`);
  if (fm.effort && !EFFORTS.has(fm.effort)) errors.push(`${rel}: bad effort "${fm.effort}"`);
  if (fm.color && !COLORS.has(fm.color)) errors.push(`${rel}: bad color "${fm.color}"`);
  if (fm.isolation && fm.isolation !== "worktree") errors.push(`${rel}: bad isolation "${fm.isolation}"`);
  if (fm.background && !["true", "false"].includes(fm.background)) errors.push(`${rel}: bad background "${fm.background}"`);
}
const manifest = JSON.parse(read(join(OUT, ".claude-plugin", "plugin.json")));
if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(manifest.name)) errors.push(`plugin.json: bad name "${manifest.name}"`);

const hits = new Map(RESIDUE.map(([k]) => [k, []]));
for (const path of walk(OUT).filter((p) => /\.(md|ya?ml)$/.test(p))) {
  const rel = relative(OUT, path);
  if (ALLOW_FILES.has(rel)) continue;
  read(path).split("\n").forEach((line, i) => {
    if (ALLOW_LINE.test(line) || allowed(rel, line)) return;
    for (const [key, re] of RESIDUE) if (re.test(line)) hits.get(key).push(`${rel}:${i + 1}`);
  });
}

for (const e of errors) console.log(`ERROR ${e}`);
let total = 0;
console.log("\nCursor residue (term: lines):");
for (const [key, list] of hits) {
  if (!list.length) continue;
  total += list.length;
  const files = [...new Set(list.map((l) => l.replace(/:\d+$/, "")))];
  console.log(`  ${String(list.length).padStart(4)}  ${key}  (${files.length} files)`);
  if (showFiles) for (const l of list) console.log(`          ${l}`);
}
console.log(`  ${String(total).padStart(4)}  total`);
console.log(`\n${errors.length} frontmatter error(s)`);
if (errors.length || (strict && total)) process.exit(1);
