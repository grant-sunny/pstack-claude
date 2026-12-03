#!/usr/bin/env node
// benny-slack: the only Slack access a Benny run has, as a stdio MCP server.
//
// - reply: posts only as a thread reply under an existing, undeleted root in the source or operations channel.
// - post_status / edit_status: the one allowed root post, in the operations channel only.
// - read_thread, download_file, whoami: reads.
//
// Environment:
//   BENNY_SOURCE_CHANNEL   source channel ID (required)
//   BENNY_OPS_CHANNEL      operations channel ID (optional)
//   BENNY_SLACK_TOKEN_FILE file holding the bot token. Read on the first tool call, then deleted, so the token
//                          lives only in this process. A restarted server finds no file and fails closed.
//   BENNY_SLACK_BOT_TOKEN  the token itself, for local runs without a file
//   BENNY_ARTIFACT_DIR     where download_file writes (default: <tmp>/benny-artifacts)

import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { CHANNEL_ID, MESSAGE_TS, SlackError, isRoot, makeSlack } from "./slack-api.mjs";

const SOURCE = process.env.BENNY_SOURCE_CHANNEL ?? "";
const OPS = process.env.BENNY_OPS_CHANNEL ?? "";
const ARTIFACTS = process.env.BENNY_ARTIFACT_DIR || join(tmpdir(), "benny-artifacts");
const MAX_FILE_BYTES = 200 * 1024 * 1024;
const MAX_TEXT = 39_000;

class ToolError extends Error {}

let slack = null;
let token = null;
function api() {
  if (slack) return slack;
  const file = process.env.BENNY_SLACK_TOKEN_FILE;
  if (file) {
    try {
      token = readFileSync(file, "utf8").trim();
    } catch {
      throw new ToolError("the Slack token file is gone (already read by an earlier server process); Slack access is closed for this run");
    }
    rmSync(file, { force: true });
  } else {
    token = process.env.BENNY_SLACK_BOT_TOKEN?.trim() || null;
  }
  if (!token) throw new ToolError("no Slack token: set BENNY_SLACK_TOKEN_FILE or BENNY_SLACK_BOT_TOKEN");
  slack = makeSlack(token);
  return slack;
}

function allowedChannel(channel) {
  if (!CHANNEL_ID.test(SOURCE)) throw new ToolError("BENNY_SOURCE_CHANNEL is not set to a channel ID");
  if (!CHANNEL_ID.test(channel ?? "")) throw new ToolError(`bad channel ID: ${channel}`);
  if (channel !== SOURCE && channel !== OPS) throw new ToolError(`channel ${channel} is neither the source nor the operations channel`);
}
function requireTs(ts, name) {
  if (!MESSAGE_TS.test(ts ?? "")) throw new ToolError(`bad ${name}: ${ts}`);
}
function requireText(text) {
  if (typeof text !== "string" || !text.trim()) throw new ToolError("text is empty");
  if (text.length > MAX_TEXT) throw new ToolError(`text is longer than ${MAX_TEXT} characters`);
}
function requireOps() {
  if (!CHANNEL_ID.test(OPS)) throw new ToolError("no operations channel is configured; keep status in the run output");
}

const slim = (m) => ({
  ts: m.ts,
  thread_ts: m.thread_ts,
  user: m.user,
  bot_id: m.bot_id,
  subtype: m.subtype,
  text: m.text,
  files: (m.files ?? []).map((f) => ({ id: f.id, name: f.name, mimetype: f.mimetype, size: f.size })),
});

async function readRoot(channel, thread_ts) {
  const res = await api()("conversations.replies", { channel, ts: thread_ts, limit: 1, inclusive: true });
  return res.messages?.[0];
}

