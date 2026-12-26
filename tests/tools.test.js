import test from "node:test";
import assert from "node:assert/strict";
import { TOOLS, ToolInputError, isStuck, runTool } from "../src/tools.js";
import { data } from "./helpers.js";

const shipment = (createdAt, status = "pending") => ({ createdAt, status });

test("spec 7.1: שלוש שעות בדיוק לא תקוע, דקה יותר כן", () => {
  assert.equal(isStuck(shipment("2026-11-08T15:00:00"), data.now), false);
  assert.equal(isStuck(shipment("2026-11-08T14:59:00"), data.now), true);
});

test("משלוח שנמסר או נכשל לא תקוע, גם אם הוא ישן", () => {
  assert.equal(isStuck(shipment("2026-11-08T07:00:00", "delivered"), data.now), false);
  assert.equal(isStuck(shipment("2026-11-08T07:00:00", "failed"), data.now), false);
});

test("spec 7.2: פריט ששווה למינימום לא חסר", () => {
  const item = (sku, quantity) => ({ sku, name: sku, warehouseId: "north", quantity, minimum: 10 });
  const result = runTool("low_stock", {}, { ...data, inventory: [item("A", 10), item("B", 9)] });
  assert.deepEqual(result.items.map((i) => [i.sku, i.missing]), [["B", 1]]);
});

test("spec 7.3: קבלן או מחסן שלא קיים הוא שגיאה עם הרשימה", () => {
  assert.throws(() => runTool("find_shipments", { contractor: "פדקס" }, data), (e) => e instanceof ToolInputError && e.message.includes("דרור משלוחים"));
  assert.throws(() => runTool("low_stock", { warehouse: "אילת" }, data), /צפון/);
});

test("תקועים: 19, הוותיק ראשון, והסינונים מצטברים", () => {
  const all = runTool("find_shipments", { stuck_only: true }, data);
  assert.equal(all.total, 19);
  assert.equal(all.shipments[0].id, "SH-1000");
  const some = runTool("find_shipments", { stuck_only: true, contractor: "דרור", warehouse: "חיפה" }, data);
  assert.deepEqual(some.shipments.map((s) => s.id), ["SH-1016"]);
});

test("רשימה ארוכה נחתכת, והמספר הכולל נשאר נכון", () => {
  const result = runTool("find_shipments", {}, data);
  assert.deepEqual([result.total, result.shipments.length, result.truncated], [50, 30, true]);
});

test("סיכום קבלנים מסתכם לכל המשלוחים", () => {
  const { contractors } = runTool("contractor_summary", {}, data);
  const sum = (key) => contractors.reduce((n, c) => n + c[key], 0);
  assert.equal(sum("total"), 50);
  assert.equal(sum("delivered") + sum("failed") + sum("open"), 50);
  assert.equal(sum("stuck"), 19);
});

test("קלט לא תקין נדחה לפני ההרצה", () => {
  for (const [name, input] of [["drop_table", {}], ["find_shipments", { status: "lost" }], ["find_shipments", { stuck_only: "yes" }], ["low_stock", { constructor: "x" }], ["low_stock", null]])
    assert.throws(() => runTool(name, input, data), ToolInputError);
});

test("כל הכלים לקריאה בלבד: הרצה לא משנה את הנתונים", () => {
  const before = JSON.stringify(data);
  for (const tool of TOOLS) runTool(tool.name, {}, data);
  assert.equal(JSON.stringify(data), before);
});
