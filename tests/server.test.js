import test from "node:test";
import assert from "node:assert/strict";
import { DailyBudget, HourlyLimit } from "../src/limits.js";
import { createApp } from "../src/server.js";
import { data, fakeClient, text, toolUse } from "./helpers.js";

const DANA = "dana-code-123";
const YOSSI = "yossi-code-123";

async function start(t, client, options = {}) {
  const app = createApp({ client, data, budget: new DailyBudget(3), users: new Map([[DANA, "dana"], [YOSSI, "yossi"]]), log() {}, ...options });
  await new Promise((r) => app.listen(0, "127.0.0.1", r));
  t.after(() => { app.closeAllConnections(); app.close(); });
  const base = `http://127.0.0.1:${app.address().port}`;
  const call = (path, code, body) =>
    fetch(base + path, { method: body ? "POST" : "GET", headers: code ? { authorization: "Bearer " + code } : {}, body: body && JSON.stringify(body) });
  const chat = async (code, body) => {
    const res = await call("/chat", code, body);
    const raw = await res.text();
    return { status: res.status, events: res.ok ? raw.trim().split("\n").map((l) => JSON.parse(l)) : [] };
  };
  return { call, chat };
}

test("spec 7.7: בלי קוד תקין 401, והמודל לא נקרא", async (t) => {
  const client = fakeClient(text("x"));
  const { call } = await start(t, client);
  for (const code of [null, "wrong", ""]) assert.equal((await call("/chat", code, { message: "היי" })).status, 401);
  assert.equal((await call("/chats", null)).status, 401);
  assert.equal(client.requests.length, 0);
});

test("spec 7.9: התשובה מוזרמת ונשמרת פעם אחת, בלי ההקדמה לכלי", async (t) => {
  const { chat, call } = await start(t, fakeClient(toolUse("low_stock", {}, "אבדוק"), text("חסרים ארבעה פריטים")));
  const { events } = await chat(DANA, { message: "מה חסר?" });
  assert.ok(events.filter((e) => e.type === "text").length > 1);
  assert.ok(events.some((e) => e.type === "tool"));
  const done = events.at(-1);
  assert.equal(done.type, "done");
  const saved = await (await call("/chats/" + done.chatId, DANA)).json();
  assert.deepEqual(saved.messages, [{ role: "user", content: "מה חסר?" }, { role: "assistant", content: "חסרים ארבעה פריטים" }]);
});

test("הודעה שנייה באותה שיחה שולחת את ההיסטוריה", async (t) => {
  const client = fakeClient(text("אחת"), text("שתיים"));
  const { chat } = await start(t, client);
  const { chatId } = (await chat(DANA, { message: "א" })).events.at(-1);
  assert.equal((await chat(DANA, { message: "ב", chatId })).events.at(-1).chatId, chatId);
  assert.deepEqual(client.requests[1].messages.map((m) => m.content), ["א", "אחת", "ב"]);
});

test("spec 7.8: עובד לא רואה ולא ממשיך שיחה של אחר", async (t) => {
  const client = fakeClient(text("סוד"));
  const { chat, call } = await start(t, client);
  const { chatId } = (await chat(DANA, { message: "א" })).events.at(-1);
  assert.equal((await call("/chats/" + chatId, YOSSI)).status, 404);
  assert.equal((await chat(YOSSI, { message: "ב", chatId })).status, 404);
  assert.deepEqual((await (await call("/chats", YOSSI)).json()).chats, []);
  assert.equal(client.requests.length, 1);
});

test("spec 7.10: תקלה באמצע לא משאירה חצי שיחה ולא חושפת פרטים", async (t) => {
  const { chat, call } = await start(t, fakeClient(toolUse("low_stock"), new Error("secret detail")));
  const { events } = await chat(DANA, { message: "מה חסר?" });
  assert.equal(events.at(-1).type, "error");
  assert.ok(!JSON.stringify(events).includes("secret detail"));
  assert.deepEqual((await (await call("/chats", DANA)).json()).chats, []);
});

test("הודעה ריקה, ארוכה או לא JSON נדחית; מעל המכסה 429", async (t) => {
  const { call } = await start(t, fakeClient(text("א")), { hourly: new HourlyLimit(1) });
  for (const body of [{ message: " " }, { message: "א".repeat(1001) }, { message: 5 }, { message: "א".repeat(20_000) }])
    assert.equal((await call("/chat", DANA, body)).status, 400);
  assert.equal((await call("/chat", DANA, { message: "א" })).status, 200);
  assert.equal((await call("/chat", DANA, { message: "א" })).status, 429);
});
