import { readFileSync } from "node:fs";

/** נתוני הדמה. now קבוע (DEMO_NOW), או שעון השרת כשהוא ריק. */
export function loadData(demoNow) {
  const data = JSON.parse(readFileSync(new URL("../data/mock-data.json", import.meta.url), "utf8"));
  const now = demoNow || new Date().toLocaleString("sv-SE", { timeZone: "Asia/Jerusalem" }).replace(" ", "T");
  if (Number.isNaN(Date.parse(now))) throw new Error("DEMO_NOW אינו תאריך תקין");
  return { ...data, now };
}
