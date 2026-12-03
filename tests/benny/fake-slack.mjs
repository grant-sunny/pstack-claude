// A fake Slack Web API for Benny tests. Holds channels of messages and records every call.
import { createServer } from "node:http";

export async function startFakeSlack({ botUser = "UBENNY", channels = {}, files = {} } = {}) {
  const calls = [];
  let seq = 1_700_000_100;
  const nextTs = () => `${seq++}.000100`;
  const all = (ch) => channels[ch] ?? (channels[ch] = []);
  const find = (ch, ts) => all(ch).find((m) => m.ts === ts);
  const server = createServer(async (req, res) => {
    let body = "";
    for await (const c of req) body += c;
    const method = req.url.replace(/^\/+/, "");
    const p = Object.fromEntries(new URLSearchParams(body));
    calls.push({ method, params: p, auth: req.headers.authorization });
    const send = (obj) => {
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify(obj));
    };
    if (method.startsWith("files/")) {
      res.setHeader("content-type", "image/png");
      return res.end(Buffer.from("PNGDATA"));
    }
    if (req.headers.authorization !== "Bearer xoxb-test") return send({ ok: false, error: "invalid_auth" });
    switch (method) {
      case "auth.test":
        return send({ ok: true, user_id: botUser, bot_id: "BBENNY", team: "Test", team_id: "T1" });
      case "conversations.replies": {
        const root = find(p.channel, p.ts);
        if (!root) return send({ ok: false, error: "thread_not_found" });
        const rootTs = root.thread_ts ?? root.ts;
        const thread = all(p.channel).filter((m) => m.ts === rootTs || m.thread_ts === rootTs);
        return send({ ok: true, messages: p.limit === "1" ? thread.slice(0, 1) : thread });
      }
      case "conversations.history": {
        let msgs = all(p.channel).filter((m) => !m.thread_ts || m.thread_ts === m.ts);
        if (p.oldest) msgs = msgs.filter((m) => Number(m.ts) >= Number(p.oldest));
        if (p.latest) msgs = msgs.filter((m) => Number(m.ts) <= Number(p.latest));
        return send({ ok: true, messages: msgs.sort((a, b) => Number(b.ts) - Number(a.ts)).slice(0, Number(p.limit ?? 100)) });
      }
      case "chat.getPermalink":
        return send({ ok: true, permalink: `https://test.slack.com/archives/${p.channel}/p${p.message_ts.replace(".", "")}` });
      case "chat.postMessage": {
        const m = { ts: nextTs(), user: botUser, bot_id: "BBENNY", text: p.text };
        if (p.thread_ts) m.thread_ts = p.thread_ts;
        all(p.channel).push(m);
        return send({ ok: true, channel: p.channel, ts: m.ts, message: m });
      }
      case "chat.update":
        return send({ ok: true, channel: p.channel, ts: p.ts });
      case "chat.delete":
        channels[p.channel] = all(p.channel).filter((m) => m.ts !== p.ts);
        return send({ ok: true });
      case "reactions.add": {
        const m = find(p.channel, p.timestamp);
        if (!m) return send({ ok: false, error: "message_not_found" });
        m.reactions ??= [];
        let r = m.reactions.find((x) => x.name === p.name);
        if (!r) m.reactions.push((r = { name: p.name, users: [], count: 0 }));
        if (r.users.includes(botUser)) return send({ ok: false, error: "already_reacted" });
        r.users.push(botUser);
        r.count++;
        return send({ ok: true });
      }
      case "files.info": {
        const f = files[p.file];
        return f ? send({ ok: true, file: { ...f, url_private_download: `${server.url}/files/${p.file}` } }) : send({ ok: false, error: "file_not_found" });
      }
      default:
        return send({ ok: false, error: "unknown_method" });
    }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  server.url = `http://127.0.0.1:${server.address().port}`;
  return { url: server.url, calls, channels, close: () => new Promise((r) => server.close(r)) };
}
