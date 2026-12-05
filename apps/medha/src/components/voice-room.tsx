import { useEffect, useRef, useState } from "react";
import { useConversation } from "@elevenlabs/react";
import { usePrepareExplanation, useAttachConversation, useStartRecall, useStartContextTalk } from "@workspace/api-client-react";
import { Mic, Square } from "lucide-react";

export type Pending = { attemptId: string; conversationId: string };
export const pendingKey = (id: number) => `medha:pending-conversation:${id}`;
export function readPending(id: number): Pending | null {
  try {
    const raw = localStorage.getItem(pendingKey(id));
    if (!raw) return null;
    const p = JSON.parse(raw);
    return p && typeof p.attemptId === "string" && typeof p.conversationId === "string" ? p : null;
  } catch { return null; }
}
export function writePending(id: number, p: Pending) {
  try { localStorage.setItem(pendingKey(id), JSON.stringify(p)); } catch { /* storage unavailable */ }
}
export function clearPending(id: number) {
  try { localStorage.removeItem(pendingKey(id)); } catch { /* storage unavailable */ }
}

type Props = {
  sessionId: number;
  chapterTitle: string;
  autoStart: boolean;
  onAutoStartConsumed: () => void;
  onFinished: (p: Pending) => void;
  /** "recall" revisits a past reading and "context" sets the scene before one; neither is saved or analysed. */
  mode?: "explain" | "recall" | "context";
};

type Phase = "ready" | "asking" | "connecting" | "live" | "mic-denied" | "failed";

