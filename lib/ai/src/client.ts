import OpenAI from "openai";

// Any OpenAI-compatible provider works: set OPENAI_BASE_URL and OPENAI_MODEL
// to point somewhere else. The server still boots without a key so the shelf
// and reader stay usable; AI calls then fail with a clear provider error.
export const aiConfigured = Boolean(process.env.OPENAI_API_KEY);

export const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY || "not-configured",
  baseURL: process.env.OPENAI_BASE_URL || undefined,
});

/** Text + vision model used for OCR, pre-reading context, and analysis. */
export const AI_MODEL = process.env.OPENAI_MODEL || "gpt-5.4-mini";
/** Image model used for illustrated cards. */
export const AI_IMAGE_MODEL = process.env.OPENAI_IMAGE_MODEL || "gpt-image-2";
