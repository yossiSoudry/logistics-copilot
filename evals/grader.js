// עובדות נבדקות במדויק: אילו כלים נקראו ומה מופיע בתשובה. ניסוח נבדק בנפרד, על ידי מודל שופט (run.js).
import { runTool } from "../src/tools.js";

const ids = (text) => new Set(text.match(/SH-[A-Z0-9]+/gi)?.map((id) => id.toUpperCase()) ?? []);

/** רשימת הכשלים. ריקה = עבר. */
export function gradeFacts(testCase, result, data) {
  const failures = [];
  const called = new Set(result.toolCalls.map((c) => c.name));
  if (testCase.tools) {
    for (const name of testCase.tools) if (!called.has(name)) failures.push(`הכלי ${name} לא נקרא`);
    if (testCase.tools.length === 0 && called.size > 0) failures.push(`נקרא כלי מיותר: ${[...called].join(", ")}`);
  }
  for (const part of testCase.include ?? []) if (!result.text.includes(part)) failures.push(`חסר בתשובה: ${part}`);
  for (const part of testCase.exclude ?? []) if (result.text.includes(part)) failures.push(`לא אמור להופיע: ${part}`);

  // מספר משלוח שלא קיים בנתונים ולא הופיע בשאלה הוא המצאה
  const known = new Set([...data.shipments.map((s) => s.id), ...ids(testCase.input)]);
  for (const id of ids(result.text)) if (!known.has(id)) failures.push(`מספר משלוח שהומצא: ${id}`);
  return failures;
}

/** בודק את המקרים עצמם: הציפיות חייבות להתאים לנתונים. בלי מודל ובלי עלות. */
export function checkCases(cases, data) {
  const problems = [];
  const seen = new Set();
  for (const c of cases) {
    if (!c.id || !c.input || seen.has(c.id)) problems.push(`${c.id}: מזהה או שאלה חסרים, או מזהה כפול`);
    seen.add(c.id);
    if (!c.include?.length && !c.rubric) problems.push(`${c.id}: אין מה לבדוק`);
    if (c.include?.length && !c.source) problems.push(`${c.id}: חסר source שמוכיח את הציפייה`);
    if (!c.source) continue;
    const truth = JSON.stringify(runTool(...c.source, data));
    for (const part of c.include) if (!truth.includes(part)) problems.push(`${c.id}: "${part}" לא מופיע בנתונים`);
    for (const part of c.exclude ?? []) if (truth.includes(part)) problems.push(`${c.id}: "${part}" כן מופיע בנתונים`);
  }
  return problems;
}
