import { loadData } from "../src/data.js";

export const data = loadData("2026-11-08T18:00:00");

export const text = (value) => ({ stop_reason: "end_turn", content: [{ type: "text", text: value }] });
export const toolUse = (name, input = {}, preface = "") => ({
  stop_reason: "tool_use",
  content: [...(preface ? [{ type: "text", text: preface }] : []), { type: "tool_use", id: "tu_" + name, name, input }],
});

/** מודל מדומה: תשובות קבועות לפי הסדר. שגיאה ברשימה נזרקת. חינם, מהיר וזהה בכל הרצה. */
export function fakeClient(...replies) {
  const requests = [];
  const stream = (params) => {
    requests.push(structuredClone(params));
    const reply = replies.shift();
    const listeners = [];
    return {
      on: (event, fn) => event === "text" && listeners.push(fn),
      async finalMessage() {
        if (!reply) throw new Error("fake model called too many times");
        if (reply instanceof Error) throw reply;
        for (const block of reply.content) if (block.type === "text") for (const word of block.text.split(/(?<= )/)) listeners.forEach((fn) => fn(word));
        return { model: "claude-opus-5-6", usage: { input_tokens: 1000, output_tokens: 100 }, ...reply };
      },
    };
  };
  return { requests, beta: { messages: { stream } } };
}
