import { AppError } from "../../utils/AppError.js";
import { validateBody } from "../../utils/validate.js";
import { getAssistantReply } from "./service.js";

const MAX_MESSAGES = 12;
const MESSAGE_SCHEMA = {
  role: { type: "enum", label: "Role", values: ["user", "assistant"] },
  content: { type: "string", label: "Message", min: 1, max: 2000 },
};

export async function chat(req, res) {
  const messages = req.body?.messages;
  if (!Array.isArray(messages) || !messages.length) {
    throw new AppError(400, "Please write a message");
  }
  const recent = messages
    .slice(-MAX_MESSAGES)
    .map((message) => validateBody(message, MESSAGE_SCHEMA));
  if (recent.at(-1).role !== "user") throw new AppError(400, "Please write a message");

  // A conversation must start with the user, even after older turns are cut off.
  const start = recent.findIndex(({ role }) => role === "user");
  const reply = await getAssistantReply(recent.slice(start));
  res.json({ success: true, data: reply });
}
