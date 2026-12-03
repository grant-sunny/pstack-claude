// Minimal Slack Web API client for Benny. No dependencies.
// BENNY_SLACK_API overrides the base URL (tests point it at a fake server).

export class SlackError extends Error {
  constructor(method, code, retryAfter) {
    super(`${method}: ${code}${retryAfter ? ` (retry after ${retryAfter}s)` : ""}`);
    this.method = method;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

export const SLACK_API = (process.env.BENNY_SLACK_API || "https://slack.com/api").replace(/\/$/, "");

// Every method is called as a form POST, which Slack accepts for read and write methods alike.
export function makeSlack(token) {
  return async function call(method, params = {}) {
    const body = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") body.set(k, String(v));
    const res = await fetch(`${SLACK_API}/${method}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/x-www-form-urlencoded" },
      body,
      signal: AbortSignal.timeout(20_000),
    });
    if (res.status === 429) throw new SlackError(method, "ratelimited", res.headers.get("retry-after"));
    const json = await res.json().catch(() => ({ ok: false, error: `http_${res.status}` }));
    if (!json.ok) throw new SlackError(method, json.error ?? `http_${res.status}`);
    return json;
  };
}

export const CHANNEL_ID = /^[CG][A-Z0-9]{5,}$/;
export const MESSAGE_TS = /^\d{9,11}\.\d{6}$/;

// A thread root: the message itself, not a reply, and not a deleted parent.
export function isRoot(message, ts) {
  return Boolean(message) && message.ts === ts && (!message.thread_ts || message.thread_ts === message.ts) && message.subtype !== "tombstone";
}
