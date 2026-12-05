import { GetCaptureResponse, UpdateCaptureBody } from "@workspace/api-zod";
import { z } from "zod/v4";
import { SessionError } from "./elevenlabs";

const Pages = GetCaptureResponse.shape.pages;
export type CapturedPages = z.infer<typeof Pages>;

export function savedPages(value: unknown) {
  return Pages.parse(value);
}

export function editedPages(existing: CapturedPages, update: z.infer<typeof UpdateCaptureBody>) {
  if (new Set(update.pages.map((page) => page.id)).size !== update.pages.length) {
    throw new SessionError(400, "A page was included twice. Check the page order.");
  }
  const pages = update.pages.map((page) => {
    const original = existing.find((saved) => saved.id === page.id);
    if (!original) throw new SessionError(409, "This page is not part of the saved draft. Refresh before editing.");
    return { ...original, text: page.text, warning: original.text !== page.text && page.text.trim() ? null : original.warning };
  });
  if (pages.reduce((n, page) => n + page.text.length, 0) > 50_000) {
    throw new SessionError(400, "This reading is too long. Use fewer pages per conversation (up to 50,000 characters).");
  }
  return pages;
}

export function confirmedSource(pages: CapturedPages) {
  if (!pages.length || pages.some((page) => !page.text.trim())) {
    throw new SessionError(400, "Every page needs readable text. Correct, remove, or retake empty pages first.");
  }
  // Join exactly the user's confirmed text, not a model-generated summary.
  return pages.map((page) => page.text.trim()).join("\n\n");
}
