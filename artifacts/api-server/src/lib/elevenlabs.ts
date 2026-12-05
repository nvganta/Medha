import { ReplitConnectors } from "@replit/connectors-sdk";
import { z } from "zod/v4";

const connectors = new ReplitConnectors();

export class SessionError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function elevenlabsRequest(path: string): Promise<unknown> {
  const response = await connectors.proxy("elevenlabs", path, { method: "GET" });
  if (!response.ok) {
    // Never expose upstream bodies: they may contain signed URLs or account details.
    if (response.status === 401 || response.status === 403) {
      throw new SessionError(502, "ElevenLabs could not authorize this request. Check the connection and its Agents permissions.");
    }
    if (response.status === 429) {
      throw new SessionError(429, "ElevenLabs is at its current limit. Please try again shortly.");
    }
    throw new SessionError(503, "ElevenLabs is not ready yet. Your reading is saved; please retry.");
  }
  return response.json();
}

export const ConversationSchema = z.object({
  agent_id: z.string(),
  conversation_id: z.string(),
  user_id: z.string().nullable().optional(),
  status: z.enum(["initiated", "in-progress", "processing", "done", "failed"]),
  transcript: z.array(z.object({
    role: z.enum(["user", "agent"]),
    message: z.string().nullable().optional(),
  })),
});

export async function fetchConversation(id: string) {
  return ConversationSchema.parse(await elevenlabsRequest(`/v1/convai/conversations/${encodeURIComponent(id)}`));
}

export function verifyConversation(
  conversation: z.infer<typeof ConversationSchema>,
  session: { id: number; agentId: string | null; attemptId: string | null },
) {
  if (conversation.agent_id !== session.agentId ||
      conversation.user_id !== `medha:${session.id}:${session.attemptId}`) {
    throw new SessionError(409, "This conversation does not match this reading session.");
  }
}

export function transcriptTurns(conversation: z.infer<typeof ConversationSchema>) {
  return conversation.transcript
    .filter((turn): turn is typeof turn & { message: string } => typeof turn.message === "string" && turn.message.trim().length > 0)
    .map(({ role, message }) => ({ role, message }));
}
