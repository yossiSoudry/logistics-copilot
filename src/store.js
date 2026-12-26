import { randomUUID } from "node:crypto";

/** שיחות בזיכרון התהליך. נמחקות בהפעלה מחדש. אותן פעולות ימומשו מול Postgres (db/schema.sql). */
export class MemoryStore {
  #chats = new Map();

  /** שיחה קיימת רק אם היא של אותו עובד. */
  get(user, id) {
    const chat = this.#chats.get(id);
    return chat?.user === user ? chat : null;
  }
  list(user) {
    return [...this.#chats.values()].filter((c) => c.user === user).map(({ id, title }) => ({ id, title })).reverse();
  }
  /** שאלה ותשובה נשמרות יחד או בכלל לא. מחזיר את מזהה השיחה. */
  saveTurn(user, id, question, answer) {
    let chat = id ? this.get(user, id) : null;
    if (id && !chat) throw new Error("chat not found");
    if (!chat) {
      chat = { id: randomUUID(), user, title: question.slice(0, 40), messages: [] };
      this.#chats.set(chat.id, chat);
    }
    chat.messages.push({ role: "user", content: question }, { role: "assistant", content: answer });
    return chat.id;
  }
}
