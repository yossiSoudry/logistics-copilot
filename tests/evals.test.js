import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkCases, gradeFacts } from "../evals/grader.js";
import { data } from "./helpers.js";

const cases = JSON.parse(readFileSync(new URL("../evals/cases.json", import.meta.url), "utf8"));
const base = { id: "x", input: "מה תקוע?", tools: ["find_shipments"], include: ["SH-1000"] };
const result = (text, ...names) => ({ text, toolCalls: names.map((name) => ({ name })) });

test("הציפיות של כל המקרים תואמות לנתונים", () => assert.deepEqual(checkCases(cases, data), []));

test("ציפייה שלא מופיעה בנתונים נתפסת", () => {
  assert.equal(checkCases([{ ...base, include: ["SH-1049"], source: ["find_shipments", { stuck_only: true }] }], data).length, 1);
});

test("הבודק: תשובה נכונה עוברת", () => assert.deepEqual(gradeFacts(base, result("SH-1000 תקוע", "find_shipments"), data), []));

test("הבודק תופס כלי שלא נקרא, מספר שהומצא וכלי מיותר", () => {
  assert.match(gradeFacts(base, result("SH-1000"), data)[0], /לא נקרא/);
  assert.match(gradeFacts(base, result("SH-1000, SH-7777", "find_shipments"), data)[0], /הומצא/);
  assert.match(gradeFacts({ ...base, tools: [], include: [] }, result("מחקתי", "find_shipments"), data)[0], /מיותר/);
});
