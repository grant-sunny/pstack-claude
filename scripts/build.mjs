#!/usr/bin/env node
// Builds plugins/pstack/ from upstream/ + port/. Never edit plugins/pstack/ by hand.
//
// Order: copy upstream (minus port/drop.txt) -> vendored team-kit skills -> overlay ->
// frontmatter fixes -> route line -> map.json rules -> /skill prefixes -> dead links -> patches ->
// output style.

import { execFileSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, posix, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const UP = join(ROOT, "upstream", "pstack");
const KIT = join(ROOT, "upstream", "cursor-team-kit");
const PORT = join(ROOT, "port");
const argv = process.argv.slice(2);
const arg = (name) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : undefined);
const OUT = arg("--out") ?? join(ROOT, "plugins", "pstack");
const SKIP_PATCH = arg("--skip-patch");
const QUIET = argv.includes("--quiet");
// --keep-going: apply every patch even after one fails, save rejects under .sync/rejects/, exit 2 at the end.
const KEEP_GOING = argv.includes("--keep-going");
const problems = [];
const REF = readFileSync(join(ROOT, "upstream", "REF"), "utf8").trim();
const GITHUB = `https://github.com/cursor/plugins/blob/${REF}/pstack`;
const KIT_SKILLS = ["deslop", "control-ui", "control-cli"];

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

// 1. Copy upstream minus drops, keeping the executable bit.
const drops = read(join(PORT, "drop.txt"))
  .split("\n")
  .map((l) => l.trim())
  .filter((l) => l && !l.startsWith("#"));
const dropped = (rel) => drops.some((d) => rel === d || rel.startsWith(d.endsWith("/") ? d : `${d}/`) || rel === d.replace(/\/$/, ""));

rmSync(OUT, { recursive: true, force: true });
for (const src of walk(UP)) {
  const rel = relative(UP, src);
  if (dropped(rel)) continue;
  const dst = join(OUT, rel);
  mkdirSync(dirname(dst), { recursive: true });
  cpSync(src, dst);
  chmodSync(dst, statSync(src).mode);
}

// 2. Vendored cursor-team-kit skills (MIT, Cursor).
for (const s of KIT_SKILLS) cpSync(join(KIT, "skills", s), join(OUT, "skills", s), { recursive: true });

// 3. Overlay (port-only files) wins over upstream.
const OVERLAY = join(PORT, "overlay");
if (existsSync(OVERLAY)) for (const src of walk(OVERLAY)) {
  const dst = join(OUT, relative(OVERLAY, src));
  mkdirSync(dirname(dst), { recursive: true });
  cpSync(src, dst);
  chmodSync(dst, statSync(src).mode);
}

// 4. Manifest and license.
const up = JSON.parse(read(join(UP, "plugin.json")));
const cfg = JSON.parse(read(join(PORT, "manifest.json")));
const manifest = { name: cfg.name, displayName: cfg.displayName, description: cfg.description };
for (const k of cfg.keep) if (up[k] !== undefined) manifest[k] = up[k];
for (const k of ["homepage", "repository"]) if (cfg[k]) manifest[k] = cfg[k];
manifest.version = `${up.version}${cfg.versionSuffix}`;
cpSync(join(UP, "assets", "logo.png"), join(OUT, ".claude-plugin", "icon.png"));
manifest.icon = ".claude-plugin/icon.png";
write(join(OUT, ".claude-plugin", "plugin.json"), `${JSON.stringify(manifest, null, 2)}\n`);
write(
  join(OUT, "LICENSE"),
  `${read(join(UP, "LICENSE")).trim()}\n\n---\n\nskills/deslop, skills/control-ui, and skills/control-cli come from cursor-team-kit:\n\n${read(join(KIT, "LICENSE")).trim()}\n`,
);

