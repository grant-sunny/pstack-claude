// Tests for the benny pack's scripts against a fake Slack. Run: node --test tests/benny/
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { startFakeSlack } from "./fake-slack.mjs";

const SCRIPTS = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "plugins", "pstack-benny", "pack", "scripts");
const SRC = "CSOURCE01";
const OPS = "COPS00001";
const ROOT = "1700000000.000100";
const REPLY = "1700000001.000200";
const DELETED = "1700000002.000300";
const BOT_ROOT = "1700000003.000400";
const OLD_CLAIMED = "1700000004.000500";

let slack;
const now = () => `${Math.floor(Date.now() / 1000) - 60}.000100`;

before(async () => {
  slack = await startFakeSlack({
    channels: {
      [SRC]: [
        { ts: ROOT, user: "UALICE", text: "the export button does nothing", files: [{ id: "F12345", name: "shot.png", mimetype: "image/png", size: 7 }] },
        { ts: REPLY, user: "UBOB", thread_ts: ROOT, text: "same here" },
        { ts: DELETED, subtype: "tombstone", text: "This message was deleted." },
        { ts: BOT_ROOT, user: "UOTHERBOT", bot_id: "BOTHER", text: "deploy finished" },
      ],
      [OPS]: [],
    },
    files: { F12345: { id: "F12345", name: "shot.png", mimetype: "image/png", size: 7, channels: [SRC] }, F99999: { id: "F99999", name: "x.png", size: 7, channels: ["CELSEWHERE"] } },
  });
});
after(() => slack.close());

// ---- benny-slack (MCP over stdio) ----

function mcp(env) {
  const child = spawn("node", [join(SCRIPTS, "benny-slack.mjs")], {
    env: { PATH: process.env.PATH, BENNY_SLACK_API: slack.url, BENNY_SOURCE_CHANNEL: SRC, ...env },
    stdio: ["pipe", "pipe", "inherit"],
  });
  let buf = "";
  const waiting = new Map();
  child.stdout.on("data", (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      const msg = JSON.parse(buf.slice(0, i));
      buf = buf.slice(i + 1);
      waiting.get(msg.id)?.(msg);
    }
  });
  let id = 0;
  const rpc = (method, params) =>
    new Promise((resolve) => {
      waiting.set(++id, resolve);
      child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
    });
  const call = async (name, args) => {
    const r = (await rpc("tools/call", { name, arguments: args })).result;
    return { error: Boolean(r.isError), text: r.content[0].text };
  };
  return { rpc, call, close: () => child.kill() };
}

test("benny-slack lists its tools", async () => {
  const s = mcp({ BENNY_SLACK_BOT_TOKEN: "xoxb-test" });
  const init = await s.rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "0" } });
  assert.equal(init.result.serverInfo.name, "benny-slack");
  const { result } = await s.rpc("tools/list", {});
  assert.deepEqual(result.tools.map((t) => t.name).sort(), ["download_file", "edit_status", "post_status", "read_thread", "reply", "whoami"]);
  s.close();
});

test("reply posts inside the thread and nowhere else", async () => {
  const s = mcp({ BENNY_SLACK_BOT_TOKEN: "xoxb-test" });
  const ok = await s.call("reply", { channel: SRC, thread_ts: ROOT, text: "verdict [benny:other]" });
  assert.equal(ok.error, false, ok.text);
  const posted = slack.calls.filter((c) => c.method === "chat.postMessage").at(-1).params;
  assert.equal(posted.thread_ts, ROOT);
  assert.equal(posted.reply_broadcast, "false");
  const roots = slack.channels[SRC].filter((m) => m.user === "UBENNY" && !m.thread_ts);
  assert.equal(roots.length, 0);
  s.close();
});

