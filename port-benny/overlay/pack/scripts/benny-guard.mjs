#!/usr/bin/env node
// PreToolUse hook for Benny runs. Wired in by the workflow's `settings` input, so it never runs in
// people's own sessions.
//
// - Subagents get no Slack at all: every benny-slack tool call from a subagent is denied.
// - No agent reaches Slack except through benny-slack: other Slack MCP tools, and any tool input that
//   names the Slack API, a Slack token, or the token file, are denied.
// - Draft pull requests only: `gh pr merge` and `gh pr ready` are denied.

let raw = "";
for await (const chunk of process.stdin) raw += chunk;
let input;
try {
  input = JSON.parse(raw);
} catch {
  process.exit(0);
}

const tool = String(input.tool_name ?? "");
const args = JSON.stringify(input.tool_input ?? {});
const subagent = Boolean(input.agent_id);

function deny(reason) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: `benny-guard: ${reason}` },
    }),
  );
  process.exit(0);
}

if (tool.startsWith("mcp__benny-slack__")) {
  if (subagent) deny("subagents have no Slack access. Return findings to the coordinator; it is the only Slack poster.");
  process.exit(0);
}
if (/^mcp__.*slack/i.test(tool)) deny("Benny reaches Slack only through the benny-slack tools.");
if (/slack\.com\/api|hooks\.slack\.com|xox[abposr]-|BENNY_SLACK|benny-slack-token/i.test(args))
  deny("Slack API calls, tokens, and the token file are off limits. Use the benny-slack tools (coordinator only).");
if (tool === "Bash" && /\bgh\s+pr\s+(merge|ready)\b/.test(args)) deny("Benny opens draft pull requests only. Do not merge or mark ready.");
process.exit(0);
