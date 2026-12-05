import { z } from "zod/v4";

const ELEVENLABS_API = "https://api.elevenlabs.io";

export class SessionError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** Server-side ElevenLabs call. The account key never leaves the server. */
export function elevenlabsFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) throw new SessionError(503, "ElevenLabs has not been configured. Set ELEVENLABS_API_KEY on the server.");
  return fetch(`${ELEVENLABS_API}${path}`, {
    signal: AbortSignal.timeout(30_000),
    ...init,
    headers: { ...(init.headers as Record<string, string> | undefined), "xi-api-key": apiKey },
  });
}

export async function elevenlabsRequest(path: string): Promise<unknown> {
  const response = await elevenlabsFetch(path, { method: "GET" });
  if (!response.ok) {
    // Never expose upstream bodies: they may contain signed URLs or account details.
    if (response.status === 401 || response.status === 403) {
      throw new SessionError(502, "ElevenLabs could not authorize this request. Check the API key and its Agents permissions.");
    }
    if (response.status === 429) {
      throw new SessionError(429, "ElevenLabs is at its current limit. Please try again shortly.");
    }
    throw new SessionError(503, "ElevenLabs is not ready yet. Your reading is saved; please retry.");
  }
  return response.json();
}

/**
 * Credentials for one live conversation. The WebRTC token gives call-quality audio
 * (echo cancellation, clean interruptions); the signed URL is the WebSocket fallback.
 */
export async function voiceCredentials(agentId: string) {
  const query = `agent_id=${encodeURIComponent(agentId)}`;
  const [signed, token] = await Promise.all([
    elevenlabsRequest(`/v1/convai/conversation/get_signed_url?${query}`),
    elevenlabsRequest(`/v1/convai/conversation/token?${query}`).catch(() => null),
  ]);
  return {
    signedUrl: z.object({ signed_url: z.string().url() }).parse(signed).signed_url,
    conversationToken: z.object({ token: z.string().min(1) }).safeParse(token).data?.token ?? null,
  };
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
