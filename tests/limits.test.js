import test from "node:test";
import assert from "node:assert/strict";
import { costUsd, parseUsers } from "../src/config.js";
import { DailyBudget, HourlyLimit } from "../src/limits.js";

test("spec 7.4: ההודעה ה-31 בשעה נדחית, לכל עובד בנפרד, ונפתחת אחרי שעה", () => {
  let now = 0;
  const limit = new HourlyLimit(30, () => now);
  for (let i = 0; i < 30; i++) assert.equal(limit.take("dana"), true);
  assert.equal(limit.take("dana"), false);
  assert.equal(limit.take("yossi"), true);
  now = 3_600_000;
  assert.equal(limit.take("dana"), true);
});

test("התקרה היומית נצברת ומתאפסת ביום הבא", () => {
  let now = Date.parse("2026-12-26T10:00:00Z");
  const budget = new DailyBudget(3, () => now);
  budget.add(2.99);
  assert.equal(budget.exhausted, false);
  budget.add(0.01);
  assert.equal(budget.exhausted, true);
  now += 86_400_000;
  assert.equal(budget.exhausted, false);
});

test("תקרה לא תקינה נכשלת בהפעלה ולא מבטלת את ההגנה", () => {
  for (const cap of [0, -1, NaN]) assert.throws(() => new DailyBudget(cap));
});

test("עלות: לפי המחירון, ומודל לא מוכר לפי היקר ביותר", () => {
  const usage = { input_tokens: 1_000_000, output_tokens: 1_000_000 };
  assert.equal(costUsd("claude-opus-5-6", usage), 24);
  assert.equal(costUsd("unknown", usage), 30);
});

test("עובדים: קוד קצר, כפול או רשימה ריקה נדחים", () => {
  assert.equal(parseUsers("dana:abcdefghijkl, yossi:mnopqrstuvwx").get("mnopqrstuvwx"), "yossi");
  for (const raw of ["", undefined, "dana", "dana:short", "a:abcdefghijkl,b:abcdefghijkl"]) assert.throws(() => parseUsers(raw));
});
