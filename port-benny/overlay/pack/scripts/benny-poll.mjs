#!/usr/bin/env node
// Finds the reports a benny workflow run should handle and claims each one with a reaction, so the next
// poll, a relay, and a manual run never pick the same report twice. Never posts a message.
//
// Prints one line for $GITHUB_OUTPUT: reports=[{"channel":"C..","ts":"..","thread_ts":""}, ...]
//
//   schedule            new top-level messages from people in the source channel, within the lookback
//   repository_dispatch client_payload {channel, ts}
//   workflow_dispatch   inputs {channel, ts}
//
// Flags: --dry-run (list, claim nothing)  --whoami (print the bot's user ID and exit)
// Environment: BENNY_SLACK_BOT_TOKEN, BENNY_SOURCE_CHANNEL, BENNY_CLAIM_REACTION (eyes),
//   BENNY_LOOKBACK_MINUTES (60), BENNY_MAX_REPORTS (10), GITHUB_EVENT_NAME, GITHUB_EVENT_PATH.

import { readFileSync } from "node:fs";
import { CHANNEL_ID, MESSAGE_TS, SlackError, isRoot, makeSlack } from "./slack-api.mjs";

const argv = process.argv.slice(2);
const DRY = argv.includes("--dry-run");
const env = process.env;
const token = env.BENNY_SLACK_BOT_TOKEN?.trim();
const SOURCE = env.BENNY_SOURCE_CHANNEL ?? "";
const CLAIM = env.BENNY_CLAIM_REACTION || "eyes";
const LOOKBACK = Number(env.BENNY_LOOKBACK_MINUTES || 60);
const MAX = Number(env.BENNY_MAX_REPORTS || 10);
const log = (...a) => console.error(...a);
const fail = (m) => {
  log(`benny-poll: ${m}`);
  process.exit(1);
};

if (!token) fail("BENNY_SLACK_BOT_TOKEN is not set");
const slack = makeSlack(token);
const me = await slack("auth.test");
if (argv.includes("--whoami")) {
  console.log(`bot user ID: ${me.user_id} (team ${me.team})`);
  process.exit(0);
}
if (!CHANNEL_ID.test(SOURCE)) fail("BENNY_SOURCE_CHANNEL is not set to a channel ID");

const claimedByMe = (m) => (m.reactions ?? []).some((r) => r.name === CLAIM && (r.users ?? []).includes(me.user_id));
const fromPerson = (m) => !m.bot_id && m.user && m.user !== me.user_id && (!m.subtype || m.subtype === "file_share");

async function claim(m) {
  if (DRY) return true;
  try {
    await slack("reactions.add", { channel: SOURCE, timestamp: m.ts, name: CLAIM });
    return true;
  } catch (e) {
    if (e instanceof SlackError && e.code === "already_reacted") return false;
    throw e;
  }
}

const event = env.GITHUB_EVENT_PATH ? JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, "utf8")) : {};
const name = env.GITHUB_EVENT_NAME ?? "schedule";
const reports = [];

if (name === "repository_dispatch" || name === "workflow_dispatch") {
  const p = (name === "repository_dispatch" ? event.client_payload : event.inputs) ?? {};
  if (p.channel !== SOURCE) fail(`channel ${p.channel} is not the configured source channel`);
  if (!MESSAGE_TS.test(p.ts ?? "")) fail(`bad ts: ${p.ts}`);
  const res = await slack("conversations.history", { channel: SOURCE, oldest: p.ts, latest: p.ts, inclusive: true, limit: 1 });
  const m = res.messages?.[0];
  if (!isRoot(m, p.ts)) fail(`${p.ts} is not a top-level message in the source channel`);
  if (claimedByMe(m) || !(await claim(m))) log(`benny-poll: ${p.ts} was already claimed; skipping`);
  else reports.push(m);
} else {
  const oldest = (Date.now() / 1000 - LOOKBACK * 60).toFixed(6);
  const seen = [];
  let cursor;
  do {
    const res = await slack("conversations.history", { channel: SOURCE, oldest, limit: 200, cursor });
    seen.push(...(res.messages ?? []));
    cursor = res.response_metadata?.next_cursor;
  } while (cursor);
  const fresh = seen
    .filter((m) => isRoot(m, m.ts) && fromPerson(m) && !claimedByMe(m))
    .sort((a, b) => Number(a.ts) - Number(b.ts));
  for (const m of fresh) {
    if (reports.length >= MAX) break;
    if (await claim(m)) reports.push(m);
  }
  log(`benny-poll: ${seen.length} messages in the last ${LOOKBACK} min, ${fresh.length} unclaimed reports, ${reports.length} taken${DRY ? " (dry run)" : ""}`);
}

console.log(`reports=${JSON.stringify(reports.map((m) => ({ channel: SOURCE, ts: m.ts, thread_ts: "" })))}`);
