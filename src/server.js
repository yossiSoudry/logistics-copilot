import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import Anthropic from "@anthropic-ai/sdk";
import { StopError, answer } from "./agent.js";
import { LIMITS, parseUsers } from "./config.js";
import { loadData } from "./data.js";
import { DailyBudget, HourlyLimit } from "./limits.js";
import { MemoryStore } from "./store.js";

const page = readFileSync(new URL("../public/index.html", import.meta.url));
const MAX_BODY = 10_000;
const hash = (text) => createHash("sha256").update(text).digest("hex");

const send = (res, status, body) => {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
};

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) return null;
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return null;
  }
}

function userMessage(error) {
  if (error instanceof StopError) return error.message;
  if (error instanceof Anthropic.RateLimitError) return "יש עומס כרגע. נסו שוב בעוד דקה.";
  if (error instanceof Anthropic.AuthenticationError) return "המערכת לא מחוברת למודל. פנו למנהל המערכת.";
  return "משהו השתבש. נסו שוב.";
}

/** כל התלויות מגיעות מבחוץ, כדי שהבדיקות ירוצו בלי רשת ובלי עלות. */
export function createApp({ client, data, users, budget, store = new MemoryStore(), hourly = new HourlyLimit(LIMITS.messagesPerHour), log = console.error }) {
  // משווים גיבובים, כך שזמן החיפוש לא מגלה כמה תווים של הקוד נכונים
  const byHash = new Map([...users].map(([code, name]) => [hash(code), name]));

  return createServer(async (req, res) => {
    try {
      const { pathname } = new URL(req.url, "http://localhost");
      if (req.method === "GET" && pathname === "/") {
        res.writeHead(200, {
          "content-type": "text/html; charset=utf-8",
          "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'",
        });
        return res.end(page);
      }

      const user = byHash.get(hash((req.headers.authorization ?? "").replace(/^Bearer /, "")));
      if (!user) return send(res, 401, { error: "קוד הכניסה שגוי." });

      if (req.method === "GET" && pathname === "/chats") return send(res, 200, { user, chats: store.list(user) });
      if (req.method === "GET" && pathname.startsWith("/chats/")) {
        const chat = store.get(user, pathname.slice("/chats/".length));
        return chat ? send(res, 200, { id: chat.id, messages: chat.messages }) : send(res, 404, { error: "השיחה לא נמצאה." });
      }
      if (req.method !== "POST" || pathname !== "/chat") return send(res, 404, { error: "לא נמצא." });

      const body = await readJson(req);
      const question = typeof body?.message === "string" ? body.message.trim() : "";
      if (!question || question.length > LIMITS.messageChars) return send(res, 400, { error: `הודעה באורך 1 עד ${LIMITS.messageChars} תווים.` });
      const chat = body.chatId ? store.get(user, body.chatId) : null;
      if (body.chatId && !chat) return send(res, 404, { error: "השיחה לא נמצאה." });
      if (!hourly.take(user)) return send(res, 429, { error: `עד ${LIMITS.messagesPerHour} הודעות בשעה. נסו שוב מאוחר יותר.` });

      const abort = new AbortController();
      res.on("close", () => abort.abort());
      res.writeHead(200, { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" });
      const emit = (event) => res.write(JSON.stringify(event) + "\n");
      try {
        const result = await answer({ client, data, budget, history: chat?.messages, question, onEvent: emit, signal: abort.signal });
        const chatId = store.saveTurn(user, chat?.id, question, result.text);
        emit({ type: "done", chatId, text: result.text });
      } catch (error) {
        if (!abort.signal.aborted) {
          // בלי תוכן השאלה ובלי סודות: רק סוג התקלה
          log("chat failed:", error.code ?? error.status ?? "", error.name);
          emit({ type: "error", error: userMessage(error) });
        }
      }
      res.end();
    } catch (error) {
      log("request failed:", error.name);
      if (!res.headersSent) send(res, 500, { error: "משהו השתבש. נסו שוב." });
      else res.end();
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const env = process.env;
  const app = createApp({
    client: new Anthropic(),
    data: loadData(env.DEMO_NOW),
    users: parseUsers(env.APP_USERS),
    budget: new DailyBudget(Number(env.DAILY_CAP_USD || LIMITS.dailyUsd)),
  });
  const port = Number(env.PORT || 3000);
  // מקומי בלבד. פתיחה לרשת היא חלק מהפריסה.
  app.listen(port, "127.0.0.1", () => console.log(`http://localhost:${port}`));
}
