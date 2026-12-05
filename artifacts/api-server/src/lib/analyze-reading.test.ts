import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { openai } from "@workspace/integrations-openai-ai-server";
import { analyzeReading, groundedAnalysis } from "./analyze-reading";

const transcript = [
  { role: "user" as const, message: "I understood that planning matters more than rushing into a conflict." },
  { role: "agent" as const, message: "The seven comparisons provide a more detailed framework." },
];
const result = {
  concepts_locked_in: [
    { name: "Planning before action", related_concepts: ["preparation"], evidence_quote: "planning matters more than rushing into a conflict" },
    { name: "Seven comparisons", related_concepts: [], evidence_quote: "The seven comparisons provide a more detailed framework." },
  ],
  concepts_missed: ["Seven comparisons"],
  takeaway: "Planning matters more than rushing into a conflict.",
  challenge_question: "When would planning change a decision?",
  illustration_prompt: "A map laid out before a winding journey.",
};

test("does not credit concepts evidenced only by the coach's words", () => {
  const analysis = groundedAnalysis(result, transcript);
  assert(analysis);
  assert.deepEqual(analysis.concepts_locked_in, [{ name: "Planning before action", related_concepts: ["preparation"] }]);
  assert.equal("evidence_quote" in analysis.concepts_locked_in[0]!, false);
});

test("rejects invented or empty evidence", () => {
  for (const quote of ["", "plan", "The reader understands everything."]) {
    const analysis = groundedAnalysis({
      ...result,
      concepts_locked_in: [{ name: "Unsupported", related_concepts: [], evidence_quote: quote }],
    }, transcript);
    assert(analysis);
    // A tiny fragment alone is under the evidence threshold.
    assert.equal(analysis.concepts_locked_in.length, 0);
  }
});

test("all five required analysis fields must be present", () => {
  const { takeaway: _takeaway, ...missingField } = result;
  assert.throws(() => groundedAnalysis(missingField, transcript));
});

test("analysis sends full transcript and isolates user evidence, without saving internal fields", async () => {
  let request: unknown;
  const stub = mock.method(openai.chat.completions, "create", async (input: unknown) => {
    request = input;
    return { choices: [{ finish_reason: "stop", message: { content: JSON.stringify(result) } }] };
  });
  try {
    const analysis = await analyzeReading("The chapter discusses planning and preparation.", transcript);
    assert.equal(analysis.concepts_locked_in.length, 1);
    const body = request as { messages: Array<{ content: string }> };
    const context = JSON.parse(body.messages[1]!.content);
    assert.deepEqual(context.transcript, transcript);
    assert.deepEqual(context.user_evidence, [transcript[0]!.message]);
    assert.deepEqual(Object.keys(analysis).sort(), [
      "challenge_question", "concepts_locked_in", "concepts_missed", "illustration_prompt", "takeaway",
    ]);
  } finally {
    stub.mock.restore();
  }
});
