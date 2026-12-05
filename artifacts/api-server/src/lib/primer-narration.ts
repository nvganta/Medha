import { ReplitConnectors } from "@replit/connectors-sdk";
import { z } from "zod/v4";
import { elevenlabsRequest, SessionError } from "./elevenlabs";

const connectors = new ReplitConnectors();
const agentVoice = z.object({
  conversation_config: z.object({ tts: z.object({ voice_id: z.string().min(1) }) }),
});
let voiceId: string | undefined;
const cache = new Map<number, { until: number; script: string; audio: Buffer }>();
const pending = new Map<number, Promise<Buffer>>();
let windowStart = 0;
let calls = 0;

export async function narrateSavedPrimer(id: number, script: string): Promise<Buffer> {
  const saved = cache.get(id);
  if (saved && saved.until > Date.now() && saved.script === script) return saved.audio;
  const existing = pending.get(id);
  if (existing) return existing;
  if (pending.size >= 2) throw new SessionError(429, "Another narration is being prepared. Please try shortly.");
  if (Date.now() - windowStart > 86_400_000) { windowStart = Date.now(); calls = 0; }
  if (calls >= 60) throw new SessionError(429, "Today's narration limit has been reached. Your written context is still available.");
  calls++;
  const work = (async () => {
    if (!voiceId) {
      const agentId = process.env.ELEVENLABS_AGENT_ID;
      if (!agentId) throw new SessionError(503, "The Medha voice has not been configured. Your written context is available.");
      voiceId = agentVoice.parse(await elevenlabsRequest(`/v1/convai/agents/${encodeURIComponent(agentId)}`)).conversation_config.tts.voice_id;
    }
    const response = await connectors.proxy("elevenlabs",
      `/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "audio/mpeg" },
        body: JSON.stringify({ text: script, model_id: "eleven_multilingual_v2" }),
        signal: AbortSignal.timeout(60_000),
      });
    if (!response.ok) {
      throw new SessionError(response.status === 429 ? 429 : 502,
        "The narration is unavailable right now. You can still read the context, or try Listen again.");
    }
    const audio = Buffer.from(await response.arrayBuffer());
    if (!audio.length || audio.length > 5_000_000 || !response.headers.get("content-type")?.startsWith("audio/")) {
      throw new SessionError(502, "The narration could not be played. Please retry.");
    }
    // Bounded, temporary cache only. Audio is never stored in the database or source tree.
    for (const [key, value] of cache) if (value.until <= Date.now()) cache.delete(key);
    while (cache.size >= 12) cache.delete(cache.keys().next().value!);
    cache.set(id, { audio, script, until: Date.now() + 15 * 60_000 });
    return audio;
  })();
  pending.set(id, work);
  try { return await work; } finally { pending.delete(id); }
}