export function VoiceRoom({ sessionId, chapterTitle, autoStart, onAutoStartConsumed, onFinished, mode = "explain" }: Props) {
  const recall = mode !== "explain"; // unsaved conversation
  const prepareExplain = usePrepareExplanation();
  const prepareRecall = useStartRecall();
  const prepareContext = useStartContextTalk();
  const prepareRef = useRef(prepareExplain.mutateAsync);
  prepareRef.current = mode === "recall" ? prepareRecall.mutateAsync : mode === "context" ? prepareContext.mutateAsync : prepareExplain.mutateAsync;
  const copy = {
    explain: { idle: `Tell it back: ${chapterTitle}`, listening: "Explain it in your own words.", status: "Listening to you", start: "Start explaining",
      hint: "Speak the chapter as if to a friend who has not read it. No score, just what stuck.",
      live: "Take your time. End the session whenever you have said what you know.",
      fail: "Could not open the conversation. Your reading is safe.",
      note: "Your voice is processed by ElevenLabs. The transcript and chapter are analyzed by OpenAI and saved with this session." },
    recall: { idle: `What do you remember of ${chapterTitle}?`, listening: "Say what you remember.", status: "Listening to you", start: "Start recalling",
      hint: "No peeking. Say whatever comes back, even if it is rough. You will see what you said last time afterwards.",
      live: "Take your time. End the session whenever you have said what you know.",
      fail: "Could not open the conversation. You can skip recall and keep reading.",
      note: "Your voice is processed by ElevenLabs. This recall conversation is not saved or scored." },
    context: { idle: "Talk it through before you read", listening: "Ask anything you are wondering.", status: "Your turn", start: "Start talking",
      hint: "Medha sets the scene out loud and answers your questions. Nothing here is a test.",
      live: "Ask about the background, the people, or a word. End whenever you are ready to read.",
      fail: "Could not open the conversation. The voice note and written context are still here.",
      note: "Your voice is processed by ElevenLabs. This conversation is not saved or scored." },
  }[mode];
  const attach = useAttachConversation();
  const attachRef = useRef(attach.mutateAsync); attachRef.current = attach.mutateAsync;
  const mountedRef = useRef(true);
  const finishedRef = useRef(onFinished); finishedRef.current = onFinished;
  const consumedRef = useRef(onAutoStartConsumed); consumedRef.current = onAutoStartConsumed;

  const [phase, setPhase] = useState<Phase>("ready");
  const [error, setError] = useState<string | null>(null);
  const attemptRef = useRef<string | null>(null);
  const cidRef = useRef<string | null>(null);
  const startingRef = useRef(false);
  const doneRef = useRef(false);
  const liveRef = useRef(false);
  const usingRtc = useRef(false);
  const rtcFailed = useRef(false);

  const finish = () => {
    if (doneRef.current) return;
    const cid = cidRef.current, attemptId = attemptRef.current;
    if (!cid || !attemptId) return;
    doneRef.current = true;
    finishedRef.current({ conversationId: cid, attemptId });
  };

  const captureId = (cid: string | undefined | null) => {
    if (!cid || cidRef.current || !attemptRef.current) return;
    cidRef.current = cid;
    if (recall) return;
    const p = { attemptId: attemptRef.current, conversationId: cid };
    writePending(sessionId, p);
    // Background attach so the id survives a closed tab. Parent cache untouched while live.
    void attachRef.current({ id: sessionId, data: p }).then(() => clearPending(sessionId)).catch(() => { /* retried on End */ });
  };

  const conversation = useConversation({
    onConnect: (props: { conversationId?: string }) => {
      if (!mountedRef.current) { try { convRef.current.endSession(); } catch { /* closed */ } return; }
      liveRef.current = true;
      setPhase("live");
      captureId(props?.conversationId);
    },
    onDisconnect: () => {
      liveRef.current = false;
      startingRef.current = false;
      if (!mountedRef.current) return;
      if (cidRef.current) finish();
      else if (!doneRef.current) { if (usingRtc.current) rtcFailed.current = true; setPhase("failed"); setError((e) => e ?? "The voice connection closed before it began."); }
    },
    onError: (message: string) => {
      if (!mountedRef.current) return;
      setError(message || "The voice connection hit a problem.");
      if (!liveRef.current) { if (usingRtc.current) rtcFailed.current = true; startingRef.current = false; setPhase("failed"); }
    },
  });
  const convRef = useRef(conversation); convRef.current = conversation;

  // Fallback for the id when onConnect didn't carry it.
  useEffect(() => {
    if (conversation.status === "connected" && !cidRef.current) {
      try { captureId(convRef.current.getId()); } catch { /* not ready */ }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversation.status]);

  // Release the microphone on unmount. Pending id stays in storage for recovery.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (liveRef.current || startingRef.current) { try { convRef.current.endSession(); } catch { /* already closed */ } }
      liveRef.current = false; startingRef.current = false;
    };
  }, []);

  const start = async () => {
    if (startingRef.current || liveRef.current || doneRef.current) return;
    startingRef.current = true;
    setError(null);
    setPhase("asking");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
    } catch {
      if (!mountedRef.current) return;
      startingRef.current = false;
      setPhase("mic-denied");
      return;
    }
    if (!mountedRef.current) { startingRef.current = false; return; }
    setPhase("connecting");
    try {
      const vc = await prepareRef.current({ id: sessionId });
      if (!mountedRef.current) { startingRef.current = false; return; }
      attemptRef.current = vc.attemptId;
      cidRef.current = null;
      const shared = { dynamicVariables: { ...vc.dynamicVariables } as unknown as Record<string, string>, userId: vc.userId };
      // WebRTC gives echo cancellation and clean interruptions. If it fails to connect, the next try uses WebSocket.
      if (vc.conversationToken && !rtcFailed.current) {
        usingRtc.current = true;
        convRef.current.startSession({ conversationToken: vc.conversationToken, connectionType: "webrtc", ...shared });
      } else {
        usingRtc.current = false;
        convRef.current.startSession({ signedUrl: vc.signedUrl, connectionType: "websocket", ...shared });
      }
    } catch {
      startingRef.current = false;
      if (!mountedRef.current) return;
      setPhase("failed");
      setError(copy.fail);
    }
  };
  const startRef = useRef(start); startRef.current = start;

  const autoTried = useRef(false);
  useEffect(() => {
    if (!autoStart || autoTried.current) return;
    autoTried.current = true;
    consumedRef.current();
    void startRef.current();
  }, [autoStart]);

  const end = () => {
    try { convRef.current.endSession(); } catch { /* already closed */ }
    finish();
  };

  const live = phase === "live";
  const speaking = live && conversation.isSpeaking;

  return (
    <section className="rise mt-10 flex flex-col items-center text-center" data-testid="section-voice">
      <div className="relative flex h-56 w-56 items-center justify-center">
        <span className={`absolute inset-0 rounded-full border border-primary/25 transition-transform duration-700 ${live ? "orbit-slow" : ""}`}
          style={{ transform: speaking ? "scale(1.06)" : "scale(1)" }} />
        <span className={`absolute inset-6 rounded-full border border-primary/40 transition-all duration-500 ${speaking ? "pulse-out" : ""}`} />
        <span className={`absolute inset-12 rounded-full transition-all duration-500 ${live ? (speaking ? "bg-primary/25" : "bg-primary/10") : "bg-card/70"}`}
          style={{ transform: speaking ? "scale(1.08)" : "scale(1)" }} />
        <div className="relative flex flex-col items-center">
          {live ? (
            <div className="flex h-10 items-end gap-1" aria-hidden>
              {[0, 1, 2, 3, 4].map((i) => (
                <span key={i} className={`w-1 rounded-full bg-primary ${speaking ? "bar-speak" : "bar-listen"}`}
                  style={{ height: 36, animationDelay: `${i * 110}ms` }} />
              ))}
            </div>
          ) : (
            <Mic className={`h-8 w-8 ${phase === "connecting" || phase === "asking" ? "breathe text-primary" : "text-primary/80"}`} />
          )}
        </div>
      </div>

      <p className="mt-6 font-mono text-[11px] uppercase tracking-[0.25em] text-primary" data-testid="status-voice">
        {phase === "ready" && "Ready when you are"}
        {phase === "asking" && "Asking for the microphone"}
        {phase === "connecting" && "Opening the room"}
        {live && (speaking ? "Medha is speaking" : copy.status)}
        {phase === "mic-denied" && "Microphone blocked"}
        {phase === "failed" && "Connection lost"}
      </p>
      <h2 className="font-display mt-3 max-w-xs text-2xl leading-snug">
        {live ? (speaking ? (mode === "context" ? "Listen in." : "Hear the question out.") : copy.listening) : copy.idle}
      </h2>
      <p className="mt-3 max-w-xs text-sm text-muted-foreground">
        {phase === "mic-denied"
          ? "Allow microphone access in your browser settings, then try again."
          : live ? copy.live : copy.hint}
      </p>

      {error && (
        <p className="mt-4 max-w-xs rounded-xl border border-destructive/40 px-4 py-2.5 text-sm text-muted-foreground" data-testid="status-voice-error">{error}</p>
      )}

      {live ? (
        <button onClick={end} data-testid="button-end-session"
          className="mt-8 inline-flex items-center gap-2 rounded-full border border-primary/60 px-7 py-3 text-sm text-primary transition hover:bg-primary hover:text-primary-foreground active:scale-95">
          <Square className="h-3.5 w-3.5 fill-current" /> {mode === "context" ? "End and go read" : "End session"}
        </button>
      ) : (
        <button onClick={() => void start()} disabled={phase === "asking" || phase === "connecting"} data-testid="button-start-explaining"
          className="mt-8 inline-flex items-center gap-2 rounded-full bg-primary px-8 py-3.5 font-medium text-primary-foreground transition hover:brightness-105 active:scale-95 disabled:opacity-50">
          <Mic className="h-4 w-4" />
          {phase === "asking" || phase === "connecting" ? "Connecting" : phase === "ready" ? copy.start : "Try again"}
        </button>
      )}
      <p className="mt-8 max-w-xs text-[11px] leading-relaxed text-muted-foreground/80" data-testid="text-voice-disclosure">
        {copy.note}
      </p>
    </section>
  );
}
