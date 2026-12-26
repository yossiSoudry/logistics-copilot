// כל המספרים במקום אחד. המקור: spec.md סעיף 6.
export const LIMITS = {
  messagesPerHour: 30,
  messageChars: 1000,
  historyMessages: 10,
  modelCallsPerQuestion: 5,
  dailyUsd: 3,
};

export const MODEL = "claude-opus-5-6";
export const EFFORT = "low";
export const MAX_TOKENS = 8000;

// דולר למיליון טוקנים. מודל שלא ברשימה מחויב לפי היקר ביותר, כדי לא לעבור את התקרה.
const PRICES = {
  "claude-opus-5-6": { input: 4, output: 20 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5 },
};
const HIGHEST = { input: 5, output: 25 };

/** עלות משוערת של קריאה אחת. לא משתמשים במטמון, אז כל הקלט במחיר מלא. */
export function costUsd(model, usage) {
  const price = PRICES[model] ?? HIGHEST;
  const input =
    (usage.input_tokens ?? 0) +
    (usage.cache_creation_input_tokens ?? 0) +
    (usage.cache_read_input_tokens ?? 0);
  return (input * price.input + (usage.output_tokens ?? 0) * price.output) / 1_000_000;
}

/** "dana:code1,yossi:code2" -> Map(code -> name). נכשל בהפעלה ולא בשקט. */
export function parseUsers(raw) {
  const users = new Map();
  for (const pair of (raw ?? "").split(",").map((p) => p.trim()).filter(Boolean)) {
    const at = pair.indexOf(":");
    const name = pair.slice(0, at).trim();
    const code = pair.slice(at + 1).trim();
    if (at < 1 || code.length < 12) throw new Error("APP_USERS: כל עובד הוא שם:קוד, והקוד באורך 12 תווים לפחות");
    if (users.has(code)) throw new Error("APP_USERS: אותו קוד מופיע פעמיים");
    users.set(code, name);
  }
  if (users.size === 0) throw new Error("APP_USERS ריק. ראו .env.example");
  return users;
}
