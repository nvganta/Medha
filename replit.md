# Medha

“Strava for reading.” A mobile-first personal reading companion: upload pages before reading, get context, read your book, then return to explain what you understood. Built-in books are optional examples.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server through its managed workflow (`PORT` is injected)
- `pnpm --filter @workspace/medha run dev` — run the Medha frontend through its managed workflow
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string
- `pnpm --filter @workspace/api-server run test:analysis` — check analysis grounding and the saved JSON contract without paid API calls
- `pnpm --filter @workspace/api-server run test:captures` — check page order, text confirmation, and invalid-photo protection without paid API calls
- Phase 2 uses the connected ElevenLabs account, `ELEVENLABS_AGENT_ID`, and Replit-managed OpenAI access. Never put provider keys in frontend code.

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `artifacts/medha` — web interface
- `artifacts/api-server/src/routes/books.ts` — bookshelf, chapters, and reading session API
- `artifacts/api-server/data` — full original Gutenberg sources, including licenses
- `lib/db/src/schema/books.ts` — persistent books, chapters, and reading sessions
- `lib/api-spec/openapi.yaml` — API source of truth
- `artifacts/api-server/src/routes/explanations.ts` — authenticated agent connection, conversation attachment, transcript retrieval, and saved analysis
- `artifacts/api-server/data/medha-agent.json` — source configuration for the ElevenLabs Medha reading coach
- `artifacts/api-server/src/routes/captures.ts` — personal page drafts, transient photo transcription, and confirmed reading context

## Architecture decisions

- Single user, no login or accounts, as explicitly requested.
- Personal page uploads are the primary starting point, ahead of illustrated cards. The user confirmed this change in priority.
- Photos are transient OpenAI vision inputs, not persisted file uploads. Store extracted/edited text and metadata, never original photo bytes/base64. The UI must disclose this and the shared no-account setup.
- Accept JPEG, PNG, WebP, HEIC, and HEIF photos. Convert iPhone formats on the device before OCR; keep conversion lazy so ordinary uploads do not download the HEIC decoder.
- Readers can order, remove, and correct extracted pages before confirmation. Pass exactly their confirmed text into voice and analysis, never infer missing pages or use a generic book summary.
- Uploaded readings have no measured reading duration; do not label them “read for 0s” or imply a reading timer was running.
- Bundle the original public-domain corpus so reading never depends on Gutenberg being available at runtime.
- Upload confirmation creates a prepared reading, not a finished one. Saved text context comes first, with optional ElevenLabs narration. Start reading and finish reading are explicit actions. The user then presses Start to enable the microphone.
- The built-in ebook reader still saves reading time on “Done reading.” Uploaded physical-book readings have no measured duration.
- Pre-reading context is grounded in confirmed pages and contains prerequisite background, neutral term definitions and a reading lens, not a summary or spoilers. Reuse saved context on reload. Narration is transient, requested only on Listen, and never stored in the database.
- Voice conversations use the ElevenLabs React SDK and short-lived signed URLs. Full account credentials remain server-side.
- Save the provider transcript before invoking analysis. Analysis is idempotent, guarded by a database lease, and recoverable after failure.
- Only credit concepts supported by verbatim user evidence; internal evidence quotes are validated and omitted from the saved five-field analysis.
- OpenAI transcript analysis uses Replit credits, approved by the user. Voice usage uses their connected ElevenLabs account.

## Product

Intended core flow, clarified by the user: **upload page photos → get pre-reading context in text and/or voice → read the actual pages → return for an explain-back conversation → save understanding.** Uploading pages does not mean the user has finished reading. Do not send them directly from upload confirmation into a voice chat. The missing pre-reading context stage is part of the core experience, not a later optional feature.

Phase 1: bookshelf with Meditations (12 books), The Art of War (13 chapters), and The Autobiography of Benjamin Franklin (19 editorial chapters); chapter reader, reading timer, and past sessions.

Phase 2: explain-back voice conversations, saved transcripts, linked concepts locked in, concepts missed, a lightly cleaned takeaway, one challenge question, and an illustration prompt stored for the next phase. Results can be reopened from each book's sessions. Images and sharing are not built yet.

## User preferences

- Build one phase at a time and stop after each phase so the user can try it.
- Mobile-first, clean and minimal, dark indigo with warm saffron accents.
- Do not build accounts, feeds, following, streaks, book search, a shared question database, or anything not listed in the user brief.
- Current priority: correct the upload → pre-reading context → read → return to discuss sequence. Later work includes illustrated cards, recall, and the constellation.
- Full brief: `attached_assets/Pasted-Build-a-mobile-first-web-app-called-Medha-Tagline-Strav_1796498709093.txt`.

## Gotchas

- Regenerate clients after every OpenAPI change.
- Database schema changes are applied in development with the DB package's push command; startup seeds book rows but does not create tables.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
