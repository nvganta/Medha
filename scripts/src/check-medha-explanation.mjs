// Live provider check without a microphone. Pass a disposable, finished reading
// session ID. It sends one synthetic explanation via the same voice WebSocket,
// then checks transcript retrieval, analysis, and idempotent result reopening.
// This consumes a small amount of ElevenLabs and OpenAI usage.
import assert from "node:assert/strict";

const id = Number(process.argv[2]);
assert(Number.isSafeInteger(id) && id > 0, "Pass a disposable finished reading session ID.");
const base = "http://localhost:8080/api";
async function api(path, data) {
  const response = await fetch(`${base}${path}`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    ...(data ? { body: JSON.stringify(data) } : {}),
  });
  assert(response.ok, `${path} returned HTTP ${response.status}: ${await response.clone().text()}`);
  return response.json();
}
const before = await (await fetch(`${base}/sessions/${id}`)).json();
assert.equal(before.session.status, "read");
assert.equal(before.conversationId, null, "Use a fresh disposable session, not an existing conversation.");
const vc = await api(`/sessions/${id}/explanation`);
assert.equal(vc.dynamicVariables.opening_line, "Tell me what you just read.");
assert.equal(vc.dynamicVariables.mode, "explain");
assert(vc.dynamicVariables.chapter_text.length > 100);
let conversationId;
await new Promise((resolve, reject) => {
  const socket = new WebSocket(vc.signedUrl);
  let replies = 0;
  const timeout = setTimeout(() => { socket.close(); reject(new Error("Voice protocol check timed out")); }, 75_000);
  const stop = () => { clearTimeout(timeout); socket.close(); };
  socket.addEventListener("open", () => socket.send(JSON.stringify({
    type: "conversation_initiation_client_data",
    dynamic_variables: vc.dynamicVariables,
    user_id: vc.userId,
  })));
  socket.addEventListener("message", (event) => {
    const message = JSON.parse(String(event.data));
    if (message.type === "ping") socket.send(JSON.stringify({ type: "pong", event_id: message.ping_event.event_id }));
    if (message.type === "conversation_initiation_metadata") {
      conversationId = message.conversation_initiation_metadata_event.conversation_id;
    }
    if (message.type === "agent_response") {
      replies++;
      if (replies === 1) {
        socket.send(JSON.stringify({
          type: "user_message",
          text: "I understood that planning matters more than rushing into a conflict. Sun Tzu says to compare the conditions on both sides before acting: leadership, the seasons, the ground, the commander, and discipline. To me it is like checking the weather and packing a map before a hike instead of just walking out the door. Deception means not showing your plans to an opponent, but it still needs preparation.",
        }));
      } else {
        stop();
        resolve();
      }
    }
    if (message.type === "client_error") { stop(); reject(new Error("ElevenLabs rejected the voice protocol check")); }
  });
  socket.addEventListener("error", () => { stop(); reject(new Error("Voice socket connection failed")); });
  socket.addEventListener("close", (event) => {
    if (replies < 2) { clearTimeout(timeout); reject(new Error(`Voice socket closed early (${event.code})`)); }
  });
});
assert(conversationId, "No conversation ID was issued");
const attached = await api(`/sessions/${id}/conversation`, { conversationId, attemptId: vc.attemptId });
assert.equal(attached.conversationId, conversationId);
const attachedAgain = await api(`/sessions/${id}/conversation`, { conversationId, attemptId: vc.attemptId });
assert.equal(attachedAgain.conversationId, conversationId);
let detail;
for (let tries = 0; tries < 30; tries++) {
  detail = await api(`/sessions/${id}/analysis`);
  if (detail.analysis || detail.session.explanationStatus === "failed") break;
  await new Promise((resolve) => setTimeout(resolve, 4000));
}
assert.equal(detail.session.explanationStatus, "complete", detail.explanationError ?? "Analysis did not finish");
assert(detail.transcript.some((turn) => turn.role === "user"), "User explanation was not saved");
assert.deepEqual(Object.keys(detail.analysis).sort(), [
  "challenge_question", "concepts_locked_in", "concepts_missed", "illustration_prompt", "takeaway",
]);
assert(detail.analysis.takeaway.length > 0);
assert(detail.analysis.illustration_prompt.length > 0);
const reopened = await (await fetch(`${base}/sessions/${id}`)).json();
assert.deepEqual(reopened.analysis, detail.analysis);
assert.deepEqual((await api(`/sessions/${id}/analysis`)).analysis, detail.analysis);
console.log(JSON.stringify({
  sessionId: id, status: detail.session.explanationStatus,
  transcriptTurns: detail.transcript.length,
  lockedIn: detail.analysis.concepts_locked_in.length,
  missed: detail.analysis.concepts_missed.length,
  idempotentReopen: true,
}));