test("reply refuses a reply ts, a deleted parent, a missing parent, and other channels, posting nothing", async () => {
  const s = mcp({ BENNY_SLACK_BOT_TOKEN: "xoxb-test" });
  const before = slack.calls.filter((c) => c.method === "chat.postMessage").length;
  for (const [args, re] of [
    [{ channel: SRC, thread_ts: REPLY, text: "x" }, /parent check failed/],
    [{ channel: SRC, thread_ts: DELETED, text: "x" }, /parent check failed/],
    [{ channel: SRC, thread_ts: "1600000000.000001", text: "x" }, /thread_not_found/],
    [{ channel: "CELSEWHERE", thread_ts: ROOT, text: "x" }, /neither the source nor the operations channel/],
    [{ channel: OPS, thread_ts: ROOT, text: "x" }, /neither the source nor the operations channel/],
    [{ channel: SRC, text: "x" }, /bad thread_ts/],
    [{ channel: SRC, thread_ts: ROOT, text: "  " }, /text is empty/],
  ]) {
    const r = await s.call("reply", args);
    assert.equal(r.error, true, JSON.stringify(args));
    assert.match(r.text, re);
  }
  assert.equal(slack.calls.filter((c) => c.method === "chat.postMessage").length, before);
  s.close();
});

test("post_status needs an operations channel and posts only there", async () => {
  const none = mcp({ BENNY_SLACK_BOT_TOKEN: "xoxb-test" });
  assert.match((await none.call("post_status", { text: "Reproducing" })).text, /no operations channel/);
  none.close();
  const s = mcp({ BENNY_SLACK_BOT_TOKEN: "xoxb-test", BENNY_OPS_CHANNEL: OPS });
  const r = await s.call("post_status", { text: "🔎 Reproducing" });
  assert.equal(r.error, false, r.text);
  assert.equal(JSON.parse(r.text).channel, OPS);
  assert.equal((await s.call("edit_status", { ts: JSON.parse(r.text).ts, text: "✅ Reproduced" })).error, false);
  s.close();
});

test("read_thread reports root_ok and download_file stays in scope", async () => {
  const dir = mkdtempSync(join(tmpdir(), "benny-art-"));
  const s = mcp({ BENNY_SLACK_BOT_TOKEN: "xoxb-test", BENNY_ARTIFACT_DIR: dir });
  const t = JSON.parse((await s.call("read_thread", { channel: SRC, thread_ts: ROOT })).text);
  assert.equal(t.root_ok, true);
  assert.ok(t.permalink.includes(SRC));
  assert.equal(JSON.parse((await s.call("read_thread", { channel: SRC, thread_ts: REPLY })).text).root_ok, false);
  const f = JSON.parse((await s.call("download_file", { file_id: "F12345" })).text);
  assert.equal(readFileSync(f.path, "utf8"), "PNGDATA");
  assert.match((await s.call("download_file", { file_id: "F99999" })).text, /not shared in the source/);
  s.close();
});

test("the token file is read once, deleted, and a restarted server fails closed", async () => {
  const file = join(mkdtempSync(join(tmpdir(), "benny-tok-")), "benny-slack-token");
  writeFileSync(file, "xoxb-test\n");
  const s = mcp({ BENNY_SLACK_TOKEN_FILE: file });
  await s.rpc("tools/list", {});
  assert.ok(existsSync(file), "listing tools must not consume the token");
  assert.equal((await s.call("whoami", {})).error, false);
  assert.ok(!existsSync(file), "token file must be gone after the first call");
  assert.equal((await s.call("read_thread", { channel: SRC, thread_ts: ROOT })).error, false, "the token stays in memory");
  s.close();
  const again = mcp({ BENNY_SLACK_TOKEN_FILE: file });
  assert.match((await again.call("whoami", {})).text, /token file is gone/);
  again.close();
});

// ---- benny-poll ----

async function poll({ event, payload, args = [] } = {}) {
  let path;
  if (payload) {
    path = join(mkdtempSync(join(tmpdir(), "benny-ev-")), "event.json");
    writeFileSync(path, JSON.stringify(payload));
  }
  // Async: the fake Slack runs in this process, so a blocking spawn would starve it.
  const child = spawn("node", [join(SCRIPTS, "benny-poll.mjs"), ...args], {
    env: { PATH: process.env.PATH, BENNY_SLACK_API: slack.url, BENNY_SLACK_BOT_TOKEN: "xoxb-test", BENNY_SOURCE_CHANNEL: SRC, GITHUB_EVENT_NAME: event ?? "schedule", ...(path ? { GITHUB_EVENT_PATH: path } : {}) },
  });
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", (d) => (stdout += d));
  child.stderr.on("data", (d) => (stderr += d));
  return new Promise((resolve) =>
    child.on("close", (status) => {
      const line = stdout.split("\n").find((l) => l.startsWith("reports="));
      resolve({ status, reports: line ? JSON.parse(line.slice(8)) : null, stderr });
    }),
  );
}

