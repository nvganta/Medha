# Medha

“Strava for reading.” A mobile-first personal reading app: read a chapter, explain it out loud, and eventually share a card showing what you understood.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm --filter @workspace/medha run dev` — run the Medha frontend through its managed workflow
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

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

## Architecture decisions

- Single user, no login or accounts, as explicitly requested.
- Bundle the original public-domain corpus so reading never depends on Gutenberg being available at runtime.
- “Done reading” saves reading time and stops at an explicit Phase 2 handoff until voice conversations are built.

## Product

Phase 1: bookshelf with Meditations (12 books), The Art of War (13 chapters), and The Autobiography of Benjamin Franklin (19 editorial chapters); chapter reader, reading timer, and past sessions.

## User preferences

- Build one phase at a time and stop after each phase so the user can try it.
- Mobile-first, clean and minimal, dark indigo with warm saffron accents.
- Do not build accounts, feeds, following, streaks, book search, a shared question database, or anything not listed in the user brief.
- Later phase order: ElevenLabs explain-back; illustrated share cards; next-session recall; physical books; voice primer; concept constellation.
- Full brief: `attached_assets/Pasted-Build-a-mobile-first-web-app-called-Medha-Tagline-Strav_1796498709093.txt`.

## Gotchas

- Regenerate clients after every OpenAPI change.
- Database schema changes are applied in development with the DB package's push command; startup seeds book rows but does not create tables.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