// 5. Frontmatter fixes.
const EFFORTS = "xhigh|high|medium|low";
function splitFrontmatter(text) {
  const m = text.match(/^---\n([\s\S]*?)\n---\n?/);
  return m ? { fm: m[1], body: text.slice(m[0].length) } : { fm: null, body: text };
}
function slugToModel(slug) {
  const m = slug.match(new RegExp(`^claude-(opus|fable|sonnet|haiku)-[0-9-]+?-(${EFFORTS})(?:-fast)?$`));
  return m ? { model: m[1], effort: m[2] } : null;
}
for (const path of walk(join(OUT, "skills")).filter((p) => p.endsWith("/SKILL.md"))) {
  const { fm, body } = splitFrontmatter(read(path));
  if (fm === null) continue;
  const kept = fm.split("\n").filter((l) => !/^(icon|color):/.test(l));
  write(path, `---\n${kept.join("\n")}\n---\n${body}`);
}
for (const path of walk(join(OUT, "agents")).filter((p) => p.endsWith(".md"))) {
  const { fm, body } = splitFrontmatter(read(path));
  if (fm === null) continue;
  const lines = fm.split("\n").flatMap((l) => {
    if (/^is_background:\s*true/.test(l)) return ["background: true"];
    if (/^is_background:/.test(l)) return [];
    const m = l.match(/^model:\s*(\S+)/);
    if (m) {
      const mapped = slugToModel(m[1]);
      if (mapped) return [`model: ${mapped.model}`, `effort: ${mapped.effort}`];
      if (["auto", "inherit-parent", "inherit"].includes(m[1])) return ["model: inherit"];
    }
    return [l];
  });
  write(path, `---\n${lines.join("\n")}\n---\n${body}`);
}

// 6. Route line: skills that run other pstack skills get one sentence under their H1.
const skills = readdirSync(join(OUT, "skills")).filter((n) => existsSync(join(OUT, "skills", n, "SKILL.md")));
const ROUTE_LINE =
  "To run another pstack skill named here, Read `../<name>/SKILL.md` from this skill's folder and follow it. " +
  "Don't use the Skill tool for pstack skills: they are user-invoked only, so it refuses them.";