test("the poller takes new top-level reports from people, claims them, and never takes one twice", async () => {
  const fresh = now();
  slack.channels[SRC].push(
    { ts: fresh, user: "UCAROL", text: "crash on save" },
    { ts: `${Number(fresh.split(".")[0]) + 1}.000100`, user: "UBENNY", bot_id: "BBENNY", text: "status" },
    { ts: `${Number(fresh.split(".")[0]) + 2}.000100`, subtype: "channel_join", user: "UDAVE", text: "joined" },
    { ts: `${Number(fresh.split(".")[0]) + 3}.000100`, user: "UERIN", thread_ts: fresh, text: "me too" },
  );
  const dry = await poll({ args: ["--dry-run"] });
  assert.deepEqual(dry.reports, [{ channel: SRC, ts: fresh, thread_ts: "" }]);
  const first = await poll();
  assert.deepEqual(first.reports, [{ channel: SRC, ts: fresh, thread_ts: "" }], first.stderr);
  assert.ok(slack.channels[SRC].find((m) => m.ts === fresh).reactions.some((r) => r.name === "eyes"));
  assert.deepEqual((await poll()).reports, []);
  assert.equal(slack.calls.filter((c) => c.method === "chat.postMessage" && !c.params.thread_ts && c.params.channel === SRC).length, 0);
});

test("dispatch runs check the channel and the root, and respect an existing claim", async () => {
  const wrong = await poll({ event: "workflow_dispatch", payload: { inputs: { channel: "CELSEWHERE", ts: ROOT } } });
  assert.equal(wrong.status, 1);
  assert.match(wrong.stderr, /not the configured source channel/);
  const reply = await poll({ event: "workflow_dispatch", payload: { inputs: { channel: SRC, ts: REPLY } } });
  assert.equal(reply.status, 1);
  const ok = await poll({ event: "repository_dispatch", payload: { client_payload: { channel: SRC, ts: ROOT } } });
  assert.deepEqual(ok.reports, [{ channel: SRC, ts: ROOT, thread_ts: "" }], ok.stderr);
  const dup = await poll({ event: "workflow_dispatch", payload: { inputs: { channel: SRC, ts: ROOT } } });
  assert.deepEqual(dup.reports, []);
  assert.match(dup.stderr, /already claimed/);
});

// ---- benny-guard ----

function guard(input) {
  const r = spawnSync("node", [join(SCRIPTS, "benny-guard.mjs")], { input: JSON.stringify(input), encoding: "utf8" });
  assert.equal(r.status, 0);
  return r.stdout ? JSON.parse(r.stdout).hookSpecificOutput.permissionDecision : "allow";
}

test("the guard keeps subagents out of Slack and everyone off other Slack routes", () => {
  assert.equal(guard({ tool_name: "mcp__benny-slack__reply", tool_input: { channel: SRC } }), "allow");
  assert.equal(guard({ tool_name: "mcp__benny-slack__reply", tool_input: {}, agent_id: "a1", agent_type: "pstack:reader" }), "deny");
  assert.equal(guard({ tool_name: "mcp__benny-slack__read_thread", tool_input: {}, agent_id: "a1" }), "deny");
  assert.equal(guard({ tool_name: "mcp__claude_ai_Slack__slack_send_message", tool_input: {} }), "deny");
  assert.equal(guard({ tool_name: "Bash", tool_input: { command: "curl -s https://slack.com/api/chat.postMessage" } }), "deny");
  assert.equal(guard({ tool_name: "Bash", tool_input: { command: "env | grep BENNY_SLACK" } }), "deny");
  assert.equal(guard({ tool_name: "Read", tool_input: { file_path: "/tmp/benny/benny-slack-token" } }), "deny");
  assert.equal(guard({ tool_name: "Bash", tool_input: { command: "gh pr merge 12 --squash" } }), "deny");
  assert.equal(guard({ tool_name: "Bash", tool_input: { command: "gh pr create --draft --title x" } }), "allow");
  assert.equal(guard({ tool_name: "Read", tool_input: { file_path: "src/app.ts" }, agent_id: "a1" }), "allow");
});
