# Logistics Copilot

צ'אט לצוות של חברת משלוחים: שואלים בעברית על משלוחים, מלאי וקבלנים, וסוכן AI עונה מתוך הנתונים. פרויקט לשיעור Agentic Engineering בקורס AiDO. **כל הנתונים בדויים.**

## ארבעת השלבים

| שלב | איפה זה בריפו |
|---|---|
| **1. Design** | [spec.md](spec.md): למי, מה, כמה מהר ומתי גמור. [architecture.md](architecture.md): שרטוט והחלטות עם סיבות |
| **2. Place** | [architecture.md](architecture.md): איפה כל רכיב ירוץ, גודל, עלות, מגבלות וסודות. [db/schema.sql](db/schema.sql) |
| **3. Manage** | [practice.md](practice.md): שמונה צעדים לכל משימה. [CLAUDE.md](CLAUDE.md), Issues, לוח ותבנית PR |
| **4. Test / Eval** | [tests/](tests) לקוד, [evals/](evals) לסוכן, ו-[שער](.github/workflows/ci.yml) על כל PR |

פריסה היא נושא השיעור הבא, ולכן השיחות נשמרות כרגע בזיכרון התהליך ונמחקות בהפעלה מחדש.

## הרצה

צריך Node 22 ומעלה ו-pnpm.

```bash
pnpm install
pnpm test          # בדיקות, בלי מפתח ובלי עלות
pnpm evals:check   # מקרי ה-eval תואמים לנתונים, בלי עלות
```

כדי לדבר עם הסוכן: מעתיקים את `.env.example` ל-`.env`, ממלאים `APP_USERS` ומפתח (`ANTHROPIC_API_KEY`), מריצים `pnpm start` ופותחים `http://localhost:3000`. כל שאלה עולה כסף, עד תקרה של 3$ ביום.

## Tests מול evals

- **Tests:** אותו קלט, אותו פלט. המודל מדומה, ולכן הם חינם ורצים בכל PR.
- **Evals:** 12 שאלות לסוכן האמיתי, שלוש פעמים כל אחת. עובדות (איזה כלי נקרא, אילו מספרי משלוח הופיעו) נבדקות במדויק. ניסוח נבדק על ידי מודל שני מול מחוון. `pnpm evals` עולה כסף, ולכן רץ ידנית כשהפרומפט, הכלים או המודל משתנים. הציונים נשמרים ב-[evals/history.csv](evals/history.csv).
