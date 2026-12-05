# Medha

A reading companion that makes sure you actually understand what you read:
upload pages (or pick a chapter) → get spoken context → read → explain it back to a voice agent → see what you locked in and what you missed.

## Run locally

Requires Node 24, pnpm 10, and Postgres.

```bash
cp .env.example .env      # fill in DATABASE_URL, OPENAI_API_KEY, ELEVENLABS_API_KEY
pnpm install
pnpm db:push              # create tables
pnpm dev                  # API on :8080, web on :5173
```

Production: `pnpm build && pnpm start` serves the API and the built web app from one process on `PORT` (default 8080).

## Layout

- `apps/medha` — React + Vite web app
- `apps/api-server` — Express API (books, page captures, pre-reading context, voice sessions, analysis)
- `apps/api-server/data/medha-agent.json` — ElevenLabs agent configuration
- `lib/api-spec` — OpenAPI source of truth; `pnpm --filter @workspace/api-spec run codegen` regenerates `lib/api-client-react` and `lib/api-zod`
- `lib/db` — Drizzle schema
- `lib/ai` — OpenAI client

## Checks

- `pnpm typecheck`
- `pnpm --filter @workspace/api-server run test:analysis`
- `pnpm --filter @workspace/api-server run test:captures`