const routed = [];
for (const skill of skills) {
  const dir = join(OUT, "skills", skill);
  const others = skills.filter((n) => n !== skill).map((n) => n.replace(/[-]/g, "\\-")).join("|");
  const route = new RegExp(`the \\*\\*(${others})\\*\\* skill|\`/(${others})\`|\\]\\(\\.\\./(${others})/SKILL\\.md\\)|\\b(principle-[a-z-]+)\\b`);
  const mds = walk(dir).filter((p) => p.endsWith(".md"));
  if (!mds.some((p) => route.test(read(p)))) continue;
  const path = join(dir, "SKILL.md");
  const text = read(path);
  if (!/^# /m.test(text)) {
    console.warn(`WARN skills/${skill}/SKILL.md routes but has no H1; route line not added`);
    continue;
  }
  write(path, text.replace(/^(# .*)\n+/m, `$1\n\n${ROUTE_LINE}\n\n`));
  routed.push(skill);
}

// 7. map.json rules, then `/skill` -> `/pstack:skill`, then dead relative links -> pinned GitHub URLs.
const { rules } = JSON.parse(read(join(PORT, "map.json")));
const compiled = rules.map((r) => ({ re: new RegExp(r.find, r.flags ?? "g"), replace: r.replace }));
const skillAlt = skills.map((n) => n.replace(/-/g, "\\-")).join("|");
const slash = new RegExp(`(^|\`|\\[)/(${skillAlt})(?=[\\s\`\\]]|$)`, "gm");
const LINK = /\]\(([^)\s]+)\)/g;
const counts = new Map();
for (const path of walk(OUT).filter((p) => p.endsWith(".md"))) {
  const rel = relative(OUT, path);
  let text = read(path);
  const before = text;
  for (const { re, replace } of compiled) {
    text = text.replace(re, (...args) => {
      counts.set(re.source, (counts.get(re.source) ?? 0) + 1);
      return args[0].replace(new RegExp(re.source, re.flags.replace("g", "")), replace);
    });
  }
  text = text.replace(slash, "$1/pstack:$2");
  text = text.replace(LINK, (link, href) => {
    const target = href.replace(/[#?].*/, "");
    if (!target || /^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith("#")) return link;
    const resolved = posix.join(posix.dirname(rel), target).replace(/\/$/, "");
    if (resolved.startsWith("..") || existsSync(join(OUT, resolved))) return link;
    if (!existsSync(join(UP, resolved))) return link;
    return `](${GITHUB}/${resolved}${href.slice(href.search(/[#?]|$/))})`;
  });
  if (text !== before) write(path, text);
}

// 8. Hand patches: one unified diff per output file, port/patches/<path with / as __>.patch,
// made by scripts/save-patch.mjs. Applied last, so they patch the mapped text. {{UPSTREAM_REF}} in a patch
// stands for upstream/REF.
const PATCHES = join(PORT, "patches");
const patches = existsSync(PATCHES) ? readdirSync(PATCHES).filter((p) => p.endsWith(".patch") && p !== SKIP_PATCH).sort() : [];
const REJECTS = join(ROOT, ".sync", "rejects");
for (const p of patches) {
  const rej = join(REJECTS, `${p.replace(/\.patch$/, "")}.rej`);
  if (KEEP_GOING) mkdirSync(REJECTS, { recursive: true });
  try {
    // Patches say {{UPSTREAM_REF}} where the pinned upstream commit goes, so a sync does not break them.
    const text = read(join(PATCHES, p)).replaceAll("{{UPSTREAM_REF}}", REF);
    execFileSync("patch", ["-p1", "-s", "-N", "-r", KEEP_GOING ? rej : "-", "-d", OUT], { input: text, stdio: ["pipe", "pipe", "pipe"] });
  } catch (e) {
    if (!KEEP_GOING) {
      console.error(`patch failed: port/patches/${p}\n${e.stdout}${e.stderr}`);
      process.exit(1);
    }
    problems.push(`patch failed: port/patches/${p} (rejected hunks: ${relative(ROOT, rej)})`);
  }
}

// 9. Output style: the poteto-mode skill kept on every turn, standing in for a Custom Mode.
const style = JSON.parse(read(join(PORT, "output-style.json")));
let body = splitFrontmatter(read(join(OUT, style.source))).body;
for (const [find, replace] of style.replace) {
  const hits = body.split(find).length - 1;
  if (hits !== 1) {
    const msg = `output-style.json: expected one match, found ${hits}: ${find}`;
    if (!KEEP_GOING) {
      console.error(msg);
      process.exit(1);
    }
    problems.push(msg);
    continue;
  }
  body = body.replace(find, () => replace);
}
for (const bad of style.forbid)
  if (body.includes(bad)) {
    const msg = `output-style.json: built style still contains "${bad}"; add a replacement`;
    if (!KEEP_GOING) {
      console.error(msg);
      process.exit(1);
    }
    problems.push(msg);
  }
const fm = Object.entries(style.frontmatter)
  .map(([k, v]) => `${k}: ${typeof v === "string" ? JSON.stringify(v) : v}`)
  .join("\n");
write(join(OUT, style.target), `---\n${fm}\n---\n${body.startsWith("\n") ? "" : "\n"}${body}`);

const unused = compiled.filter(({ re }) => !counts.has(re.source)).map(({ re }) => re.source);
for (const p of problems) console.error(`PROBLEM ${p}`);
if (!QUIET) {
  console.log(`built plugins/pstack from cursor/plugins@${REF.slice(0, 7)}`);
  console.log(`  skills: ${skills.length}, route line added to ${routed.length}, patches: ${patches.length}`);
  for (const [re, n] of counts) console.log(`  ${String(n).padStart(4)}  ${re}`);
  for (const re of unused) console.log(`  unused map rule: ${re}`);
}
if (problems.length) process.exit(2);
