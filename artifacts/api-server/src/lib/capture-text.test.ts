import { test } from "node:test";
import assert from "node:assert/strict";
import { editedPages, confirmedSource } from "./capture-text";
import { validatePagePhoto } from "./extract-pages";

const pages = [
  { id: "00000000-0000-4000-8000-000000000001", name: "first.jpg", text: "First original page.", warning: null },
  { id: "00000000-0000-4000-8000-000000000002", name: "second.jpg", text: "Second [unclear] page.", warning: "Blurred word" },
];

test("keeps exactly the confirmed page order and edits, not filenames or warnings", () => {
  const ordered = editedPages(pages, {
    title: "My reading", pages: [{ id: pages[1]!.id, text: "Second corrected page." }, { id: pages[0]!.id, text: "First original page." }],
  });
  assert.equal(ordered[0]!.warning, null);
  assert.equal(confirmedSource(ordered), "Second corrected page.\n\nFirst original page.");
});

test("removes only omitted draft pages and rejects unknown or repeated ids", () => {
  assert.equal(editedPages(pages, { title: "", pages: [{ id: pages[0]!.id, text: "Saved." }] }).length, 1);
  assert.throws(() => editedPages(pages, { title: "", pages: [{ id: "not-saved", text: "Invented" }] }));
  assert.throws(() => editedPages(pages, { title: "", pages: [{ id: pages[0]!.id, text: "A" }, { id: pages[0]!.id, text: "B" }] }));
});

test("does not create explain-back context for empty or excessively long readings", () => {
  assert.throws(() => confirmedSource([]));
  assert.throws(() => confirmedSource([{ ...pages[0]!, text: "  " }]));
  assert.throws(() => editedPages(pages, {
    title: "", pages: [{ id: pages[0]!.id, text: "x".repeat(50_001) }],
  }));
});

test("vision input cannot fetch arbitrary URLs or accept disguised files", () => {
  for (const bad of [
    "https://example.com/page.jpg",
    "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=",
    `data:image/png;base64,${Buffer.from("not really a png despite being long enough").toString("base64")}`,
    "data:image/heic;base64,AAAA",
  ]) assert.throws(() => validatePagePhoto(bad));
});