const tools = {
  read_thread: {
    description: "Read a thread by its channel and root ts. Returns root_ok (the root exists, is a root, and is not deleted), the root permalink, and every message.",
    schema: { channel: "Channel ID", thread_ts: "Root message ts" },
    async run({ channel, thread_ts }) {
      allowedChannel(channel);
      requireTs(thread_ts, "thread_ts");
      const messages = [];
      let cursor;
      do {
        const res = await api()("conversations.replies", { channel, ts: thread_ts, limit: 200, cursor });
        messages.push(...(res.messages ?? []));
        cursor = res.response_metadata?.next_cursor;
      } while (cursor && messages.length < 1000);
      let permalink = null;
      try {
        permalink = (await api()("chat.getPermalink", { channel, message_ts: thread_ts })).permalink;
      } catch {}
      return { channel, thread_ts, root_ok: isRoot(messages[0], thread_ts), permalink, messages: messages.map(slim) };
    },
  },
  reply: {
    description: "Reply inside an existing thread. Checks the root first and posts nothing if the root is missing, deleted, or not a root. Never posts at the channel root.",
    schema: { channel: "Channel ID", thread_ts: "Root message ts of the thread", text: "Message text (Slack mrkdwn)" },
    async run({ channel, thread_ts, text }) {
      allowedChannel(channel);
      requireTs(thread_ts, "thread_ts");
      requireText(text);
      const root = await readRoot(channel, thread_ts);
      if (!isRoot(root, thread_ts)) throw new ToolError(`parent check failed for ${channel}/${thread_ts}; nothing posted`);
      const res = await api()("chat.postMessage", {
        channel,
        thread_ts,
        text,
        reply_broadcast: false,
        unfurl_links: false,
        unfurl_media: false,
      });
      const posted = res.message ?? {};
      if (posted.thread_ts !== thread_ts || res.ts === thread_ts) {
        await api()("chat.delete", { channel, ts: res.ts }).catch(() => {});
        throw new ToolError(`Slack did not post ${res.ts} as a reply; it was deleted`);
      }
      return { channel, thread_ts, ts: res.ts };
    },
  },
  post_status: {
    description: "Create the one root status message in the operations channel. Fails when no operations channel is configured.",
    schema: { text: "Status text" },
    async run({ text }) {
      requireOps();
      requireText(text);
      const res = await api()("chat.postMessage", { channel: OPS, text, unfurl_links: false, unfurl_media: false });
      return { channel: OPS, ts: res.ts };
    },
  },
  edit_status: {
    description: "Edit a status message in the operations channel.",
    schema: { ts: "Status message ts", text: "New text" },
    async run({ ts, text }) {
      requireOps();
      requireTs(ts, "ts");
      requireText(text);
      await api()("chat.update", { channel: OPS, ts, text });
      return { channel: OPS, ts };
    },
  },
  download_file: {
    description: "Download a file shared in the source or operations channel. Returns its local path.",
    schema: { file_id: "Slack file ID (from read_thread)" },
    async run({ file_id }) {
      if (!/^F[A-Z0-9]{5,}$/.test(file_id ?? "")) throw new ToolError(`bad file_id: ${file_id}`);
      const { file } = await api()("files.info", { file: file_id });
      const shared = new Set([...(file.channels ?? []), ...(file.groups ?? []), ...Object.keys(file.shares?.public ?? {}), ...Object.keys(file.shares?.private ?? {})]);
      if (![SOURCE, OPS].some((c) => c && shared.has(c))) throw new ToolError(`file ${file_id} is not shared in the source or operations channel`);
      if (file.size > MAX_FILE_BYTES) throw new ToolError(`file ${file_id} is ${file.size} bytes, over the limit`);
      const url = file.url_private_download ?? file.url_private;
      if (!url) throw new ToolError(`file ${file_id} has no download URL`);
      const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(120_000) });
      if (!res.ok) throw new ToolError(`download failed: HTTP ${res.status}`);
      const bytes = Buffer.from(await res.arrayBuffer());
      if (/^text\/html/.test(res.headers.get("content-type") ?? "") && !/html/.test(file.mimetype ?? "")) throw new ToolError("download returned a login page; the bot token needs files:read");
      mkdirSync(ARTIFACTS, { recursive: true });
      const path = join(ARTIFACTS, `${file.id}-${String(file.name ?? "file").replace(/[^A-Za-z0-9._-]/g, "_")}`);
      writeFileSync(path, bytes);
      return { path, name: file.name, mimetype: file.mimetype, size: bytes.length };
    },
  },
  whoami: {
    description: "The bot's own Slack user ID and team, from auth.test.",
    schema: {},
    async run() {
      const r = await api()("auth.test");
      return { user_id: r.user_id, bot_id: r.bot_id, team: r.team, team_id: r.team_id };
    },
  },
};

const toolList = Object.entries(tools).map(([name, t]) => ({
  name,
  description: t.description,
  inputSchema: {
    type: "object",
    properties: Object.fromEntries(Object.entries(t.schema).map(([k, d]) => [k, { type: "string", description: d }])),
    required: Object.keys(t.schema),
    additionalProperties: false,
  },
}));

async function handle(msg) {
  switch (msg.method) {
    case "initialize":
      return {
        protocolVersion: msg.params?.protocolVersion ?? "2025-06-18",
        capabilities: { tools: {} },
        serverInfo: { name: "benny-slack", version: "1.0.0" },
      };
    case "ping":
      return {};
    case "tools/list":
      return { tools: toolList };
    case "tools/call": {
      const tool = tools[msg.params?.name];
      if (!tool) return { content: [{ type: "text", text: `unknown tool: ${msg.params?.name}` }], isError: true };
      try {
        const out = await tool.run(msg.params.arguments ?? {});
        return { content: [{ type: "text", text: JSON.stringify(out, null, 2) }] };
      } catch (e) {
        const text = e instanceof ToolError || e instanceof SlackError ? e.message : `error: ${e.message}`;
        return { content: [{ type: "text", text }], isError: true };
      }
    }
    default:
      throw Object.assign(new Error(`method not found: ${msg.method}`), { code: -32601 });
  }
}

const send = (obj) => process.stdout.write(`${JSON.stringify(obj)}\n`);
createInterface({ input: process.stdin }).on("line", async (line) => {
  if (!line.trim()) return;
  let msg;
  try {
    msg = JSON.parse(line);
  } catch {
    return send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "parse error" } });
  }
  if (msg.id === undefined) return; // notification
  try {
    send({ jsonrpc: "2.0", id: msg.id, result: await handle(msg) });
  } catch (e) {
    send({ jsonrpc: "2.0", id: msg.id, error: { code: e.code ?? -32603, message: e.message } });
  }
});
