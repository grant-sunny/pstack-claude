#!/usr/bin/env node
// Prints a Markdown summary of a `claude plugin eval --json` result, with each failed grader.
// Usage: node scripts/eval-summary.mjs <result.json>

import { readFileSync } from "node:fs";

const path = process.argv[2];
if (!path) {
  console.error("usage: eval-summary.mjs <result.json>");
  process.exit(64);
}
const d = JSON.parse(readFileSync(path, "utf8"));
const a = d.aggregates;
const out = [
  `### ${path}`,
  "",
  `${a.casesPassed}/${a.casesTotal} cases passed, score ${a.overallScore.toFixed(2)}, $${(d.costUsd ?? 0).toFixed(2)}${d.partial ? `, partial: ${d.partialReason}` : ""}`,
  "",
  "| case | score | failed graders |",
  "|---|---|---|",
];
for (const c of d.cases) {
  const failed = new Set();
  for (const run of c.arms?.with ?? []) {
    if (run.error) failed.add(`run error: ${String(run.error).replace(/\|/g, "/").slice(0, 80)}`);
    for (const g of run.graders ?? []) if (!g.passed && g.scored !== false) failed.add(g.name);
  }
  out.push(`| ${c.name} | ${c.aggregates.score.toFixed(2)} | ${[...failed].join(", ")} |`);
}
console.log(out.join("\n"));
