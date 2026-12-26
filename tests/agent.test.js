import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import Anthropic from "@anthropic-ai/sdk";
import { answer, recentHistory } from "../src/agent.js";
import { DailyBudget } from "../src/limits.js";
import { data, fakeClient, text, toolUse } from "./helpers.js";

const ask = (client, extra = {}) => answer({ client, data, budget: new DailyBudget(3), question: "מה תקוע?", ...extra });

test("כלי ואז תשובה: התוצאה חוזרת למודל והעלות נרשמת", async () => {
  const client = fakeClient(toolUse("find_shipments", { stuck_only: true }), text("19 תקועים"));
  const budget = new DailyBudget(3);
  const result = await ask(client, { budget });
  assert.equal(result.text, "19 תקועים");
  assert.deepEqual(result.toolCalls, [{ name: "find_shipments", input: { stuck_only: true } }]);
  const reply = client.requests[1].messages.at(-1).content[0];
  assert.equal(reply.tool_use_id, "tu_find_shipments");
  assert.equal(JSON.parse(reply.content).total, 19);
  assert.ok(Math.abs(budget.spent - 0.012) < 1e-9);
});

test("קלט שגוי של המודל חוזר אליו כשגיאה, והשיחה ממשיכה", async () => {
  const client = fakeClient(toolUse("low_stock", { warehouse: "אילת" }), text("אין מחסן כזה"));
  await ask(client);
  assert.equal(client.requests[1].messages.at(-1).content[0].is_error, true);
});

test("spec 7.5: בתקרה היומית המודל לא נקרא", async () => {
  const client = fakeClient(text("לא אמור לקרות"));
  const budget = new DailyBudget(3);
  budget.add(3);
  await assert.rejects(ask(client, { budget }), { code: "daily_cap" });
  assert.equal(client.requests.length, 0);
});

test("spec 7.6: נעצר אחרי חמש קריאות", async () => {
  const client = fakeClient(...Array.from({ length: 9 }, () => toolUse("low_stock")));
  await assert.rejects(ask(client), { code: "too_many_steps" });
  assert.equal(client.requests.length, 5);
});

test("תשובה שנקטעה או סירוב לא מריצים כלים", async () => {
  await assert.rejects(ask(fakeClient({ ...toolUse("low_stock"), stop_reason: "max_tokens" })), { code: "stopped_early" });
  await assert.rejects(ask(fakeClient({ stop_reason: "refusal", content: [] })), { code: "refusal" });
});

test("היסטוריה: עד 10 הודעות, ומתחילה בעובד", () => {
  const messages = Array.from({ length: 13 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: String(i) }));
  const recent = recentHistory(messages);
  assert.equal(recent[0].role, "user");
  assert.ok(recent.length <= 10);
  assert.equal(recent.at(-1).content, "12");
});

test("ה-SDK האמיתי מול שרת מדומה: מבנה הבקשה וההזרמה", async () => {
  let sent;
  const server = createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    sent = { url: req.url, beta: req.headers["anthropic-beta"], body: JSON.parse(raw) };
    res.writeHead(200, { "content-type": "text/event-stream" });
    const events = [
      { type: "message_start", message: { id: "m", type: "message", role: "assistant", model: "claude-opus-5-6", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 1 } } },
      { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
      { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "שלום " } },
      { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "לך" } },
      { type: "content_block_stop", index: 0 },
      { type: "message_delta", delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 5 } },
      { type: "message_stop" },
    ];
    for (const e of events) res.write(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`);
    res.end();
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  try {
    const client = new Anthropic({ apiKey: "test", baseURL: `http://127.0.0.1:${server.address().port}`, maxRetries: 0 });
    const chunks = [];
    const result = await ask(client, { onEvent: (e) => chunks.push(e.text) });
    assert.equal(result.text, "שלום לך");
    assert.deepEqual(chunks, ["שלום ", "לך"]);
    assert.deepEqual([result.usage.input_tokens, result.usage.output_tokens], [10, 5]);
    assert.match(sent.url, /^\/v1\/messages/);
    assert.match(sent.beta, /server-side-fallback-2026-07-01/);
    assert.equal(sent.body.stream, true);
    assert.equal(sent.body.tools.length, 3);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
